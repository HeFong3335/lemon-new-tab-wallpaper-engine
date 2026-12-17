import { openDB } from 'idb'

import { WeError } from './errors'
import type {
  WeItem,
  WeItemOrigin,
  WeItemType,
  WeLibraryCounts,
  WeRootError,
  WeRootInfo,
  WeRootPermission,
} from './types'
import {
  extensionOf,
  IMAGE_EXTENSIONS,
  mimeTypeFor,
  normalizeRelativePath,
  VIDEO_EXTENSIONS,
} from './utils'

interface StoredRoot {
  id: string
  name: string
  addedAt: number
  handle: FileSystemDirectoryHandle
}

interface ChildEntry {
  name: string
  handle: FileSystemFileHandle | FileSystemDirectoryHandle
}

type PermissionCapableHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor: { mode: 'read' }) => Promise<PermissionState>
  requestPermission?: (descriptor: { mode: 'read' }) => Promise<PermissionState>
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    id?: string
    mode?: 'read' | 'readwrite'
  }) => Promise<FileSystemDirectoryHandle>
}

export type ReadItemFileResult =
  | { ok: true; bytes: ArrayBuffer }
  | { ok: false; reason: 'not_found' | 'denied' | 'invalid' | 'error' }

const DB_NAME = 'lemon-wallpaper-engine'
const STORE_NAME = 'roots'
const SKIP_DIRECTORIES = new Set([
  'assets',
  'shaders',
  'materials',
  'effects',
  'ui',
  'locale',
  'bin',
  'distribution',
  'dlc',
  'plugins',
  'thirdparty',
  'config_backups',
  'temp',
  'templates',
  'web',
])
const MAX_DEPTH = 8
const MAX_DIRECTORIES = 4000
const PREVIEW_CANDIDATES = ['preview.jpg', 'preview.jpeg', 'preview.png', 'preview.webp', 'preview.gif']

const dbPromise = openDB(DB_NAME, 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' })
  },
})

const handles = new Map<string, FileSystemDirectoryHandle>()
const roots = ref<WeRootInfo[]>([])
const items = ref<WeItem[]>([])
const initialized = ref(false)
const scanning = ref(false)
let initPromise: Promise<void> | null = null
let scanPromise: Promise<void> | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isNotFound(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'NotFoundError' || error.name === 'TypeMismatchError')
  )
}

function isPermissionError(error: unknown): boolean {
  return (
    (error instanceof DOMException &&
      (error.name === 'NotAllowedError' || error.name === 'SecurityError')) ||
    (error instanceof WeError && error.code === 'PERMISSION_DENIED')
  )
}

async function permissionOf(handle: FileSystemDirectoryHandle): Promise<WeRootPermission> {
  const capable = handle as PermissionCapableHandle
  if (typeof capable.queryPermission !== 'function') return 'granted'
  try {
    const state = await capable.queryPermission({ mode: 'read' })
    return state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'prompt'
  } catch {
    return 'prompt'
  }
}

async function storedRoots(): Promise<StoredRoot[]> {
  const db = await dbPromise
  const records = (await db.getAll(STORE_NAME)) as StoredRoot[]
  return records
    .filter(
      (record) =>
        record &&
        typeof record.id === 'string' &&
        typeof record.name === 'string' &&
        record.handle &&
        record.handle.kind === 'directory',
    )
    .sort((a, b) => a.addedAt - b.addedAt)
}

async function listChildren(dir: FileSystemDirectoryHandle): Promise<ChildEntry[]> {
  const children: ChildEntry[] = []
  for await (const [name, handle] of dir.entries()) children.push({ name, handle })
  return children
}

