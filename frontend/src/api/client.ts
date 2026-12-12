export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:4000/api'

export interface FieldError { path: string; message: string }

export class ApiError extends Error {
  readonly status: number
  readonly details: FieldError[]
  constructor(status: number, message: string, details: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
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
}

export async function request<T>(path: string, { method = 'GET', body, signal }: RequestOptions = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.")
  }

  if (res.status === 204) return undefined as T

  const text = await res.text()
  let data: unknown = undefined
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = undefined
    }
  }

  if (!res.ok) {
    const payload = (data ?? {}) as { error?: unknown; message?: unknown; details?: unknown }
    const message =
      (typeof payload.error === 'string' && payload.error) ||
      (typeof payload.message === 'string' && payload.message) ||
      FALLBACK_MESSAGES[res.status] ||
      'Something went wrong. Please try again.'
    const details = Array.isArray(payload.details) ? (payload.details as FieldError[]) : []
    // Only an authenticated call that is rejected means the session is dead; a failed login is not.
    if (res.status === 401 && token) onUnauthorized()
    throw new ApiError(res.status, message, details)
  }
  return data as T
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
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
