export const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.m4v', '.mov'])
export const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])

export function extensionOf(filePath: string): string {
  const name = filePath.split('/').pop() ?? ''
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot).toLowerCase() : ''
}

/**
 * Normalizes a relative path that stays inside its wallpaper directory.
 * Returns null for absolute paths, traversals, empty segments and control chars.
 */
export function normalizeRelativePath(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const normalized = input.trim().replace(/\\/g, '/').replace(/^\.\//, '')
  if (!normalized || normalized.startsWith('/') || normalized.endsWith('/')) return null
  const parts = normalized.split('/')
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.includes(':')) return null
    for (const char of part) {
      const code = char.charCodeAt(0)
      if (code <= 0x1f || code === 0x7f) return null
    }
  }
  return parts.join('/')
}

export function isSafeWorkshopId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,20}$/.test(value)
}

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.m4a': 'audio/mp4',
  '.m4v': 'video/x-m4v',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.tex': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
}

export function mimeTypeFor(filePath: string): string {
  return MIME_TYPES[extensionOf(filePath)] ?? 'application/octet-stream'
}
