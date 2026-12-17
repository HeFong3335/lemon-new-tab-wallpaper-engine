import { browser } from 'wxt/browser'

import { WeError } from './errors'
import type {
  SteamProfile,
  WorkshopItem,
  WorkshopSearchOptions,
  WorkshopSearchResponse,
  WorkshopSort,
} from './types'
import { WORKSHOP_SORTS, WORKSHOP_TAGS } from './types'
import { isSafeWorkshopId } from './utils'

const STEAM_PROFILE_KEY = 'lemon-wallpaper-steam'
const STEAM_API_KEY_KEY = 'lemon-wallpaper-steam-api-key'
const STEAM_AUTH_STATE_KEY = 'lemon-wallpaper-steam-auth'
const STEAM_API_BASE = 'https://api.steampowered.com'
const STEAM_COMMUNITY_ORIGIN = 'https://steamcommunity.com'
const STEAM_OPENID_ENDPOINT = `${STEAM_COMMUNITY_ORIGIN}/openid/login`
const STEAM_APP_ID = '431960'
const API_KEY_PATTERN = /^[A-Fa-f0-9]{32}$/
const AUTH_STATE_TTL = 10 * 60_000
const SORT_QUERY_TYPES: Record<Exclude<WorkshopSort, 'relevance'>, number> = {
  trend: 3,
  newest: 1,
  votes: 0,
  subscriptions: 9,
}
const WORKSHOP_ADULT_TAGS = ['Questionable', 'Mature'] as const
const ADULT_TAG_PATTERN =
  /^(?:mature|questionable|pg-?13|nsfw|r[\s._-]?18|18\+|adult|adults? only|hentai)$/i
const ADULT_TITLE_PATTERN =
  /(?:^|[^a-z0-9])r[\s._-]?18(?:[^a-z0-9]|$)|18\+|nsfw|hentai|adult\s+only|18禁|色情|成人向/i

const steamProfile = ref<SteamProfile | null>(null)
const steamHasApiKey = ref(false)
const steamLoaded = ref(false)
let apiKey: string | null = null
let initPromise: Promise<void> | null = null
let exitHandlerBound = false

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function sanitizeSteamImageUrl(input: unknown): string | null {
  if (typeof input !== 'string' || !input) return null
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:') return null
    const host = url.hostname.toLowerCase()
    const allowed =
      host === 'steamuserimages-a.akamaihd.net' ||
      host.endsWith('.steamstatic.com') ||
      host.endsWith('.steamusercontent.com') ||
      host.endsWith('.akamaihd.net')
    return allowed ? url.href : null
  } catch {
    return null
  }
}

function defaultProfileUrl(steamId: string): string {
  return `https://steamcommunity.com/profiles/${steamId}/`
}

function parseStoredProfile(raw: unknown): SteamProfile | null {
  if (!isRecord(raw)) return null
  const steamId = String(raw.steamId ?? '')
  if (!/^\d{17}$/.test(steamId)) return null
  const profileUrl =
    typeof raw.profileUrl === 'string' && raw.profileUrl.startsWith('https://steamcommunity.com/')
      ? raw.profileUrl
      : defaultProfileUrl(steamId)
  return {
    steamId,
    personaName: typeof raw.personaName === 'string' ? raw.personaName.slice(0, 100) : null,
    avatarUrl: sanitizeSteamImageUrl(raw.avatarUrl),
    profileUrl,
    loggedInAt: typeof raw.loggedInAt === 'number' ? raw.loggedInAt : Date.now(),
  }
}

function parseApiKey(raw: unknown): string | null {
  return typeof raw === 'string' && API_KEY_PATTERN.test(raw) ? raw : null
}

type SteamApiParams = Record<string, string | number | boolean | undefined | null>

