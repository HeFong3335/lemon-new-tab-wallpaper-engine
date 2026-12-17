import { browser } from 'wxt/browser'

import type { WeItem, WeRotationConfig, WeRotationUnit, WorkshopTagMatch } from './types'

export const ROTATION_STORAGE_KEY = 'lemon-wallpaper-engine-rotation'
export const ROTATION_UNITS: WeRotationUnit[] = ['seconds', 'minutes']
export const ROTATION_LIMITS: Record<WeRotationUnit, { min: number; max: number }> = {
  seconds: { min: 5, max: 86400 },
  minutes: { min: 1, max: 1440 },
}
const ROTATION_LOCK_NAME = 'lemon-wallpaper-engine-rotation'
const DEFAULT_ROTATION: WeRotationConfig = {
  enabled: false,
  interval: 10,
  unit: 'minutes',
  tags: [],
  tagMatch: 'any',
  lastRotatedAt: 0,
}

const rotation = ref<WeRotationConfig>({ ...DEFAULT_ROTATION, tags: [] })
const rotationLoaded = ref(false)
let initPromise: Promise<void> | null = null

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function clampInterval(value: unknown, unit: WeRotationUnit): number {
  const limits = ROTATION_LIMITS[unit]
  const fallback = unit === 'seconds' ? 30 : 10
  const numeric = Number(value)
  const interval = Number.isFinite(numeric) ? Math.trunc(numeric) : fallback
  return Math.min(limits.max, Math.max(limits.min, interval))
}

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const tags: string[] = []
  const seen = new Set<string>()
  for (const value of raw) {
    if (typeof value !== 'string') continue
    const tag = value.trim().slice(0, 40)
    if (!tag) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
    if (tags.length >= 16) break
  }
  return tags
}

function normalizeRotationConfig(raw: unknown): WeRotationConfig {
  if (!isRecord(raw)) return { ...DEFAULT_ROTATION, tags: [] }
  const unit: WeRotationUnit = raw.unit === 'seconds' ? 'seconds' : 'minutes'
  const tags = normalizeTags(raw.tags)
  const tagMatch: WorkshopTagMatch =
    tags.length > 1 && raw.tagMatch === 'all' ? 'all' : 'any'
  const numericLastRotatedAt =
    typeof raw.lastRotatedAt === 'number' && Number.isFinite(raw.lastRotatedAt)
      ? Math.trunc(raw.lastRotatedAt)
      : 0
  return {
    enabled: raw.enabled === true,
    interval: clampInterval(raw.interval, unit),
    unit,
    tags,
    tagMatch,
    lastRotatedAt:
      numericLastRotatedAt > 0 ? Math.min(numericLastRotatedAt, Date.now()) : 0,
  }
}

function plainRotation(config: WeRotationConfig): WeRotationConfig {
  return { ...config, tags: [...config.tags] }
}

async function persistRotation(next: WeRotationConfig) {
  const plain = plainRotation(next)
  rotation.value = plain
  await browser.storage.local.set({ [ROTATION_STORAGE_KEY]: plain })
}

async function loadRotation() {
  const stored = await browser.storage.local.get(ROTATION_STORAGE_KEY)
  rotation.value = normalizeRotationConfig(stored[ROTATION_STORAGE_KEY])
  rotationLoaded.value = true
  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !(ROTATION_STORAGE_KEY in changes)) return
    rotation.value = normalizeRotationConfig(changes[ROTATION_STORAGE_KEY]?.newValue)
  })
}

export function initWallpaperEngineRotation(): Promise<void> {
  if (!initPromise) initPromise = loadRotation()
  return initPromise
}

export function getRotationIntervalMs(config: WeRotationConfig): number {
  const unitMs = config.unit === 'minutes' ? 60_000 : 1_000
  return Math.max(1, config.interval) * unitMs
}

export function itemMatchesRotationTags(
  item: Pick<WeItem, 'tags'>,
  config: Pick<WeRotationConfig, 'tags' | 'tagMatch'>,
): boolean {
  const selected = config.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)
  if (!selected.length) return true
  const itemTags = new Set(item.tags.map((tag) => tag.trim().toLowerCase()))
  return config.tagMatch === 'all'
    ? selected.every((tag) => itemTags.has(tag))
    : selected.some((tag) => itemTags.has(tag))
}

