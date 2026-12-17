<script setup lang="ts">
import { useTranslation } from 'i18next-vue'
import FolderOpenRound from '~icons/ic/round-folder-open'
import LockRound from '~icons/ic/round-lock'
import OpenInNewRound from '~icons/ic/round-open-in-new'
import RefreshRound from '~icons/ic/round-refresh'
import SearchRound from '~icons/ic/round-search'
import WallpaperRound from '~icons/ic/round-wallpaper'

import { browser } from 'wxt/browser'

import { isWeErrorCode, weErrorKey } from '@newtab/shared/wallpaperEngine/errors'
import {
  createItemObjectUrl,
  useLocalWallpaperLibrary,
} from '@newtab/shared/wallpaperEngine/localLibrary'
import {
  ROTATION_LIMITS,
  ROTATION_UNITS,
  getRotationCandidates,
  useWallpaperEngineRotation,
} from '@newtab/shared/wallpaperEngine/rotation'
import { useWallpaperEngineSelection } from '@newtab/shared/wallpaperEngine/selection'
import { useWallpaperEngineSteam } from '@newtab/shared/wallpaperEngine/steam'
import { workshopTagLabelKey } from '@newtab/shared/wallpaperEngine/tagLabels'
import type {
  SteamProfile,
  WeItem,
  WeItemType,
  WeRootInfo,
  WeRotationConfig,
  WeRotationUnit,
  WorkshopTagMatch,
} from '@newtab/shared/wallpaperEngine/types'

import WeWorkshopDialog from './WeWorkshopDialog.vue'

const emit = defineEmits<{
  activate: []
}>()

const { t } = useTranslation('wallpaperEngine')
const {
  roots,
  items,
  scanning,
  init: initLibrary,
  refresh: refreshLibrary,
  addRoot,
  removeRoot,
  grantPermission,
} = useLocalWallpaperLibrary()
const {
  profile: steamProfile,
  hasApiKey,
  init: initSteam,
  login: loginSteam,
  logout: logoutSteam,
  saveApiKey,
  clearApiKey,
} = useWallpaperEngineSteam()
const {
  selection,
  init: initSelection,
  select,
  clear: clearSelection,
} = useWallpaperEngineSelection()
const {
  config: rotationConfig,
  init: initRotation,
  update: updateRotation,
  resetTimer: resetRotationTimer,
} = useWallpaperEngineRotation()

const tab = ref<'wallpapers' | 'steam'>('wallpapers')
const filter = ref<'all' | WeItemType>('all')
const searchQuery = ref('')
const localError = ref('')
const steamError = ref('')
const adding = ref(false)
const refreshing = ref(false)
const selectingId = ref('')
const rootBusyId = ref('')
const removingRootId = ref('')
const workshopOpen = ref(false)
const loginBusy = ref(false)
const loggingOut = ref(false)
const apiKeyInput = ref('')
const apiKeyBusy = ref(false)
const rotationBusy = ref(false)

const previewUrls = reactive<Record<string, string>>({})
const previewRequested = new Set<string>()
let disposed = false

const filterOptions: { value: 'all' | WeItemType; labelKey: string }[] = [
  { value: 'all', labelKey: 'local.filters.all' },
  { value: 'scene', labelKey: 'local.filters.scene' },
  { value: 'video', labelKey: 'local.filters.video' },
]

function tagLabel(tag: string): string {
  const key = workshopTagLabelKey(tag)
  return key ? t(key) : tag
}

