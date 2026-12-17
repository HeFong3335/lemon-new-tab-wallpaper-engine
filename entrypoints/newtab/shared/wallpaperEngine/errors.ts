export type WeErrorCode =
  | 'PICKER_UNAVAILABLE'
  | 'PICKER_DENIED'
  | 'PERMISSION_DENIED'
  | 'LOCAL_ROOT_MISSING'
  | 'LOCAL_FILE_NOT_FOUND'
  | 'LOCAL_SCAN_FAILED'
  | 'STEAM_API_KEY_REQUIRED'
  | 'INVALID_API_KEY'
  | 'STEAM_AUTH_CANCELLED'
  | 'STEAM_AUTH_FAILED'
  | 'STEAM_RATE_LIMITED'
  | 'STEAM_TIMEOUT'
  | 'STEAM_NETWORK_ERROR'
  | 'STEAM_API_ERROR'
  | 'STEAM_BAD_RESPONSE'
  | 'INVALID_WORKSHOP_ID'
  | 'NOT_FOUND'
  | 'UNKNOWN'

export class WeError extends Error {
  readonly code: WeErrorCode

  constructor(code: WeErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'WeError'
    this.code = code
  }
}

const ERROR_KEYS: Record<WeErrorCode, string> = {
  PICKER_UNAVAILABLE: 'errors.pickerUnavailable',
  PICKER_DENIED: 'errors.permissionDenied',
  PERMISSION_DENIED: 'errors.permissionDenied',
  LOCAL_ROOT_MISSING: 'errors.rootMissing',
  LOCAL_FILE_NOT_FOUND: 'errors.fileMissing',
  LOCAL_SCAN_FAILED: 'errors.scanFailed',
  STEAM_API_KEY_REQUIRED: 'errors.apiKeyRequired',
  INVALID_API_KEY: 'errors.invalidApiKey',
  STEAM_AUTH_CANCELLED: 'errors.authCancelled',
  STEAM_AUTH_FAILED: 'errors.steamAuthFailed',
  STEAM_RATE_LIMITED: 'errors.steamRateLimited',
  STEAM_TIMEOUT: 'errors.steamTimeout',
  STEAM_NETWORK_ERROR: 'errors.steamNetwork',
  STEAM_API_ERROR: 'errors.steamApi',
  STEAM_BAD_RESPONSE: 'errors.steamBadResponse',
  INVALID_WORKSHOP_ID: 'errors.invalidWorkshopId',
  NOT_FOUND: 'errors.notFound',
  UNKNOWN: 'errors.unknown',
}

export function weErrorKey(error: unknown): string {
  if (error instanceof WeError) return ERROR_KEYS[error.code]
  return ERROR_KEYS.UNKNOWN
}

export function isWeErrorCode(error: unknown, code: WeErrorCode): boolean {
  return error instanceof WeError && error.code === code
}