async function openFileHandle(
  dir: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<FileSystemFileHandle> {
  const parts = relativePath.split('/')
  let current = dir
  for (const part of parts.slice(0, -1)) {
    current = await current.getDirectoryHandle(part)
  }
  return current.getFileHandle(parts[parts.length - 1] ?? '')
}

async function fileExists(
  dir: FileSystemDirectoryHandle,
  relativePath: string,
  rootFiles?: Map<string, string>,
): Promise<boolean> {
  if (!relativePath.includes('/') && rootFiles) return rootFiles.has(relativePath.toLowerCase())
  try {
    await openFileHandle(dir, relativePath)
    return true
  } catch (error) {
    if (isNotFound(error)) return false
    throw error
  }
}

async function readProjectFile(dir: FileSystemDirectoryHandle) {
  let fileHandle: FileSystemFileHandle
  try {
    fileHandle = await dir.getFileHandle('project.json')
  } catch (error) {
    if (isNotFound(error)) return { exists: false, project: null }
    throw error
  }
  try {
    const text = await (await fileHandle.getFile()).text()
    const parsed: unknown = JSON.parse(text)
    return { exists: true, project: isRecord(parsed) ? parsed : null }
  } catch {
    return { exists: true, project: null }
  }
}

function detectWorkshopId(rootName: string, relativePath: string): string | null {
  const segments = [rootName, ...relativePath.split('/').filter(Boolean)]
  for (let i = 0; i < segments.length - 1; i += 1) {
    const next = segments[i + 1]
    if (segments[i] === '431960' && next && /^\d{1,20}$/.test(next)) return next
  }
  if (!relativePath && /^\d{1,20}$/.test(rootName)) return rootName
  return null
}

function originOf(rootName: string, relativePath: string, workshopId: string | null): WeItemOrigin {
  if (workshopId) return 'workshop'
  const segments = [rootName, ...relativePath.split('/')]
  if (segments.some((segment) => segment.toLowerCase() === 'defaultprojects')) return 'default'
  if (segments.some((segment) => segment.toLowerCase() === 'myprojects')) return 'my'
  return 'custom'
}

async function pickPreview(
  project: Record<string, unknown>,
  dir: FileSystemDirectoryHandle,
  rootFiles: Map<string, string>,
): Promise<string | null> {
  const declared = normalizeRelativePath(project.preview)
  if (declared && IMAGE_EXTENSIONS.has(extensionOf(declared))) {
    if (!declared.includes('/')) {
      const actual = rootFiles.get(declared.toLowerCase())
      if (actual) return actual
    } else if (await fileExists(dir, declared)) {
      return declared
    }
  }
  for (const candidate of PREVIEW_CANDIDATES) {
    const actual = rootFiles.get(candidate)
    if (actual) return actual
  }
  return null
}

async function inspectWallpaperDirectory(
  root: { id: string; name: string },
  dir: FileSystemDirectoryHandle,
  relativePath: string,
  entries: ChildEntry[],
  project: Record<string, unknown>,
): Promise<WeItem | null> {
  const rootFiles = new Map<string, string>()
  for (const entry of entries) {
    if (entry.handle.kind === 'file') rootFiles.set(entry.name.toLowerCase(), entry.name)
  }
  const declared = normalizeRelativePath(project.file)
  const declaredExists =
    declared !== null ? await fileExists(dir, declared, rootFiles) : false

  let videoRel: string | null = null
  if (declared && declaredExists && VIDEO_EXTENSIONS.has(extensionOf(declared))) {
    videoRel = declared
  }
  if (!videoRel) {
    const videoNames = [...rootFiles.values()]
      .filter((name) => VIDEO_EXTENSIONS.has(extensionOf(name)))
      .sort((a, b) => a.localeCompare(b))
    videoRel = videoNames[0] ?? null
  }

  const scenePkg = rootFiles.get('scene.pkg') ?? null
  const declaredSceneJson =
    declared && declaredExists && extensionOf(declared) === '.json' ? declared : null
  const sceneJson = rootFiles.get('scene.json') ?? null
  const sceneRel =
    declared && declaredExists && extensionOf(declared) === '.pkg'
      ? declared
      : scenePkg ?? declaredSceneJson ?? sceneJson

  const webDeclared =
    declared && declaredExists && ['.html', '.htm'].includes(extensionOf(declared))
  const hasWeb = Boolean(webDeclared || rootFiles.get('index.html'))

  const projectType = typeof project.type === 'string' ? project.type.trim().toLowerCase() : ''
  let type: WeItemType | null = null
  if (projectType === 'video' && videoRel) type = 'video'
  else if (projectType === 'scene' && sceneRel) type = 'scene'
  if (!type) {
    // Workshop metadata occasionally disagrees with the downloaded files.
    if (sceneRel) type = 'scene'
    else if (videoRel) type = 'video'
    else if (hasWeb) return null
  }
  if (!type) return null

  const titleSource = typeof project.title === 'string' ? project.title.trim() : ''
  const className = relativePath ? (relativePath.split('/').pop() ?? '') : root.name
  const title = (titleSource || className || root.name).slice(0, 200)
  const tags = Array.isArray(project.tags)
    ? project.tags
        .filter((tag): tag is string => typeof tag === 'string' && Boolean(tag.trim()))
        .map((tag) => tag.trim().slice(0, 40))
        .slice(0, 12)
    : []
  const previewFile = await pickPreview(project, dir, rootFiles)
  const workshopId = detectWorkshopId(root.name, relativePath)

  return {
    id: `${root.id}:${relativePath}`,
    rootId: root.id,
    relativePath,
    title,
    type,
    tags,
    workshopId,
    origin: originOf(root.name, relativePath, workshopId),
    previewFile,
    videoFile: type === 'video' ? videoRel : null,
  }
}

async function scanRoot(
  root: { id: string; name: string },
  dir: FileSystemDirectoryHandle,
): Promise<{ items: WeItem[]; unsupported: number }> {
  const collected: WeItem[] = []
  let unsupported = 0
  let visited = 0

  async function visit(current: FileSystemDirectoryHandle, relativePath: string, depth: number) {
    if (visited >= MAX_DIRECTORIES) return
    visited += 1
    const entries = await listChildren(current)
    const { exists, project } = await readProjectFile(current)
    if (exists) {
      if (!project) {
        unsupported += 1
        return
      }
      const item = await inspectWallpaperDirectory(root, current, relativePath, entries, project)
      if (item) collected.push(item)
      else unsupported += 1
      return
    }
    if (depth >= MAX_DEPTH) return
    const directories = entries
      .filter(
        (entry): entry is ChildEntry & { handle: FileSystemDirectoryHandle } =>
          entry.handle.kind === 'directory',
      )
      .sort((a, b) => a.name.localeCompare(b.name))
    for (const child of directories) {
      const lower = child.name.toLowerCase()
      if (child.name.startsWith('.') || SKIP_DIRECTORIES.has(lower)) continue
      await visit(child.handle, relativePath ? `${relativePath}/${child.name}` : child.name, depth + 1)
    }
  }

  await visit(dir, '', 0)
  return { items: collected, unsupported }
}

async function runScan() {
  await initLocalLibrary()
  const collected: WeItem[] = []
  for (const root of roots.value) {
    root.scanning = true
    root.error = null
    try {
      let handle = handles.get(root.id)
      if (!handle) {
        const record = await (await dbPromise).get(STORE_NAME, root.id)
        const storedHandle = record?.handle
        if (storedHandle && storedHandle.kind === 'directory') {
          handle = storedHandle
          handles.set(root.id, storedHandle)
        }
      }
      if (!handle) {
        root.permission = 'denied'
        root.error = 'missing'
        root.itemCount = 0
        root.unsupportedCount = 0
        continue
      }
      const permission = await permissionOf(handle)
      root.permission = permission
      if (permission !== 'granted') {
        root.itemCount = 0
        root.unsupportedCount = 0
        continue
      }
      const result = await scanRoot({ id: root.id, name: root.name }, handle)
      collected.push(...result.items)
      root.itemCount = result.items.length
      root.unsupportedCount = result.unsupported
    } catch (error) {
      root.itemCount = 0
      root.unsupportedCount = 0
      root.error = isNotFound(error) ? 'missing' : isPermissionError(error) ? null : 'failed'
      if (isPermissionError(error)) root.permission = 'prompt'
    } finally {
      root.scanning = false
    }
  }
  const order: Record<WeItemOrigin, number> = { default: 0, my: 1, workshop: 2, custom: 3 }
  collected.sort((a, b) => {
    const diff = order[a.origin] - order[b.origin]
    return diff !== 0 ? diff : a.title.localeCompare(b.title)
  })
  items.value = collected
}

export function initLocalLibrary(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const records = await storedRoots()
      for (const record of records) handles.set(record.id, record.handle)
      roots.value = await Promise.all(
        records.map(async (record) => ({
          id: record.id,
          name: record.name,
          addedAt: record.addedAt,
          permission: await permissionOf(record.handle),
          itemCount: 0,
          unsupportedCount: 0,
          scanning: false,
          error: null as WeRootError,
        })),
      )
      initialized.value = true
      void refreshLocalLibrary()
    })()
  }
  return initPromise
}

