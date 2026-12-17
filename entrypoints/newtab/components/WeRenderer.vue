<script setup lang="ts">
import { browser } from 'wxt/browser'

import { createItemObjectUrl, readItemFile } from '@newtab/shared/wallpaperEngine/localLibrary'
import type { WeRenderSelection } from '@newtab/shared/wallpaperEngine/selection'

const CHANNEL = 'lemon-we'
const FRAME_SRC = browser.runtime.getURL('/we-renderer.html')

const props = defineProps<{
  selection: WeRenderSelection
  paused: boolean
}>()

const emit = defineEmits<{ error: [message: string] }>()

const frameRef = useTemplateRef<HTMLIFrameElement>('frameRef')
const ready = ref(false)
const errorMessage = ref('')
const previewUrl = ref('')
let previewVersion = 0

function post(message: Record<string, unknown>, transfer: Transferable[] = []) {
  const target = frameRef.value?.contentWindow
  if (!target) return
  try {
    target.postMessage({ channel: CHANNEL, ...message }, '*', transfer)
  } catch (error) {
    console.warn('[wallpaper-engine] Could not post message to renderer:', error)
  }
}

function handleFileRequest(id: unknown, path: unknown) {
  if (typeof id !== 'number' || typeof path !== 'string' || path.length > 4096) return
  void readItemFile(props.selection.item, path)
    .then((result) => {
      if (result.ok) {
        post({ type: 'file-response', id, ok: true, bytes: result.bytes }, [result.bytes])
      } else {
        post({ type: 'file-response', id, ok: false, error: result.reason })
      }
    })
    .catch(() => {
      post({ type: 'file-response', id, ok: false, error: 'error' })
    })
}

function onMessage(event: MessageEvent) {
  const frame = frameRef.value
  if (!frame || event.source !== frame.contentWindow) return
  const data = event.data as {
    channel?: unknown
    type?: unknown
    message?: unknown
    id?: unknown
    path?: unknown
  } | null
  if (!data || typeof data !== 'object' || data.channel !== CHANNEL) return
  if (data.type === 'ready') {
    ready.value = true
    errorMessage.value = ''
    post({ type: props.paused ? 'pause' : 'resume' })
  } else if (data.type === 'error') {
    ready.value = false
    const message =
      typeof data.message === 'string' && data.message
        ? data.message.slice(0, 500)
        : 'Wallpaper Engine renderer error'
    errorMessage.value = message
    console.error('[wallpaper-engine] Renderer error:', message)
    emit('error', message)
  } else if (data.type === 'file-request') {
    handleFileRequest(data.id, data.path)
  }
}

async function refreshPreview() {
  const version = ++previewVersion
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }
  const file = props.selection.item.previewFile
  if (!file) return
  try {
    const url = await createItemObjectUrl(props.selection.item, file)
    if (version !== previewVersion) {
      URL.revokeObjectURL(url)
      return
    }
    previewUrl.value = url
  } catch {
    // Preview is optional.
  }
}

watch(
  () => props.paused,
  (paused) => {
    if (ready.value) post({ type: paused ? 'pause' : 'resume' })
  },
)

watch(
  () => props.selection.key,
  () => {
    ready.value = false
    errorMessage.value = ''
    void refreshPreview()
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('message', onMessage)
})

onBeforeUnmount(() => {
  previewVersion++
  window.removeEventListener('message', onMessage)
  post({ type: 'destroy' })
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }
})
</script>

<template>
  <div class="we-renderer-root">
    <img
      v-if="previewUrl"
      v-show="!ready"
      class="we-renderer-preview"
      :src="previewUrl"
      alt=""
      draggable="false"
    />
    <iframe
      v-if="!errorMessage"
      :key="props.selection.key"
      ref="frameRef"
      class="we-renderer"
      :src="FRAME_SRC"
      sandbox="allow-scripts"
      allow="autoplay"
      referrerpolicy="no-referrer"
      tabindex="-1"
      aria-hidden="true"
    ></iframe>
  </div>
</template>

<style lang="scss">
.we-renderer-root {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.we-renderer,
.we-renderer-preview {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

.we-renderer-preview {
  user-select: none;
  object-fit: cover;
}
</style>
