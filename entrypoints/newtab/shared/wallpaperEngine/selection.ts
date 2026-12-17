import { browser } from 'wxt/browser'

import { normalizeRelativePath, isSafeWorkshopId } from './utils'
import type { WeItem, WeItemOrigin, WeItemType } from './types'

const SELECTION_STORAGE_KEY = 'lemon-wallpaper-engine-selection'

export interface WeSelectionRecord {
  item: WeItem
  selectedAt: number
}

export interface WeRenderSelection extends WeSelectionRecord {
  key: string
}

const ORIGINS: WeItemOrigin[] = ['default', 'my', 'workshop', 'custom']
const TYPES: WeItemType[] = ['scene', 'video']

export function isWeItem(value: unknown): value is WeItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<WeItem>
  if (typeof item.id !== 'string' || !item.id) return false
  if (typeof item.rootId !== 'string' || !item.rootId) return false
  if (typeof item.relativePath !== 'string') return false
  if (item.relativePath !== '' && normalizeRelativePath(item.relativePath) !== item.relativePath) {
    return false
  }
  if (typeof item.title !== 'string' || !item.title) return false
  if (!TYPES.includes(item.type as WeItemType)) return false
  if (!ORIGINS.includes(item.origin as WeItemOrigin)) return false
  if (!Array.isArray(item.tags) || !item.tags.every((tag) => typeof tag === 'string')) return false
  if (item.workshopId !== null && !isSafeWorkshopId(item.workshopId)) return false
  if (item.previewFile !== null && normalizeRelativePath(item.previewFile) !== item.previewFile) {
    return false
  }
  if (item.videoFile !== null && normalizeRelativePath(item.videoFile) !== item.videoFile) {
    return false
  }
  if (item.type === 'video' && !item.videoFile) return false
  return true
}

/** Converts reactive proxies into plain data so Chrome storage does not serialize arrays as objects. */
function toPlainItem(item: WeItem): WeItem {
  return {
    id: item.id,
    rootId: item.rootId,
    relativePath: item.relativePath,
    title: item.title,
    type: item.type,
    tags: [...item.tags],
    workshopId: item.workshopId,
    origin: item.origin,
    previewFile: item.previewFile,
    videoFile: item.videoFile,
  }
}

function parseSelection(raw: unknown): WeSelectionRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Partial<WeSelectionRecord>
  if (!isWeItem(record.item)) return null
  return {
    item: toPlainItem(record.item),
    selectedAt: typeof record.selectedAt === 'number' ? record.selectedAt : Date.now(),
  }
}

const selection = ref<WeSelectionRecord | null>(null)
const selectionLoaded = ref(false)
let initPromise: Promise<void> | null = null

const selectionView = computed<WeRenderSelection | null>(() => {
  const record = selection.value
  if (!record) return null
  const item = record.item
  return {
    ...record,
    key: `${item.id}:${item.type}:${item.previewFile ?? ''}:${item.videoFile ?? ''}`,
  }
})

async function loadSelection() {
  const stored = await browser.storage.local.get(SELECTION_STORAGE_KEY)
  selection.value = parseSelection(stored[SELECTION_STORAGE_KEY])
  selectionLoaded.value = true
  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !(SELECTION_STORAGE_KEY in changes)) return
    selection.value = parseSelection(changes[SELECTION_STORAGE_KEY]?.newValue)
  })
}

export function initWallpaperEngineSelection(): Promise<void> {
  if (!initPromise) initPromise = loadSelection()
  return initPromise
}

export async function setWallpaperEngineSelection(item: WeItem): Promise<void> {
  if (!isWeItem(item)) throw new Error('Invalid Wallpaper Engine selection')
  const record: WeSelectionRecord = { item: toPlainItem(item), selectedAt: Date.now() }
  selection.value = record
  await browser.storage.local.set({ [SELECTION_STORAGE_KEY]: record })
}

export async function clearWallpaperEngineSelection(): Promise<void> {
  selection.value = null
  await browser.storage.local.remove(SELECTION_STORAGE_KEY)
}

export function useWallpaperEngineSelection() {
  return {
    selection,
    selectionView,
    selectionLoaded,
    init: initWallpaperEngineSelection,
    select: setWallpaperEngineSelection,
    clear: clearWallpaperEngineSelection,
  }
}
