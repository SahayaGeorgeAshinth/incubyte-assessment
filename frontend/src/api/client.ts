export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:4000/api'

export interface FieldError { path: string; message: string }

export class ApiError extends Error {
  readonly status: number
  readonly details: FieldError[]
  /** The server's request ID, so a user can quote it when reporting an unexpected error. */
  readonly requestId?: string
  constructor(status: number, message: string, details: FieldError[] = [], requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
    this.requestId = requestId
  }
}

type TokenGetter = () => string | null
let getToken: TokenGetter = () => null
let onUnauthorized: () => void = () => {}

/** Wires the client to the auth layer without a circular import. */
export function configureClient(opts: { getToken: TokenGetter; onUnauthorized: () => void }) {
  getToken = opts.getToken
  onUnauthorized = opts.onUnauthorized
}

const FALLBACK_MESSAGES: Record<number, string> = {
  400: 'Some of the details are not valid.',
  401: 'Your session has expired. Please log in again.',
  403: "You don't have permission to do that.",
  404: 'That item no longer exists.',
  409: 'That conflicts with the current state. Please refresh and try again.',
  429: 'Too many requests. Please wait a moment and try again.',
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  headers?: Record<string, string>
}

async function send(path: string, { method = 'GET', body, signal, headers: extra }: RequestOptions, accept: string) {
  const token = getToken()
  const headers: Record<string, string> = { Accept: accept, ...extra }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
    return { res, token }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.")
  }
}

function parseJson(text: string): unknown {
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { res, token } = await send(path, options, 'application/json')
  if (res.status === 204) return undefined as T
  const data = parseJson(await res.text())
  if (!res.ok) throw toApiError(res, data, token)
  return data as T
}

/** Fetches a file (calendar, CSV) with the session token, for a save-as download. */
export async function download(path: string, signal?: AbortSignal): Promise<Blob> {
  const { res, token } = await send(path, { signal }, '*/*')
  if (!res.ok) throw toApiError(res, parseJson(await res.text()), token)
  return res.blob()
}

/** Hands a downloaded file to the browser as a named download. */
export function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function toApiError(res: Response, data: unknown, token: string | null): ApiError {
  const { status } = res
  const payload = (data ?? {}) as { error?: unknown; message?: unknown; details?: unknown; requestId?: unknown }
  const message =
    (typeof payload.error === 'string' && payload.error) ||
    (typeof payload.message === 'string' && payload.message) ||
    FALLBACK_MESSAGES[status] ||
    'Something went wrong. Please try again.'
  const details = Array.isArray(payload.details) ? (payload.details as FieldError[]) : []
  // Only an authenticated call that is rejected means the session is dead; a failed login is not.
  if (status === 401 && token) onUnauthorized()
  const requestId = (typeof payload.requestId === 'string' && payload.requestId) || res.headers.get('X-Request-Id') || undefined
  return new ApiError(status, message, details, requestId)
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    // Server faults get a reference the user can quote; errors they can fix themselves stay clean.
    return err.status >= 500 && err.requestId ? `${err.message} (reference ${err.requestId})` : err.message
  }
  if (err instanceof Error && err.message) return err.message
  return 'Something went wrong. Please try again.'
}

/** Maps server validation details to a { field: message } object for forms. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError)) return {}
  const out: Record<string, string> = {}
  for (const d of err.details) {
    const key = d.path.split('.').pop() || d.path
    if (key && !out[key]) out[key] = d.message
  }
  return out
}
