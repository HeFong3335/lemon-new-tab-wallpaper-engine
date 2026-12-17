<script setup lang="ts">
import { useTranslation } from 'i18next-vue'
import BackRound from '~icons/ic/round-keyboard-arrow-left'
import OpenInNewRound from '~icons/ic/round-open-in-new'
import SearchRound from '~icons/ic/round-search'
import WallpaperRound from '~icons/ic/round-wallpaper'

import {
  getWorkshopDetails,
  searchWorkshop,
} from '@newtab/shared/wallpaperEngine/steam'
import { weErrorKey } from '@newtab/shared/wallpaperEngine/errors'
import { workshopTagLabelKey } from '@newtab/shared/wallpaperEngine/tagLabels'
import type {
  WeItem,
  WorkshopItem,
  WorkshopSearchOptions,
  WorkshopSort,
  WorkshopTagMatch,
} from '@newtab/shared/wallpaperEngine/types'
import { WORKSHOP_SORTS, WORKSHOP_TAGS } from '@newtab/shared/wallpaperEngine/types'

const PER_PAGE = 12

const props = defineProps<{
  modelValue: boolean
  installed: WeItem[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'use-installed': [item: WeItem]
  refresh: []
}>()

const { t } = useTranslation('wallpaperEngine')

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const queryInput = ref('')
const activeQuery = ref('')
const sort = ref<WorkshopSort>('relevance')
const selectedTags = ref<string[]>([])
const tagMatch = ref<WorkshopTagMatch>('any')
const page = ref(0)
const total = ref(0)
const hasMore = ref(false)
const results = ref<WorkshopItem[]>([])
const loading = ref(false)
const errorKey = ref('')
let searchVersion = 0

const detail = ref<WorkshopItem | null>(null)
const detailLoading = ref(false)
const detailErrorKey = ref('')
let detailVersion = 0

function errorText(error: unknown, fallbackKey: string): string {
  const key = weErrorKey(error)
  return key === 'errors.unknown' ? fallbackKey : key
}

function localItem(item: WorkshopItem): WeItem | undefined {
  return props.installed.find((entry) => entry.workshopId === item.id)
}

function formatNumber(value: number): string {
  return Number(value || 0).toLocaleString()
}

function tagLabel(tag: string): string {
  const key = workshopTagLabelKey(tag)
  return key ? t(key) : tag
}

function openInSteamClient(id: string) {
  if (!/^\d{1,20}$/.test(id)) return
  const link = document.createElement('a')
  link.href = `steam://url/CommunityFilePage/${id}`
  link.rel = 'noopener noreferrer'
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
}

async function load() {
  const version = ++searchVersion
  loading.value = true
  errorKey.value = ''
  try {
    const options: WorkshopSearchOptions = {
      query: activeQuery.value,
      sort: sort.value,
      tags: [...selectedTags.value],
      tagMatch: selectedTags.value.length > 1 ? tagMatch.value : 'any',
      page: page.value,
      perPage: PER_PAGE,
    }
    const response = await searchWorkshop(options)
    if (version !== searchVersion) return
    results.value = response.items
    total.value = response.total
    hasMore.value = response.hasMore
    if (!response.items.length && page.value > 0 && response.total > 0) {
      page.value = Math.max(0, page.value - 1)
      void load()
    }
  } catch (error) {
    if (version !== searchVersion) return
    errorKey.value = errorText(error, 'errors.searchFailed')
  } finally {
    if (version === searchVersion) loading.value = false
  }
}

function search() {
  activeQuery.value = queryInput.value.trim()
  page.value = 0
  detail.value = null
  void load()
}

function onSortChange() {
  page.value = 0
  detail.value = null
  void load()
}

function onTagsChange() {
  if (selectedTags.value.length <= 1) tagMatch.value = 'any'
  page.value = 0
  detail.value = null
  void load()
}

function onTagMatchChange() {
  page.value = 0
  detail.value = null
  void load()
}

function goPage(delta: number) {
  if (loading.value) return
  const next = page.value + delta
  if (next < 0 || (delta > 0 && !hasMore.value)) return
  page.value = next
  detail.value = null
  void load()
}

async function openDetail(item: WorkshopItem) {
  const version = ++detailVersion
  detailLoading.value = true
  detailErrorKey.value = ''
  detail.value = null
  try {
    const result = await getWorkshopDetails(item.id)
    if (version !== detailVersion) return
    detail.value = result
  } catch (error) {
    if (version !== detailVersion) return
    detailErrorKey.value = errorText(error, 'errors.detailsFailed')
  } finally {
    if (version === detailVersion) detailLoading.value = false
  }
}

function backToResults() {
  detailVersion++
  detail.value = null
  detailLoading.value = false
  detailErrorKey.value = ''
}

function useInstalled(item: WorkshopItem) {
  const local = localItem(item)
  if (!local) {
    emit('refresh')
    return
  }
  emit('use-installed', local)
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      detailVersion++
      return
    }
    selectedTags.value = []
    tagMatch.value = 'any'
    page.value = 0
    backToResults()
    void load()
  },
)
</script>