export function refreshLocalLibrary(): Promise<void> {
  if (scanPromise) return scanPromise
  scanning.value = true
  scanPromise = runScan()
    .catch(() => {
      items.value = []
    })
    .finally(() => {
      scanning.value = false
      scanPromise = null
    })
  return scanPromise
}

export async function addLocalRoot(): Promise<WeRootInfo | null> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker
  if (typeof picker !== 'function') throw new WeError('PICKER_UNAVAILABLE')
  let handle: FileSystemDirectoryHandle
  try {
    handle = await picker({ id: 'lemon-we-root', mode: 'read' })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    if (isPermissionError(error)) throw new WeError('PICKER_DENIED')
    throw new WeError('UNKNOWN', error instanceof Error ? error.message : undefined)
  }
  await initLocalLibrary()
  const id = crypto.randomUUID()
  const record: StoredRoot = { id, name: handle.name, addedAt: Date.now(), handle }
  await (await dbPromise).put(STORE_NAME, record)
  handles.set(id, handle)
  const root: WeRootInfo = {
    id,
    name: handle.name,
    addedAt: record.addedAt,
    permission: await permissionOf(handle),
    itemCount: 0,
    unsupportedCount: 0,
    scanning: true,
    error: null,
  }
  roots.value.push(root)
  await refreshLocalLibrary()
  // A scan that was already running when the root was added does not include the new handle.
  if (root.scanning) await refreshLocalLibrary()
  return roots.value.find((entry) => entry.id === id) ?? root
}

