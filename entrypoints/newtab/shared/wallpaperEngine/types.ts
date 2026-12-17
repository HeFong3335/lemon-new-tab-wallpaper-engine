export type WeItemType = 'scene' | 'video'
export type WeItemOrigin = 'default' | 'my' | 'workshop' | 'custom'
export type WeRootPermission = 'granted' | 'prompt' | 'denied'
export type WeRootError = 'missing' | 'failed' | null

export interface WeItem {
  id: string
  rootId: string
  /** Directory path relative to the imported root, empty when the root is the wallpaper itself. */
  relativePath: string
  title: string
  type: WeItemType
  tags: string[]
  workshopId: string | null
  origin: WeItemOrigin
  /** Relative to the wallpaper directory. */
  previewFile: string | null
  /** Relative to the wallpaper directory. */
  videoFile: string | null
}

export interface WeRootInfo {
  id: string
  name: string
  addedAt: number
  permission: WeRootPermission
  itemCount: number
  unsupportedCount: number
  scanning: boolean
  error: WeRootError
}

export interface WeLibraryCounts {
  total: number
  scene: number
  video: number
  workshop: number
  unsupported: number
}

export type WeRotationUnit = 'seconds' | 'minutes'

export interface WeRotationConfig {
  enabled: boolean
  interval: number
  unit: WeRotationUnit
  /** Optional tag filter; an empty list rotates through every local wallpaper. */
  tags: string[]
  tagMatch: WorkshopTagMatch
  lastRotatedAt: number
}

export interface SteamProfile {
  steamId: string
  personaName: string | null
  avatarUrl: string | null
  profileUrl: string | null
  loggedInAt: number
}

/** Canonical Wallpaper Engine genre tags used by the Workshop. */
export const WORKSHOP_TAGS = [
  'Abstract',
  'Animal',
  'Anime',
  'Cartoon',
  'CGI',
  'Cyberpunk',
  'Fantasy',
  'Game',
  'Landscape',
  'Medieval',
  'Memes',
  'MMD',
  'Music',
  'Nature',
  'Pixel art',
  'Relaxing',
  'Retro',
  'Sci-Fi',
  'Sports',
  'Technology',
  'Television',
  'Vehicle',
  'Unspecified',
] as const
export type WorkshopTag = (typeof WORKSHOP_TAGS)[number]
export type WorkshopTagMatch = 'any' | 'all'

export interface WorkshopItem {
  id: string
  title: string
  creator: string | null
  previewUrl: string | null
  subscriptions: number
  favorited: number
  views: number
  fileSize: number
  timeCreated: number
  timeUpdated: number
  tags: string[]
  banned: boolean
  description?: string
  fileType?: string | null
}

export interface WorkshopSearchOptions {
  query: string
  sort: WorkshopSort
  tags: string[]
  tagMatch: WorkshopTagMatch
  page: number
  perPage: number
}

export interface WorkshopSearchResponse {
  items: WorkshopItem[]
  total: number
  page: number
  perPage: number
  hasMore: boolean
}

export const WORKSHOP_SORTS = ['relevance', 'trend', 'newest', 'votes', 'subscriptions'] as const
export type WorkshopSort = (typeof WORKSHOP_SORTS)[number]