const searchedItems = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return items.value
  return items.value.filter((item) =>
    [item.title, item.relativePath, item.workshopId ?? '', ...item.tags].some((text) =>
      text.toLowerCase().includes(query),
    ),
  )
})
const filteredItems = computed(() =>
  filter.value === 'all'
    ? searchedItems.value
    : searchedItems.value.filter((item) => item.type === filter.value),
)
const needsPermission = computed(() => roots.value.some((root) => root.permission !== 'granted'))
const workshopInstalled = computed(() =>
  items.value.filter((item): item is WeItem & { workshopId: string } => Boolean(item.workshopId)),
)
const apiKeyValid = computed(() => /^[0-9a-fA-F]{32}$/.test(apiKeyInput.value.trim()))
const steam = computed<SteamProfile | null>(() => steamProfile.value)
const rotationLimits = computed(() => ROTATION_LIMITS[rotationConfig.value.unit])
const rotationCandidateCount = computed(() =>
  getRotationCandidates(items.value, rotationConfig.value).length,
)
const localTags = computed(() => {
  const tags = new Set<string>()
  for (const item of items.value) {
    for (const tag of item.tags) {
      const trimmed = tag.trim()
      if (trimmed) tags.add(trimmed)
    }
  }
  return [...tags].sort((left, right) => tagLabel(left).localeCompare(tagLabel(right)))
})
const rotationSummary = computed(() => {
  const { interval, unit } = rotationConfig.value
  return t('rotation.summary', {
    interval,
    unit: t(`rotation.units.${unit}`),
    count: rotationCandidateCount.value,
  })
})

function errorText(error: unknown, fallbackKey: string): string {
  const key = weErrorKey(error)
  return key === 'errors.unknown' ? fallbackKey : key
}

function showActionError(error: unknown, fallbackKey: string) {
  ElMessage.error(t(errorText(error, fallbackKey)))
}

function previewSrc(item: WeItem): string {
  return previewUrls[item.id] ?? ''
}

function filterCount(value: 'all' | WeItemType): number {
  return value === 'all'
    ? searchedItems.value.length
    : searchedItems.value.filter((item) => item.type === value).length
}

function isSelected(item: WeItem): boolean {
  return selection.value?.item.id === item.id
}

function rootStatusKey(root: WeRootInfo): string {
  if (root.error === 'missing') return 'roots.missing'
  if (root.error === 'failed') return 'roots.failed'
  if (root.permission === 'prompt') return 'roots.permissionPrompt'
  if (root.permission === 'denied') return 'roots.permissionDenied'
  return ''
}

function prunePreviews() {
  const validIds = new Set(items.value.map((item) => item.id))
  for (const id of Object.keys(previewUrls)) {
    if (validIds.has(id)) continue
    URL.revokeObjectURL(previewUrls[id]!)
    delete previewUrls[id]
  }
  for (const id of previewRequested) {
    if (!validIds.has(id)) previewRequested.delete(id)
  }
}