export async function requestRootPermission(rootId: string): Promise<void> {
  const root = roots.value.find((entry) => entry.id === rootId)
  const handle = handles.get(rootId)
  if (!root || !handle) throw new WeError('LOCAL_ROOT_MISSING')
  const capable = handle as PermissionCapableHandle
  let state: PermissionState = 'granted'
  if (typeof capable.requestPermission === 'function') {
    try {
      state = await capable.requestPermission({ mode: 'read' })
    } catch (error) {
      if (isNotFound(error)) {
        root.error = 'missing'
        throw new WeError('LOCAL_ROOT_MISSING')
      }
      throw new WeError('PERMISSION_DENIED')
    }
  }
  root.permission = state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'prompt'
  if (root.permission === 'granted') await refreshLocalLibrary()
}

export async function removeLocalRoot(rootId: string): Promise<void> {
  await (await dbPromise).delete(STORE_NAME, rootId)
  handles.delete(rootId)
  roots.value = roots.value.filter((entry) => entry.id !== rootId)
  items.value = items.value.filter((item) => item.rootId !== rootId)
}

async function getRootHandle(rootId: string): Promise<FileSystemDirectoryHandle> {
  const handle = handles.get(rootId)
  if (handle) return handle
  const record = await (await dbPromise).get(STORE_NAME, rootId)
  const storedHandle = record?.handle
  if (!storedHandle || storedHandle.kind !== 'directory') throw new WeError('LOCAL_ROOT_MISSING')
  handles.set(rootId, storedHandle)
  return storedHandle
}

export async function getItemDirectory(item: WeItem): Promise<FileSystemDirectoryHandle> {
  let dir = await getRootHandle(item.rootId)
  if (item.relativePath) {
    for (const part of item.relativePath.split('/')) {
      if (!part || part === '.' || part === '..') throw new WeError('LOCAL_ROOT_MISSING')
      dir = await dir.getDirectoryHandle(part)
    }
  }
  return dir
}

export async function readItemFile(item: WeItem, relativePath: string): Promise<ReadItemFileResult> {
  const normalized = normalizeRelativePath(relativePath)
  if (!normalized) return { ok: false, reason: 'invalid' }
  try {
    const dir = await getItemDirectory(item)
    const fileHandle = await openFileHandle(dir, normalized)
    const file = await fileHandle.getFile()
    return { ok: true, bytes: await file.arrayBuffer() }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, reason: 'not_found' }
    if (error instanceof WeError && error.code === 'LOCAL_ROOT_MISSING') {
      return { ok: false, reason: 'not_found' }
    }
    if (isPermissionError(error)) return { ok: false, reason: 'denied' }
    return { ok: false, reason: 'error' }
  }
}

export async function readItemBlob(item: WeItem, relativePath: string): Promise<Blob | null> {
  const result = await readItemFile(item, relativePath)
  if (!result.ok) return null
  return new Blob([result.bytes], { type: mimeTypeFor(relativePath) })
}

export async function createItemObjectUrl(item: WeItem, relativePath: string): Promise<string> {
  const result = await readItemFile(item, relativePath)
  if (!result.ok) {
    throw new WeError(
      result.reason === 'denied'
        ? 'PERMISSION_DENIED'
        : result.reason === 'not_found'
          ? 'LOCAL_FILE_NOT_FOUND'
          : 'LOCAL_SCAN_FAILED',
    )
  }
  return URL.createObjectURL(new Blob([result.bytes], { type: mimeTypeFor(relativePath) }))
}

const counts = computed<WeLibraryCounts>(() => {
  let scene = 0
  let video = 0
  let workshop = 0
  for (const item of items.value) {
    if (item.type === 'scene') scene += 1
    else video += 1
    if (item.workshopId) workshop += 1
  }
  return {
    total: items.value.length,
    scene,
    video,
    workshop,
    unsupported: roots.value.reduce((sum, root) => sum + root.unsupportedCount, 0),
  }
})

export function useLocalWallpaperLibrary() {
  return {
    roots,
    items,
    counts,
    scanning,
    initialized,
    init: initLocalLibrary,
    refresh: refreshLocalLibrary,
    addRoot: addLocalRoot,
    removeRoot: removeLocalRoot,
    grantPermission: requestRootPermission,
  }
}
