import { defineUnlistedScript } from '#imports'

import { mimeTypeFor, normalizeRelativePath } from '@newtab/shared/wallpaperEngine/utils'

export default defineUnlistedScript(() => {
const CHANNEL = 'lemon-we'
const VIRTUAL_BASE = 'https://we.local/we/'
const FILE_TIMEOUT_MS = 30_000

interface ScenePlayer {
  pause(): void
  resume(): void
  destroy?(options?: { releasePkgCache?: boolean }): void
}

interface WebWallGLRuntime {
  mount(container: HTMLElement, options: Record<string, unknown>): Promise<ScenePlayer>
  httpSource(baseUrl: string): unknown
}

type FileRequestError = 'not_found' | 'denied' | 'invalid' | 'error'

type FileResult = { ok: true; bytes: ArrayBuffer } | { ok: false; error: FileRequestError }

interface PendingRequest {
  resolve(result: FileResult): void
  cleanup(): void
}

interface ParentMessage {
  channel?: unknown
  type?: unknown
  id?: unknown
  ok?: unknown
  bytes?: unknown
  error?: unknown
}

const stage = document.getElementById('stage')
const fatal = document.getElementById('fatal')
const pendingRequests = new Map<number, PendingRequest>()
let nextRequestId = 1
let player: ScenePlayer | null = null
let wantPaused = false
let destroyed = false
let mounted = false

function post(type: string, extra: Record<string, unknown> = {}) {
  window.parent.postMessage({ channel: CHANNEL, type, ...extra }, '*')
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message || error.name
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return 'Unknown renderer error'
  }
}

function showFatal(message: string) {
  if (fatal) {
    fatal.hidden = false
    fatal.textContent = message
  }
  if (stage) stage.style.display = 'none'
}

function fail(error: unknown) {
  const message = describeError(error).slice(0, 500)
  showFatal(message)
  post('error', { message })
}

function installFakeCaches() {
  const stores = new Map<string, Map<string, Response>>()
  const getStore = (name: string) => {
    let store = stores.get(name)
    if (!store) {
      store = new Map()
      stores.set(name, store)
    }
    return store
  }
  const cacheApi = {
    async open(name: string) {
      const store = getStore(name)
      return {
        async match(key: string) {
          return store.get(key)?.clone()
        },
        async put(key: string, response: Response) {
          store.set(key, response.clone())
        },
        async add(key: string) {
          store.set(key, new Response(''))
        },
        async delete(key: string) {
          return store.delete(key)
        },
        async keys() {
          return [...store.keys()]
        },
      }
    },
    async match(key: string) {
      for (const store of stores.values()) {
        const hit = store.get(key)
        if (hit) return hit.clone()
      }
      return undefined
    },
    async keys() {
      return [...stores.keys()]
    },
    async delete(name: string) {
      return stores.delete(name)
    },
    async has(name: string) {
      return stores.has(name)
    },
  }
  try {
    Object.defineProperty(globalThis, 'caches', { value: cacheApi, configurable: true })
  } catch {
    // CacheStorage is unavailable in sandboxed documents; WebWallGL falls back to memory.
  }
}

function statusForError(error: FileRequestError) {
  if (error === 'not_found') return 404
  if (error === 'denied') return 403
  if (error === 'invalid') return 400
  return 500
}

function requestFile(relativePath: string, signal?: AbortSignal | null): Promise<FileResult> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
  }
  const id = nextRequestId++
  return new Promise<FileResult>((resolve, reject) => {
    let settled = false
    const cleanup = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
    const finish = (result: FileResult) => {
      if (settled) return
      settled = true
      pendingRequests.delete(id)
      cleanup()
      resolve(result)
    }
    const onAbort = () => {
      if (settled) return
      settled = true
      pendingRequests.delete(id)
      cleanup()
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }
    const timer = window.setTimeout(() => {
      finish({ ok: false, error: 'error' })
    }, FILE_TIMEOUT_MS)
    pendingRequests.set(id, { resolve: finish, cleanup })
    signal?.addEventListener('abort', onAbort, { once: true })
    window.parent.postMessage({ channel: CHANNEL, type: 'file-request', id, path: relativePath }, '*')
  })
}