async function steamApiRequest<T>(
  pathname: string,
  options: { method?: 'GET' | 'POST'; params?: SteamApiParams; timeoutMs?: number } = {},
): Promise<T> {
  const method = options.method ?? 'GET'
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(options.params ?? {})) {
    if (value === undefined || value === null) continue
    search.append(key, String(value))
  }
  const url = new URL(pathname, STEAM_API_BASE)
  let response: Response
  try {
    if (method === 'POST') {
      response = await fetch(url.href, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: search.toString(),
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
      })
    } else {
      url.search = search.toString()
      response = await fetch(url.href, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
      })
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new WeError('STEAM_TIMEOUT')
    }
    throw new WeError('STEAM_NETWORK_ERROR')
  }
  if (response.status === 401 || response.status === 403) throw new WeError('INVALID_API_KEY')
  if (response.status === 429) throw new WeError('STEAM_RATE_LIMITED')
  if (!response.ok) throw new WeError('STEAM_API_ERROR', `HTTP ${response.status}`)
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new WeError('STEAM_BAD_RESPONSE')
  }
  if (!isRecord(payload) || !isRecord(payload.response)) throw new WeError('STEAM_BAD_RESPONSE')
  const body = payload.response
  if (isRecord(body.error)) {
    throw new WeError('STEAM_API_ERROR', String(body.error.err_msg ?? 'Steam Web API error'))
  }
  return body as T
}

async function validateApiKey(key: string): Promise<void> {
  const response = await steamApiRequest<{ publishedfiledetails?: unknown }>(
    '/IPublishedFileService/QueryFiles/v1/',
    {
      params: {
        key,
        query_type: 9,
        page: 0,
        numperpage: 1,
        appid: STEAM_APP_ID,
        creator_appid: 0,
        return_tags: 0,
        return_previews: 0,
      },
    },
  )
  if (response.publishedfiledetails !== undefined && !Array.isArray(response.publishedfiledetails)) {
    throw new WeError('STEAM_BAD_RESPONSE')
  }
}

function normalizeTags(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw
        .map((tag) => (typeof tag === 'string' ? tag : isRecord(tag) ? String(tag.tag ?? '') : ''))
        .filter(Boolean)
        .slice(0, 12)
    : []
}

/** Items with adult ratings or unmistakable adult markers never leave the extension. */
export function isAdultWorkshopItem(tags: string[], title = ''): boolean {
  if (tags.some((tag) => ADULT_TAG_PATTERN.test(tag.trim()))) return true
  return ADULT_TITLE_PATTERN.test(title)
}

function normalizeSteamItem(raw: unknown, withDescription = false): WorkshopItem | null {
  if (!isRecord(raw)) return null
  const id = String(raw.publishedfileid ?? raw.id ?? '').trim()
  if (!/^\d{1,20}$/.test(id)) return null
  const title = String(raw.title ?? '').trim().slice(0, 200) || `Workshop ${id}`
  const tags = normalizeTags(raw.tags)
  const item: WorkshopItem = {
    id,
    title,
    creator: raw.creator ? String(raw.creator) : null,
    previewUrl: sanitizeSteamImageUrl(raw.preview_url ?? raw.previewUrl),
    subscriptions: Number(raw.subscriptions) || 0,
    favorited: Number(raw.favorited) || 0,
    views: Number(raw.views) || 0,
    fileSize: Number(raw.file_size) || 0,
    timeCreated: Number(raw.time_created) || 0,
    timeUpdated: Number(raw.time_updated) || 0,
    tags,
    banned: Boolean(raw.banned),
  }
  if (withDescription) {
    item.description = typeof raw.description === 'string' ? raw.description.slice(0, 8000) : ''
    item.fileType = typeof raw.file_type === 'string' ? raw.file_type : null
  }
  return item
}