<template>
  <el-dialog
    v-model="visible"
    class="we-workshop-dialog"
    :title="t('workshop.title')"
    width="min(760px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="!detailLoading"
  >
    <div class="we-workshop">
      <template v-if="detail || detailLoading || detailErrorKey">
        <div class="we-workshop__detail-head">
          <el-button text :icon="BackRound" @click="backToResults">
            {{ t('workshop.back') }}
          </el-button>
        </div>
        <div v-if="detailLoading" class="we-workshop__state">{{ t('workshop.loading') }}</div>
        <el-alert
          v-else-if="detailErrorKey"
          type="error"
          :closable="false"
          show-icon
          :title="t(detailErrorKey)"
        />
        <template v-else-if="detail">
          <div class="we-workshop__hero">
            <el-image v-if="detail.previewUrl" :src="detail.previewUrl" fit="cover">
              <template #error>
                <span class="we-workshop__placeholder"><WallpaperRound aria-hidden="true" /></span>
              </template>
            </el-image>
            <span v-else class="we-workshop__placeholder"><WallpaperRound aria-hidden="true" /></span>
          </div>
          <h3 class="we-workshop__detail-title">{{ detail.title }}</h3>
          <p class="we-workshop__byline">
            {{ t('workshop.creator', { name: detail.creator || '—' }) }}
          </p>
          <div class="we-workshop__stats">
            <span>
              {{ t('workshop.stats.subscriptions') }}: {{ formatNumber(detail.subscriptions) }}
            </span>
            <span>{{ t('workshop.stats.favorites') }}: {{ formatNumber(detail.favorited) }}</span>
            <span>{{ t('workshop.stats.views') }}: {{ formatNumber(detail.views) }}</span>
          </div>
          <div v-if="detail.tags.length" class="we-workshop__tags">
            <span v-for="tag in detail.tags" :key="tag">{{ tagLabel(tag) }}</span>
          </div>
          <p class="we-workshop__description">
            {{ detail.description?.trim() || t('workshop.descriptionEmpty') }}
          </p>
          <div class="we-workshop__actions">
            <el-button type="primary" :icon="OpenInNewRound" @click="openInSteamClient(detail.id)">
              {{ t('workshop.openSteamClient') }}
            </el-button>
            <el-button
              v-if="localItem(detail)"
              type="primary"
              plain
              @click="useInstalled(detail)"
            >
              {{ t('workshop.useInstalled') }}
            </el-button>
          </div>
          <p v-if="!localItem(detail)" class="we-workshop__hint">
            {{ t('workshop.notInstalled') }}
          </p>
        </template>
      </template>

      <template v-else>
        <div class="we-workshop__search">
          <el-input
            v-model="queryInput"
            clearable
            :placeholder="t('workshop.searchPlaceholder')"
            @keydown.enter.prevent="search"
          >
            <template #prefix><SearchRound aria-hidden="true" /></template>
          </el-input>
          <el-button type="primary" :loading="loading" @click="search">
            {{ t('workshop.search') }}
          </el-button>
        </div>
        <div class="we-workshop__toolbar">
          <span class="we-workshop__count">
            {{ t('workshop.resultCount', { count: total }) }}
          </span>
          <div class="we-workshop__filters">
            <el-select
              v-model="selectedTags"
              multiple
              filterable
              clearable
              collapse-tags
              collapse-tags-tooltip
              size="small"
              class="we-workshop__tag-select"
              :placeholder="t('workshop.tagPlaceholder')"
              :aria-label="t('workshop.tagFilter')"
              @change="onTagsChange"
            >
              <el-option
                v-for="tag in WORKSHOP_TAGS"
                :key="tag"
                :label="tagLabel(tag)"
                :value="tag"
              />
            </el-select>
            <el-select
              v-if="selectedTags.length > 1"
              v-model="tagMatch"
              size="small"
              class="we-workshop__match"
              :aria-label="t('workshop.tagMatchLabel')"
              @change="onTagMatchChange"
            >
              <el-option :label="t('workshop.tagMatch.any')" value="any" />
              <el-option :label="t('workshop.tagMatch.all')" value="all" />
            </el-select>
            <el-select
              v-model="sort"
              size="small"
              class="we-workshop__sort"
              :aria-label="t('workshop.search')"
              @change="onSortChange"
            >
              <el-option
                v-for="option in WORKSHOP_SORTS"
                :key="option"
                :label="t(`workshop.sort.${option}`)"
                :value="option"
              />
            </el-select>
          </div>
        </div>

        <el-alert
          v-if="errorKey"
          type="error"
          :closable="false"
          show-icon
          :title="t(errorKey)"
        >
          <template #default>
            <el-button text size="small" @click="load">{{ t('common.retry') }}</el-button>
          </template>
        </el-alert>
        <div v-if="loading && !results.length" class="we-workshop__state">
          {{ t('workshop.loading') }}
        </div>
        <div v-else-if="!loading && !results.length && !errorKey" class="we-workshop__state">
          {{ t('workshop.empty') }}
        </div>
        <div v-else class="we-workshop__grid">
          <article v-for="item in results" :key="item.id" class="we-workshop-card">
            <button
              type="button"
              class="we-workshop-card__main"
              :title="item.title"
              @click="openDetail(item)"
            >
              <span class="we-workshop-card__image">
                <el-image v-if="item.previewUrl" :src="item.previewUrl" fit="cover" lazy>
                  <template #error>
                    <span class="we-workshop__placeholder">
                      <WallpaperRound aria-hidden="true" />
                    </span>
                  </template>
                  <template #placeholder>
                    <span class="we-workshop__placeholder">
                      <WallpaperRound aria-hidden="true" />
                    </span>
                  </template>
                </el-image>
                <span v-else class="we-workshop__placeholder">
                  <WallpaperRound aria-hidden="true" />
                </span>
                <span v-if="item.banned" class="we-workshop-card__badge">
                  {{ t('workshop.banned') }}
                </span>
                <span v-else-if="localItem(item)" class="we-workshop-card__badge">
                  {{ t('workshop.installed') }}
                </span>
              </span>
              <span class="we-workshop-card__title">{{ item.title }}</span>
              <span class="we-workshop-card__meta">
                {{ t('workshop.creator', { name: item.creator || '—' }) }}
              </span>
              <span class="we-workshop-card__meta">
                {{ t('workshop.stats.subscriptions') }}: {{ formatNumber(item.subscriptions) }}
              </span>
            </button>
            <el-button
              v-if="localItem(item)"
              size="small"
              type="primary"
              plain
              class="we-workshop-card__use"
              @click="useInstalled(item)"
            >
              {{ t('workshop.useInstalled') }}
            </el-button>
          </article>
        </div>
        <div v-if="total > PER_PAGE" class="we-workshop__pager">
          <el-button text :disabled="page <= 0 || loading" @click="goPage(-1)">
            {{ t('workshop.previous') }}
          </el-button>
          <span>{{ t('workshop.page', { page: page + 1 }) }}</span>
          <el-button text :disabled="!hasMore || loading" @click="goPage(1)">
            {{ t('workshop.next') }}
          </el-button>
        </div>
      </template>
    </div>

    <template #footer>
      <el-button @click="visible = false">{{ t('common.close') }}</el-button>
    </template>
  </el-dialog>