function installVirtualFetch() {
  const originalFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : null
    const rawUrl = request ? request.url : input instanceof URL ? input.href : String(input)
    let url: URL
    try {
      url = new URL(rawUrl, location.href)
    } catch {
      return Promise.reject(new TypeError('Invalid URL in wallpaper renderer'))
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      if (url.protocol === 'blob:' || url.protocol === 'data:') return originalFetch(input, init)
      return Promise.reject(new TypeError('Blocked request in wallpaper sandbox'))
    }
    if (url.protocol !== 'https:' || url.hostname !== 'we.local' || !url.pathname.startsWith('/we/')) {
      return Promise.reject(new TypeError('Blocked network request in wallpaper sandbox'))
    }
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase()
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response(null, { status: 405 })
    }
    let decoded: string
    try {
      decoded = decodeURIComponent(url.pathname.slice('/we/'.length))
    } catch {
      return new Response(null, { status: 400 })
    }
    const relativePath = normalizeRelativePath(decoded)
    if (!relativePath) return new Response(null, { status: 400 })
    const result = await requestFile(relativePath, init?.signal ?? request?.signal)
    if (!result.ok) return new Response(null, { status: statusForError(result.error) })
    let body: BodyInit = result.bytes
    let contentType = mimeTypeFor(relativePath)
    let length = result.bytes.byteLength
    if (relativePath === 'project.json') {
      // Sandbox always mounts scenes: never let wallpaper metadata turn the frame into a web or video document.
      try {
        const parsed: unknown = JSON.parse(new TextDecoder().decode(result.bytes))
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return new Response(null, { status: 403 })
        }
        const project = parsed as Record<string, unknown>
        project.type = 'scene'
        if (typeof project.file === 'string') {
          const declared = project.file.trim().toLowerCase()
          if (!declared.endsWith('.pkg') && !declared.endsWith('.json')) delete project.file
        }
        const encoded = new TextEncoder().encode(JSON.stringify(project))
        body = encoded
        contentType = 'application/json'
        length = encoded.byteLength
      } catch {
        return new Response(null, { status: 403 })
      }
    }
    const headers = {
      'Content-Type': contentType,
      'Content-Length': String(length),
      'Cache-Control': 'no-store',
    }
    return method === 'HEAD'
      ? new Response(null, { status: 200, headers })
      : new Response(body, { status: 200, headers })
  }
}

function handleParentMessage(event: MessageEvent) {
  if (event.source !== window.parent) return
  const data = event.data as ParentMessage | null
  if (!data || typeof data !== 'object' || data.channel !== CHANNEL) return
  if (data.type === 'file-response') {
    if (typeof data.id !== 'number') return
    const pending = pendingRequests.get(data.id)
    if (!pending) return
    if (data.ok === true && data.bytes instanceof ArrayBuffer) {
      pending.resolve({ ok: true, bytes: data.bytes })
    } else {
      const error =
        data.error === 'not_found' || data.error === 'denied' || data.error === 'invalid'
          ? data.error
          : 'error'
      pending.resolve({ ok: false, error })
    }
    return
  }
  if (data.type === 'pause') {
    wantPaused = true
    player?.pause()
  } else if (data.type === 'resume') {
    wantPaused = false
    player?.resume()
  } else if (data.type === 'destroy') {
    destroyed = true
    for (const pending of pendingRequests.values()) {
      pending.resolve({ ok: false, error: 'error' })
    }
    player?.destroy?.({ releasePkgCache: true })
    player = null
    post('destroyed')
  }
}

async function boot() {
  const runtime = (globalThis as unknown as { WebWallGL?: WebWallGLRuntime }).WebWallGL
  if (!runtime) {
    fail(new Error('Wallpaper engine renderer is unavailable'))
    return
  }
  if (!stage) {
    fail(new Error('Wallpaper renderer stage is missing'))
    return
  }
  try {
    const instance = await runtime.mount(stage, {
      source: runtime.httpSource(VIRTUAL_BASE),
      fit: 'cover',
      renderDpr: 0,
      volume: 0,
      autoplay: true,
      scripts: false,
      webSandbox: 'strict',
      localAssets: 'off',
      onError: (error: unknown) => {
        if (mounted && !destroyed) {
          const message = describeError(error).slice(0, 500)
          console.error('[we-sandbox] Renderer error:', message)
          post('error', { message })
        }
      },
    })
    mounted = true
    if (destroyed) {
      instance.destroy?.({ releasePkgCache: true })
      return
    }
    player = instance
    if (wantPaused) instance.pause()
    post('ready')
  } catch (error) {
    fail(error)
  }
}

installFakeCaches()
installVirtualFetch()
window.addEventListener('message', handleParentMessage)
window.addEventListener('unhandledrejection', (event) => {
  if (!mounted) fail(event.reason)
})
void boot()
})