async function refreshProfileFromApi(): Promise<void> {
  const profile = steamProfile.value
  const key = apiKey
  if (!profile || !key) return
  try {
    const response = await steamApiRequest<{ players?: unknown }>(
      '/ISteamUser/GetPlayerSummaries/v2/',
      { params: { key, steamids: profile.steamId, format: 'json' } },
    )
    const player =
      Array.isArray(response.players) && isRecord(response.players[0])
        ? response.players[0]
        : null
    if (!player) return
    const updated: SteamProfile = {
      ...profile,
      personaName:
        typeof player.personaname === 'string' ? player.personaname.slice(0, 100) : null,
      avatarUrl: sanitizeSteamImageUrl(player.avatarfull ?? player.avatarmedium),
      profileUrl:
        typeof player.profileurl === 'string' &&
        player.profileurl.startsWith('https://steamcommunity.com/')
          ? player.profileurl
          : profile.profileUrl,
    }
    steamProfile.value = updated
    await browser.storage.local.set({ [STEAM_PROFILE_KEY]: updated })
  } catch {
    // Profile enrichment is best effort; login and the API key are still valid.
  }
}

function randomAuthState(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function parseAuthState(raw: unknown): { state: string; createdAt: number } | null {
  if (!isRecord(raw)) return null
  if (typeof raw.state !== 'string' || !raw.state) return null
  if (typeof raw.createdAt !== 'number') return null
  return { state: raw.state, createdAt: raw.createdAt }
}

async function verifyOpenIdResult(resultUrl: string, returnTo: string): Promise<string> {
  let url: URL
  try {
    url = new URL(resultUrl)
  } catch {
    throw new WeError('STEAM_AUTH_FAILED')
  }
  if (url.searchParams.get('openid.mode') !== 'id_res') throw new WeError('STEAM_AUTH_FAILED')
  const claimedId = url.searchParams.get('openid.claimed_id') ?? ''
  const match = claimedId.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)
  if (!match) throw new WeError('STEAM_AUTH_FAILED')
  if (url.searchParams.get('openid.return_to') !== returnTo) throw new WeError('STEAM_AUTH_FAILED')
  if (url.searchParams.get('openid.op_endpoint') !== STEAM_OPENID_ENDPOINT) {
    throw new WeError('STEAM_AUTH_FAILED')
  }
  const verify = new URLSearchParams()
  for (const [key, value] of url.searchParams) {
    if (key.startsWith('openid.')) verify.append(key, value)
  }
  verify.set('openid.mode', 'check_authentication')
  let response: Response
  try {
    response = await fetch(STEAM_OPENID_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: verify.toString(),
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new WeError('STEAM_TIMEOUT')
    }
    throw new WeError('STEAM_NETWORK_ERROR')
  }
  if (!response.ok) throw new WeError('STEAM_AUTH_FAILED')
  const text = await response.text()
  if (!/^\s*is_valid\s*:\s*true\s*$/m.test(text)) throw new WeError('STEAM_AUTH_FAILED')
  return match[1]!
}

async function loadSteam() {
  const stored = await browser.storage.local.get([STEAM_PROFILE_KEY, STEAM_API_KEY_KEY])
  steamProfile.value = parseStoredProfile(stored[STEAM_PROFILE_KEY])
  apiKey = parseApiKey(stored[STEAM_API_KEY_KEY])
  steamHasApiKey.value = Boolean(apiKey)
  steamLoaded.value = true
  if (!exitHandlerBound) {
    exitHandlerBound = true
    browser.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return
      if (STEAM_PROFILE_KEY in changes) {
        steamProfile.value = parseStoredProfile(changes[STEAM_PROFILE_KEY]?.newValue)
      }
      if (STEAM_API_KEY_KEY in changes) {
        apiKey = parseApiKey(changes[STEAM_API_KEY_KEY]?.newValue)
        steamHasApiKey.value = Boolean(apiKey)
      }
    })
  }
}

export function initSteam(): Promise<void> {
  if (!initPromise) initPromise = loadSteam()
  return initPromise
}