</template>

<style lang="scss">
.we-workshop-dialog {
  .el-dialog__body {
    padding-top: 4px;
  }
}

.we-workshop {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 280px;

  &__search {
    display: flex;
    gap: 8px;

    .el-input {
      flex: 1;
    }
  }

  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__count {
    white-space: nowrap;
  }

  &__filters {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    justify-content: flex-end;
    min-width: 0;
  }

  &__tag-select {
    width: 176px;
  }

  &__match {
    width: 92px;
  }

  &__sort {
    width: 124px;
  }

  &__hint {
    margin: 0;
    font-size: 11px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
  }

  &__state {
    padding: 36px 12px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-align: center;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 12px;
    max-height: min(58vh, 560px);
    padding-right: 2px;
    overflow-y: auto;
  }

  &__placeholder {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    min-height: 80px;
    font-size: 26px;
    color: var(--el-text-color-placeholder);
    background: var(--el-fill-color-darker);
  }

  &__detail-head {
    display: flex;
    align-items: center;
  }

  &__hero {
    width: 100%;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    background: var(--el-fill-color-darker);
    border-radius: 10px;

    .el-image {
      display: block;
      width: 100%;
      height: 100%;
    }
  }

  &__detail-title {
    margin: 2px 0 0;
    font-size: 16px;
  }

  &__byline {
    margin: 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__stats {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;

    span {
      padding: 2px 7px;
      font-size: 11px;
      color: var(--el-text-color-regular);
      background: var(--el-fill-color-light);
      border-radius: 999px;
    }
  }

  &__description {
    max-height: 220px;
    padding: 10px;
    margin: 0;
    overflow-y: auto;
    font-size: 12px;
    line-height: 1.6;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    background: var(--el-fill-color-lighter);
    border-radius: 8px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__pager {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.we-workshop-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 10px;

  &__main {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
    background: none;
    border: 0;
  }

  &__image {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background: var(--el-fill-color-darker);
    border-radius: 7px;

    .el-image {
      display: block;
      width: 100%;
      height: 100%;
    }
  }

  &__badge {
    position: absolute;
    top: 5px;
    right: 5px;
    padding: 1px 6px;
    font-size: 10px;
    line-height: 1.5;
    color: #fff;
    background: rgb(0 0 0 / 55%);
    border-radius: 999px;
  }

  &__title {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    font-size: 12px;
    font-weight: 600;
    -webkit-box-orient: vertical;
  }

  &__meta {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 10px;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
  }

  &__use {
    align-self: flex-start;
  }
}
</style>