async function loadPreviews() {
  prunePreviews()
  const pending = filteredItems.value
    .filter((item) => item.previewFile && !previewRequested.has(item.id))
    .slice(0, 160)
  if (!pending.length) return
  for (const item of pending) previewRequested.add(item.id)
  let index = 0
  const worker = async () => {
    while (index < pending.length) {
      const item = pending[index++]!
      const file = item.previewFile
      if (!file) continue
      try {
        const url = await createItemObjectUrl(item, file)
        if (disposed || !items.value.some((entry) => entry.id === item.id)) {
          URL.revokeObjectURL(url)
          continue
        }
        previewUrls[item.id] = url
      } catch {
        // Preview is optional.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, () => worker()))
}

watch(items, prunePreviews)
watch(filteredItems, () => void loadPreviews(), { immediate: true })

async function addRootFlow() {
  if (adding.value) return
  adding.value = true
  localError.value = ''
  try {
    const root = await addRoot()
    if (root) ElMessage.success(t('roots.added', { name: root.name }))
  } catch (error) {
    localError.value = errorText(error, 'errors.scanFailed')
  } finally {
    adding.value = false
  }
}

async function authorizeRoot(root: WeRootInfo) {
  if (rootBusyId.value) return
  rootBusyId.value = root.id
  localError.value = ''
  try {
    await grantPermission(root.id)
  } catch (error) {
    localError.value = errorText(error, 'errors.permissionDenied')
  } finally {
    rootBusyId.value = ''
  }
}

async function removeRootFlow(root: WeRootInfo) {
  if (removingRootId.value) return
  try {
    await ElMessageBox.confirm(t('roots.removeConfirm', { name: root.name }), t('roots.removeTitle'), {
      type: 'warning',
    })
  } catch {
    return
  }
  removingRootId.value = root.id
  localError.value = ''
  try {
    await removeRoot(root.id)
    if (selection.value?.item.rootId === root.id) await clearSelection()
    ElMessage.success(t('roots.removed'))
  } catch (error) {
    localError.value = errorText(error, 'errors.scanFailed')
  } finally {
    removingRootId.value = ''
  }
}

async function rescan() {
  if (refreshing.value) return
  refreshing.value = true
  localError.value = ''
  try {
    await refreshLibrary()
  } catch (error) {
    localError.value = errorText(error, 'errors.refreshFailed')
  } finally {
    refreshing.value = false
  }
}

async function selectItem(item: WeItem): Promise<boolean> {
  if (selectingId.value) return false
  selectingId.value = item.id
  try {
    await select(item)
    emit('activate')
    void resetRotationTimer().catch((error) => {
      console.warn('[wallpaper-engine] Could not reset rotation timer:', error)
    })
    ElMessage.success(t('local.selected'))
    return true
  } catch (error) {
    showActionError(error, 'errors.selectFailed')
    return false
  } finally {
    selectingId.value = ''
  }
}

async function updateRotationSettings(patch: Partial<WeRotationConfig>) {
  if (rotationBusy.value) return
  rotationBusy.value = true
  try {
    await updateRotation(patch)
  } catch (error) {
    showActionError(error, 'errors.rotationFailed')
  } finally {
    rotationBusy.value = false
  }
}

function onRotationToggle(value: unknown) {
  void updateRotationSettings({ enabled: Boolean(value) })
}

function onRotationIntervalChange(value: number | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return
  const limits = rotationLimits.value
  const interval = Math.min(limits.max, Math.max(limits.min, Math.trunc(value)))
  if (interval === rotationConfig.value.interval) return
  void updateRotationSettings({ interval })
}

function onRotationUnitChange(value: unknown) {
  if (value !== 'seconds' && value !== 'minutes') return
  if (value === rotationConfig.value.unit) return
  void updateRotationSettings({ unit: value as WeRotationUnit })
}

function onRotationTagsChange(value: unknown) {
  const tags = Array.isArray(value)
    ? value.filter((tag): tag is string => typeof tag === 'string')
    : []
  const tagMatch: WorkshopTagMatch =
    tags.length > 1 ? rotationConfig.value.tagMatch : 'any'
  void updateRotationSettings({ tags, tagMatch })
}

function onRotationTagMatchChange(value: unknown) {
  if (value !== 'any' && value !== 'all') return
  if (value === rotationConfig.value.tagMatch) return
  void updateRotationSettings({ tagMatch: value })
}

async function useInstalled(item: WeItem) {
  if (await selectItem(item)) workshopOpen.value = false
}

const WORKSHOP_URL = 'https://steamcommunity.com/app/431960/workshop/'

async function openSteamWorkshop() {
  if (await openExternal(WORKSHOP_URL)) {
    ElMessage.success(t('workshop.openedInSteam'))
  }
}

async function openWorkshop() {
  if (!hasApiKey.value) {
    await openSteamWorkshop()
    return
  }
  workshopOpen.value = true
}

function isSteamCommunityUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    return (
      url.protocol === 'https:' &&
      url.hostname === 'steamcommunity.com' &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

async function openExternal(url: string): Promise<boolean> {
  if (!isSteamCommunityUrl(url)) return false
  try {
    await browser.tabs.create({ url })
    return true
  } catch {
    ElMessage.error(t('errors.unknown'))
    return false
  }
}

async function startLogin() {
  if (loginBusy.value) return
  loginBusy.value = true
  steamError.value = ''
  try {
    await loginSteam()
    ElMessage.success(t('steam.loginSuccess'))
  } catch (error) {
    if (isWeErrorCode(error, 'STEAM_AUTH_CANCELLED')) {
      ElMessage.info(t('errors.authCancelled'))
    } else {
      steamError.value = errorText(error, 'errors.loginFailed')
    }
  } finally {
    loginBusy.value = false
  }
}

async function logoutFlow() {
  if (loggingOut.value) return
  try {
    await ElMessageBox.confirm(t('steam.logoutConfirm'), t('steam.logoutConfirmTitle'), {
      type: 'warning',
    })
  } catch {
    return
  }
  loggingOut.value = true
  steamError.value = ''
  try {
    await logoutSteam()
    ElMessage.success(t('steam.logoutDone'))
  } catch (error) {
    steamError.value = errorText(error, 'errors.logoutFailed')
  } finally {
    loggingOut.value = false
  }
}

async function saveKeyFlow() {
  if (apiKeyBusy.value || !apiKeyValid.value) return
  apiKeyBusy.value = true
  steamError.value = ''
  try {
    await saveApiKey(apiKeyInput.value.trim())
    apiKeyInput.value = ''
    ElMessage.success(t('steam.apiKeySaved'))
  } catch (error) {
    steamError.value = errorText(error, 'errors.apiKeySaveFailed')
  } finally {
    apiKeyBusy.value = false
  }
}

async function clearKeyFlow() {
  if (apiKeyBusy.value) return
  try {
    await ElMessageBox.confirm(t('steam.apiKeyClearConfirm'), t('steam.apiKeyClear'), {
      type: 'warning',
    })
  } catch {
    return
  }
  apiKeyBusy.value = true
  steamError.value = ''
  try {
    await clearApiKey()
    ElMessage.success(t('steam.apiKeyCleared'))
  } catch (error) {
    steamError.value = errorText(error, 'errors.apiKeyClearFailed')
  } finally {
    apiKeyBusy.value = false
  }
}

onMounted(() => {
  void initLibrary().catch((error) => {
    console.error('[wallpaper-engine] Library init failed:', error)
    localError.value = errorText(error, 'errors.scanFailed')
  })
  void initSelection().catch((error) => {
    console.error('[wallpaper-engine] Selection init failed:', error)
  })
  void initRotation().catch((error) => {
    console.error('[wallpaper-engine] Rotation init failed:', error)
  })
  void initSteam().catch((error) => {
    console.error('[wallpaper-engine] Steam init failed:', error)
    steamError.value = errorText(error, 'errors.unknown')
  })
})

onUnmounted(() => {
  disposed = true
  for (const url of Object.values(previewUrls)) URL.revokeObjectURL(url)
  for (const key of Object.keys(previewUrls)) delete previewUrls[key]
})
</script>

<template>
  <div class="we-panel">
    <div class="we-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="we-tab"
        :class="{ active: tab === 'wallpapers' }"
        :aria-selected="tab === 'wallpapers'"
        @click="tab = 'wallpapers'"
      >
        {{ t('tabs.wallpapers') }}
      </button>
      <button
        type="button"
        role="tab"
        class="we-tab"
        :class="{ active: tab === 'steam' }"
        :aria-selected="tab === 'steam'"
        @click="tab = 'steam'"
      >
        {{ t('tabs.steam') }}
      </button>
    </div>

    <template v-if="tab === 'wallpapers'">
      <el-alert
        v-if="localError"
        type="error"
        :closable="false"
        show-icon
        :title="t(localError)"
      />

      <section class="we-setup">
        <div class="we-setup__heading">
          <span class="we-setup__icon"><WallpaperRound aria-hidden="true" /></span>
          <div>
            <h4>{{ t('roots.title') }}</h4>
            <p>{{ t('roots.description') }}</p>
          </div>
        </div>
        <div class="we-setup__actions">
          <el-button type="primary" :loading="adding" @click="addRootFlow">
            <template #icon><FolderOpenRound aria-hidden="true" /></template>
            {{ adding ? t('roots.adding') : t('roots.addFolder') }}
          </el-button>
          <el-button text :loading="scanning || refreshing" :disabled="!roots.length" @click="rescan">
            <template #icon><RefreshRound aria-hidden="true" /></template>
            {{ scanning ? t('roots.scanning') : t('roots.rescan') }}
          </el-button>
        </div>
      </section>

      <div v-if="roots.length" class="we-roots">
        <div v-for="root in roots" :key="root.id" class="we-root">
          <div class="we-root__info">
            <strong :title="root.name">{{ root.name }}</strong>
            <span class="we-root__meta">
              {{ t('roots.summary', { count: root.itemCount }) }}
              <template v-if="root.unsupportedCount">
                · {{ t('roots.unsupported', { count: root.unsupportedCount }) }}
              </template>
            </span>
            <span v-if="rootStatusKey(root)" class="we-root__warning">
              {{ t(rootStatusKey(root)) }}
            </span>
          </div>
          <div class="we-root__actions">
            <el-button
              v-if="root.permission !== 'granted' || root.error"
              size="small"
              text
              type="primary"
              :loading="rootBusyId === root.id"
              @click="authorizeRoot(root)"
            >
              {{ t('roots.authorize') }}
            </el-button>
            <el-button
              size="small"
              text
              type="danger"
              :loading="removingRootId === root.id"
              @click="removeRootFlow(root)"
            >
              {{ t('roots.remove') }}
            </el-button>
          </div>
        </div>
      </div>

      <section
        v-if="items.length"
        class="we-rotation"
        :class="{ 'we-rotation--on': rotationConfig.enabled }"
      >
        <div class="we-rotation__head">
          <div class="we-rotation__title">
            <strong>{{ t('rotation.title') }}</strong>
            <span>{{
              rotationConfig.enabled ? rotationSummary : t('rotation.description')
            }}</span>
          </div>
          <el-switch
            :model-value="rotationConfig.enabled"
            :loading="rotationBusy"
            :aria-label="t('rotation.title')"
            @change="onRotationToggle"
          />
        </div>
        <template v-if="rotationConfig.enabled">
          <div class="we-rotation__controls">
            <el-input-number
              :model-value="rotationConfig.interval"
              :min="rotationLimits.min"
              :max="rotationLimits.max"
              :step="1"
              size="small"
              controls-position="right"
              class="we-rotation__interval"
              :aria-label="t('rotation.intervalLabel')"
              @change="onRotationIntervalChange"
            />
            <el-select
              :model-value="rotationConfig.unit"
              size="small"
              class="we-rotation__unit"
              :aria-label="t('rotation.intervalLabel')"
              @change="onRotationUnitChange"
            >
              <el-option
                v-for="unit in ROTATION_UNITS"
                :key="unit"
                :label="t(`rotation.units.${unit}`)"
                :value="unit"
              />
            </el-select>
            <el-select
              :model-value="rotationConfig.tags"
              multiple
              filterable
              clearable
              collapse-tags
              collapse-tags-tooltip
              size="small"
              class="we-rotation__tags"
              :disabled="!localTags.length"
              :placeholder="t('rotation.tagsPlaceholder')"
              :aria-label="t('rotation.tagsPlaceholder')"
              @change="onRotationTagsChange"
            >
              <el-option
                v-for="tag in localTags"
                :key="tag"
                :label="tagLabel(tag)"
                :value="tag"
              />
            </el-select>
            <el-select
              v-if="rotationConfig.tags.length > 1"
              :model-value="rotationConfig.tagMatch"
              size="small"
              class="we-rotation__match"
              :aria-label="t('rotation.tagMatch.any')"
              @change="onRotationTagMatchChange"
            >
              <el-option :label="t('rotation.tagMatch.any')" value="any" />
              <el-option :label="t('rotation.tagMatch.all')" value="all" />
            </el-select>
          </div>
          <p v-if="rotationCandidateCount < 2" class="we-rotation__warning">
            {{ t('rotation.fewCandidates') }}
          </p>
        </template>
      </section>

      <el-input
        v-model="searchQuery"
        class="we-search"
        :placeholder="t('local.searchPlaceholder')"
        clearable
      >
        <template #prefix><SearchRound aria-hidden="true" /></template>
      </el-input>

      <div class="we-toolbar we-toolbar--wrap">
        <div class="we-filters" role="group" :aria-label="t('local.filters.all')">
          <button
            v-for="option in filterOptions"
            :key="option.value"
            type="button"
            class="we-filter"
            :class="{ active: filter === option.value }"
            :aria-pressed="filter === option.value"
            @click="filter = option.value"
          >
            {{ t(option.labelKey) }}
            <span>{{ filterCount(option.value) }}</span>
          </button>
        </div>
        <el-button text type="primary" @click="openWorkshop">
          {{ hasApiKey ? t('workshop.open') : t('workshop.browseSteam') }}
        </el-button>
      </div>

      <div v-if="scanning && !items.length" class="we-empty">{{ t('local.loading') }}</div>
      <div v-else-if="!roots.length" class="we-empty">{{ t('local.noRoots') }}</div>
      <div v-else-if="needsPermission && !items.length" class="we-empty">
        {{ t('local.authorizeHint') }}
      </div>
      <div v-else-if="!items.length" class="we-empty">{{ t('local.empty') }}</div>
      <div v-else-if="!filteredItems.length" class="we-empty">{{ t('local.emptyFilter') }}</div>
      <div v-else class="we-grid">
        <button
          v-for="item in filteredItems"
          :key="item.id"
          type="button"
          class="we-tile"
          :class="{ 'we-tile--active': isSelected(item) }"
          :aria-pressed="isSelected(item)"
          :disabled="Boolean(selectingId)"
          :title="item.title"
          @click="selectItem(item)"
        >
          <span class="we-tile__preview">
            <el-image v-if="previewSrc(item)" :src="previewSrc(item)" fit="cover" lazy>
              <template #error>
                <span class="we-tile__placeholder"><WallpaperRound aria-hidden="true" /></span>
              </template>
              <template #placeholder>
                <span class="we-tile__placeholder"><WallpaperRound aria-hidden="true" /></span>
              </template>
            </el-image>
            <span v-else class="we-tile__placeholder"><WallpaperRound aria-hidden="true" /></span>
            <span class="we-tile__type">{{ t(`types.${item.type}`) }}</span>
            <span v-if="isSelected(item)" class="we-tile__using">
              {{ t('local.using') }}
            </span>
          </span>
          <span class="we-tile__title">{{ item.title }}</span>
          <span class="we-tile__meta">
            {{ t(`types.${item.type}`) }} · {{ t(`local.origin.${item.origin}`) }}
          </span>
        </button>
      </div>
    </template>

    <template v-else>
      <el-alert
        v-if="steamError"
        type="error"
        :closable="false"
        show-icon
        :title="t(steamError)"
      />

      <el-alert
        v-if="!hasApiKey"
        type="info"
        :closable="false"
        show-icon
        :title="t('workshop.noKeyHint')"
      />

      <div class="we-card">
        <h4>{{ t('steam.accountTitle') }}</h4>
        <div v-if="steam" class="we-steam-account">
          <el-avatar :size="36" :src="steam.avatarUrl ?? undefined" :alt="steam.personaName ?? ''">
            {{ steam.personaName?.slice(0, 1) }}
          </el-avatar>
          <div class="we-steam-account__info">
            <strong>{{ steam.personaName || steam.steamId }}</strong>
            <span>{{ t('steam.loggedInAs', { name: steam.personaName || steam.steamId }) }}</span>
          </div>
          <el-button text :loading="loggingOut" :disabled="loginBusy" @click="logoutFlow">
            {{ t('steam.logout') }}
          </el-button>
        </div>
        <p v-else class="we-hint">{{ t('steam.notLoggedIn') }}</p>
        <el-button
          v-if="!steam"
          type="primary"
          :loading="loginBusy"
          @click="startLogin"
        >
          {{ loginBusy ? t('steam.loggingIn') : t('steam.login') }}
        </el-button>
        <p class="we-hint">{{ t('steam.loginHint') }}</p>
      </div>

      <div class="we-card">
        <h4>{{ t('steam.apiKeyTitle') }}</h4>
        <div class="we-key-state" :class="{ 'we-key-state--ok': hasApiKey }">
          <LockRound aria-hidden="true" />
          <span>{{ hasApiKey ? t('steam.apiKeyPresent') : t('steam.apiKeyMissing') }}</span>
        </div>
        <p class="we-hint">{{ t('steam.apiKeyHint') }}</p>
        <div v-if="!hasApiKey" class="we-key-form">
          <el-input
            v-model="apiKeyInput"
            type="password"
            show-password
            maxlength="32"
            spellcheck="false"
            autocomplete="off"
            :placeholder="t('steam.apiKeyPlaceholder')"
            @keydown.enter.prevent="saveKeyFlow"
          />
          <el-button
            type="primary"
            :loading="apiKeyBusy"
            :disabled="!apiKeyValid"
            @click="saveKeyFlow"
          >
            {{ apiKeyBusy ? t('steam.apiKeySaving') : t('steam.apiKeySave') }}
          </el-button>
        </div>
        <div class="we-actions">
          <el-button
            text
            type="primary"
            @click="openExternal('https://steamcommunity.com/dev/apikey')"
          >
            <template #icon><OpenInNewRound aria-hidden="true" /></template>
            {{ t('steam.apiKeyGet') }}
          </el-button>
          <el-button
            v-if="hasApiKey"
            text
            type="danger"
            :loading="apiKeyBusy"
            @click="clearKeyFlow"
          >
            {{ t('steam.apiKeyClear') }}
          </el-button>
        </div>
      </div>

      <div class="we-actions we-actions--wrap">
        <el-button type="primary" plain @click="openSteamWorkshop">
          <template #icon><OpenInNewRound aria-hidden="true" /></template>
          {{ t('workshop.browseSteam') }}
        </el-button>
        <el-button v-if="hasApiKey" type="primary" @click="openWorkshop">
          {{ t('workshop.searchHere') }}
        </el-button>
      </div>
    </template>

    <p class="we-security">
      <LockRound aria-hidden="true" />
      <span><strong>{{ t('security.title') }}</strong> {{ t('security.note') }}</span>
    </p>

    <WeWorkshopDialog
      v-model="workshopOpen"
      :installed="workshopInstalled"
      @use-installed="useInstalled"
      @refresh="rescan"
    />
  </div>
</template>

<style lang="scss">
.we-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.we-setup {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 10px;

  &__heading {
    display: flex;
    gap: 10px;
    align-items: flex-start;

    h4 {
      margin: 0 0 4px;
      font-size: 14px;
    }

    p {
      margin: 0;
      font-size: 12px;
      line-height: 1.5;
      color: var(--el-text-color-secondary);
    }
  }

  &__icon {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 34px;
    height: 34px;
    font-size: 20px;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-radius: 10px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;

    .el-button + .el-button {
      margin-left: 0;
    }
  }
}

.we-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-secondary);
}

.we-roots {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.we-root {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 8px;

  &__info {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;

    strong {
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 12px;
      white-space: nowrap;
    }
  }

  &__meta {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  &__warning {
    font-size: 11px;
    color: var(--el-color-warning);
  }

  &__actions {
    display: flex;
    flex: 0 0 auto;
    gap: 2px;
    align-items: center;

    .el-button + .el-button {
      margin-left: 0;
    }
  }
}

.we-toolbar {
  display: flex;
  gap: 4px;
  align-items: center;
  min-height: 28px;

  &--wrap {
    flex-wrap: wrap;
    justify-content: space-between;
  }

  .el-button + .el-button {
    margin-left: 0;
  }
}

.we-tabs {
  display: flex;
  gap: 4px;
  padding: 3px;
  background: var(--el-fill-color-light);
  border-radius: 10px;
}

.we-tab {
  flex: 1;
  padding: 7px 8px;
  font: inherit;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 7px;

  &.active {
    font-weight: 600;
    color: var(--el-color-primary);
    background: var(--el-bg-color);
    box-shadow: 0 1px 3px rgb(0 0 0 / 8%);
  }
}

.we-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.we-filter {
  padding: 3px 8px;
  font: inherit;
  font-size: 11px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;

  span {
    margin-left: 2px;
    color: var(--el-text-color-secondary);
  }

  &.active {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-color: var(--el-color-primary-light-5);
  }
}

.we-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.we-tile {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: var(--el-fill-color-light);
  border: 1px solid transparent;
  border-radius: 10px;
  transition:
    border-color 0.15s,
    transform 0.15s;

  &:hover:not(:disabled) {
    border-color: var(--el-color-primary-light-5);
    transform: translateY(-1px);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }

  &--active {
    border-color: var(--el-color-primary);
  }

  &__preview {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background: var(--el-fill-color-darker);

    .el-image {
      display: block;
      width: 100%;
      height: 100%;
    }
  }

  &__placeholder {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    font-size: 24px;
    color: var(--el-text-color-placeholder);
  }

  &__type,
  &__using {
    position: absolute;
    top: 6px;
    padding: 1px 6px;
    font-size: 10px;
    line-height: 1.5;
    color: #fff;
    background: rgb(0 0 0 / 55%);
    border-radius: 999px;
  }

  &__type {
    left: 6px;
  }

  &__using {
    right: 6px;
    background: var(--el-color-primary);
  }

  &__title,
  &__meta {
    padding: 0 8px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__title {
    padding-top: 2px;
    font-size: 12px;
    font-weight: 600;
  }

  &__meta {
    padding-bottom: 7px;
    font-size: 10px;
    color: var(--el-text-color-secondary);
  }
}

.we-empty {
  padding: 26px 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  text-align: center;
  background: var(--el-fill-color-lighter);
  border-radius: 10px;
}

.we-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 10px;

  h4 {
    margin: 0;
    font-size: 13px;
  }
}

.we-steam-account {
  display: flex;
  gap: 10px;
  align-items: center;

  &__info {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    font-size: 12px;

    strong,
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    span {
      color: var(--el-text-color-secondary);
    }
  }
}

.we-key-state {
  display: flex;
  gap: 5px;
  align-items: center;
  font-size: 12px;
  color: var(--el-color-warning);

  &--ok {
    color: var(--el-color-success);
  }
}

.we-key-form {
  display: flex;
  gap: 6px;
}

.we-actions {
  display: flex;
  gap: 4px;
  align-items: center;

  &--wrap {
    flex-wrap: wrap;
  }
}

.we-rotation {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 10px;

  &--on {
    border-color: var(--el-color-primary-light-7);
  }

  &__head {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
  }

  &__title {
    display: flex;
    flex-direction: column;
    min-width: 0;

    strong {
      font-size: 13px;
    }

    span {
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 11px;
      color: var(--el-text-color-secondary);
      white-space: nowrap;
    }
  }

  &__controls {
    display: flex;
    flex-wrap: nowrap;
    gap: 6px;
    align-items: center;
  }

  &__interval {
    flex: 0 0 86px;
    width: 86px;
  }

  &__unit {
    flex: 0 0 78px;
    width: 78px;
  }

  &__tags {
    flex: 1 1 110px;
    min-width: 0;
  }

  &__match {
    flex: 0 0 82px;
    width: 82px;
  }

  &__warning {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
    color: var(--el-color-warning);
  }
}

.we-search {
  width: 100%;
}

.we-security {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);

  svg {
    flex: 0 0 auto;
    margin-top: 2px;
  }

  strong {
    margin-right: 4px;
    color: var(--el-text-color-regular);
  }
}
</style>