export async function loginSteam(): Promise<SteamProfile> {
  const identity = browser.identity
  if (
    !identity ||
    typeof identity.launchWebAuthFlow !== 'function' ||
    typeof identity.getRedirectURL !== 'function'
  ) {
    throw new WeError('STEAM_AUTH_FAILED', 'identity API unavailable')
  }
  await initSteam()
  const redirectUrl = identity.getRedirectURL('steam')
  const state = randomAuthState()
  const returnTo = `${redirectUrl}?state=${encodeURIComponent(state)}`
  const authUrl = new URL(STEAM_OPENID_ENDPOINT)
  const params: Record<string, string> = {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.return_to': returnTo,
    'openid.realm': redirectUrl,
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
  }
  for (const [key, value] of Object.entries(params)) authUrl.searchParams.set(key, value)
  await browser.storage.local.set({
    [STEAM_AUTH_STATE_KEY]: { state, createdAt: Date.now() },
  })
  let resultUrl: string
  try {
    const redirectedUrl = await identity.launchWebAuthFlow({ url: authUrl.href, interactive: true })
    if (!redirectedUrl) {
      await browser.storage.local.remove(STEAM_AUTH_STATE_KEY)
      throw new WeError('STEAM_AUTH_CANCELLED')
    }
    resultUrl = redirectedUrl
  } catch (error) {
    await browser.storage.local.remove(STEAM_AUTH_STATE_KEY)
    if (error instanceof WeError) throw error
    const message = error instanceof Error ? error.message : ''
    throw new WeError(
      /approve|cancel|did not/i.test(message) ? 'STEAM_AUTH_CANCELLED' : 'STEAM_AUTH_FAILED',
      message,
    )
  }
  const stored = await browser.storage.local.get(STEAM_AUTH_STATE_KEY)
  await browser.storage.local.remove(STEAM_AUTH_STATE_KEY)
  const pending = parseAuthState(stored[STEAM_AUTH_STATE_KEY])
  if (!pending || pending.state !== state || Date.now() - pending.createdAt > AUTH_STATE_TTL) {
    throw new WeError('STEAM_AUTH_FAILED')
  }
  let result: URL
  try {
    result = new URL(resultUrl)
  } catch {
    throw new WeError('STEAM_AUTH_FAILED')
  }
  const expected = new URL(redirectUrl)
  if (
    result.protocol !== 'https:' ||
    result.origin !== expected.origin ||
    result.pathname !== expected.pathname ||
    result.searchParams.get('state') !== state
  ) {
    throw new WeError('STEAM_AUTH_FAILED')
  }
  const steamId = await verifyOpenIdResult(resultUrl, returnTo)
  const profile: SteamProfile = {
    steamId,
    personaName: null,
    avatarUrl: null,
    profileUrl: defaultProfileUrl(steamId),
    loggedInAt: Date.now(),
  }
  steamProfile.value = profile
  await browser.storage.local.set({ [STEAM_PROFILE_KEY]: profile })
  await refreshProfileFromApi()
  return steamProfile.value ?? profile
}

export async function logoutSteam(): Promise<void> {
  await browser.storage.local.remove([STEAM_PROFILE_KEY, STEAM_AUTH_STATE_KEY])
  steamProfile.value = null
}

export async function setSteamApiKey(rawKey: string): Promise<void> {
  const key = rawKey.trim()
  if (!API_KEY_PATTERN.test(key)) throw new WeError('INVALID_API_KEY')
  await validateApiKey(key)
  await browser.storage.local.set({ [STEAM_API_KEY_KEY]: key })
  apiKey = key
  steamHasApiKey.value = true
  await refreshProfileFromApi()
}

export async function clearSteamApiKey(): Promise<void> {
  await browser.storage.local.remove(STEAM_API_KEY_KEY)
  apiKey = null
  steamHasApiKey.value = false
  const profile = steamProfile.value
  if (profile) {
    const updated: SteamProfile = {
      ...profile,
      personaName: null,
      avatarUrl: null,
      profileUrl: defaultProfileUrl(profile.steamId),
    }
    steamProfile.value = updated
    await browser.storage.local.set({ [STEAM_PROFILE_KEY]: updated })
  }
}

function requireApiKey(): string {
  if (!apiKey) throw new WeError('STEAM_API_KEY_REQUIRED')
  return apiKey
}