export function getRotationCandidates(items: WeItem[], config: WeRotationConfig): WeItem[] {
  return items.filter((item) => itemMatchesRotationTags(item, config))
}

function sameTags(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((tag, index) => tag.toLowerCase() === right[index]?.toLowerCase())
  )
}

export async function updateWallpaperEngineRotation(
  patch: Partial<WeRotationConfig>,
): Promise<void> {
  await initWallpaperEngineRotation()
  const current = rotation.value
  const merged = normalizeRotationConfig({
    ...current,
    ...patch,
    tags: patch.tags ?? current.tags,
  })
  const scheduleChanged =
    merged.enabled !== current.enabled ||
    merged.interval !== current.interval ||
    merged.unit !== current.unit ||
    merged.tagMatch !== current.tagMatch ||
    !sameTags(merged.tags, current.tags)
  if (scheduleChanged) merged.lastRotatedAt = merged.enabled ? Date.now() : 0
  await persistRotation(merged)
}

export async function resetWallpaperEngineRotationTimer(): Promise<void> {
  await initWallpaperEngineRotation()
  if (!rotation.value.enabled) return
  await persistRotation({
    ...rotation.value,
    tags: [...rotation.value.tags],
    lastRotatedAt: Date.now(),
  })
}

export function useWallpaperEngineRotation() {
  return {
    config: rotation,
    loaded: rotationLoaded,
    init: initWallpaperEngineRotation,
    update: updateWallpaperEngineRotation,
    resetTimer: resetWallpaperEngineRotationTimer,
  }
}

export interface WallpaperEngineRotationControllerOptions {
  active: () => boolean
  candidates: () => WeItem[]
  currentId: () => string | null
  select: (item: WeItem) => Promise<void>
}

async function withRotationLock(task: () => Promise<void>): Promise<void> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (locks && typeof locks.request === 'function') {
    await locks.request(ROTATION_LOCK_NAME, task)
    return
  }
  await task()
}

/** Starts the visible-tab rotation timer and returns a cleanup function. */
export function useWallpaperEngineRotationController(
  options: WallpaperEngineRotationControllerOptions,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let rotating = false

  function clearTimer() {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  async function rotateIfDue() {
    if (stopped || rotating) return
    if (!options.active()) return
    rotating = true
    try {
      await withRotationLock(async () => {
        if (stopped || !options.active()) return
        const stored = await browser.storage.local.get(ROTATION_STORAGE_KEY)
        const current = normalizeRotationConfig(stored[ROTATION_STORAGE_KEY] ?? rotation.value)
        if (!current.enabled) return
        const now = Date.now()
        const anchor = current.lastRotatedAt || now
        if (now - anchor < getRotationIntervalMs(current)) return
        const candidates = options.candidates()
        if (!candidates.length) return
        const currentId = options.currentId()
        const index = currentId ? candidates.findIndex((item) => item.id === currentId) : -1
        const next = candidates[(index + 1) % candidates.length] ?? candidates[0]
        if (!next) return
        if (next.id !== currentId) {
          try {
            await options.select(next)
          } catch (error) {
            console.warn('[wallpaper-engine] Could not rotate wallpaper:', error)
          }
        }
        await persistRotation({
          ...current,
          tags: [...current.tags],
          lastRotatedAt: Date.now(),
        })
      })
    } catch (error) {
      console.warn('[wallpaper-engine] Rotation check failed:', error)
    } finally {
      rotating = false
    }
  }

  const stopWatch = watchEffect(() => {
    const loaded = rotationLoaded.value
    const config = rotation.value
    const active = options.active()
    const candidates = options.candidates()
    // Calling schedule() after the reactive reads keeps the timer aligned with config changes.
    clearTimer()
    if (stopped || !loaded || !config.enabled || !active || !candidates.length) return
    if (rotating) return
    const interval = getRotationIntervalMs(config)
    const anchor = config.lastRotatedAt || Date.now()
    const delay = Math.max(0, anchor + interval - Date.now())
    timer = setTimeout(() => {
      timer = undefined
      void rotateIfDue()
    }, delay)
  })

  return () => {
    stopped = true
    clearTimer()
    stopWatch()
  }
}