export async function searchWorkshop(
  options: WorkshopSearchOptions,
): Promise<WorkshopSearchResponse> {
  const key = requireApiKey()
  const query = options.query.trim().slice(0, 120)
  const sort: WorkshopSort = WORKSHOP_SORTS.includes(options.sort) ? options.sort : 'relevance'
  const page = Math.min(Math.max(Math.trunc(Number(options.page) || 0), 0), 200)
  const perPage = Math.min(Math.max(Math.trunc(Number(options.perPage) || 24), 8), 48)
  const requestedTags = new Set(
    (Array.isArray(options.tags) ? options.tags : []).map((tag) => tag.trim().toLowerCase()),
  )
  const selectedTags = WORKSHOP_TAGS.filter((tag) => requestedTags.has(tag.toLowerCase()))
  const tagMatch = options.tagMatch === 'all' ? 'all' : 'any'
  const requiredTags =
    selectedTags.length === 0
      ? ['Everyone']
      : tagMatch === 'all'
        ? ['Everyone', ...selectedTags]
        : [...selectedTags]
  const matchAllTags = selectedTags.length === 0 || tagMatch === 'all'
  const queryType = sort === 'relevance' ? (query ? 12 : 9) : SORT_QUERY_TYPES[sort]
  const params: SteamApiParams = {
    key,
    query_type: queryType,
    page,
    numperpage: perPage,
    appid: STEAM_APP_ID,
    creator_appid: 0,
    search_text: query || undefined,
    return_previews: 1,
    return_tags: 1,
    return_short_description: 0,
    return_children: 0,
    return_for_sale_data: 0,
  }
  requiredTags.forEach((tag, index) => {
    params[`requiredtags[${index}]`] = tag
  })
  params.match_all_tags = matchAllTags ? 1 : 0
  WORKSHOP_ADULT_TAGS.forEach((tag, index) => {
    params[`excludedtags[${index}]`] = tag
  })
  const response = await steamApiRequest<{ total?: unknown; publishedfiledetails?: unknown }>(
    '/IPublishedFileService/QueryFiles/v1/',
    { params },
  )
  const rawItems = Array.isArray(response.publishedfiledetails)
    ? response.publishedfiledetails
    : isRecord(response.publishedfiledetails) &&
        Array.isArray(response.publishedfiledetails.publishedfiledetails)
      ? response.publishedfiledetails.publishedfiledetails
      : []
  const items = rawItems
    .map((raw) => normalizeSteamItem(raw))
    .filter((item): item is WorkshopItem => item !== null)
    .filter((item) => !isAdultWorkshopItem(item.tags, item.title))
  const total = Number(response.total) || items.length
  return {
    items,
    total,
    page,
    perPage,
    hasMore: (page + 1) * perPage < total || items.length === perPage,
  }
}

export async function getWorkshopDetails(id: string): Promise<WorkshopItem> {
  if (!isSafeWorkshopId(id)) throw new WeError('INVALID_WORKSHOP_ID')
  const response = await steamApiRequest<{ publishedfiledetails?: unknown }>(
    '/ISteamRemoteStorage/GetPublishedFileDetails/v1/',
    {
      method: 'POST',
      params: { itemcount: 1, 'publishedfileids[0]': id },
    },
  )
  const raw = Array.isArray(response.publishedfiledetails)
    ? response.publishedfiledetails[0]
    : null
  const item = normalizeSteamItem(raw, true)
  if (!item) throw new WeError('STEAM_BAD_RESPONSE')
  if (isAdultWorkshopItem(item.tags, item.title)) throw new WeError('NOT_FOUND')
  return item
}

export function hasSteamApiKey(): boolean {
  return steamHasApiKey.value
}

export function useWallpaperEngineSteam() {
  return {
    profile: steamProfile,
    hasApiKey: steamHasApiKey,
    loaded: steamLoaded,
    init: initSteam,
    login: loginSteam,
    logout: logoutSteam,
    saveApiKey: setSteamApiKey,
    clearApiKey: clearSteamApiKey,
    search: searchWorkshop,
    details: getWorkshopDetails,
  }
}
