import { describe, expect, it, vi } from 'vitest'
import { ApiError, configureClient, errorMessage, fieldErrors, request } from './client'

const json = (status: number, body: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status })

describe('api client', () => {
  it('sends the bearer token and JSON body', async () => {
    configureClient({ getToken: () => 'tok', onUnauthorized: () => {} })
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(200, { ok: true }))
    await expect(request('/x', { method: 'POST', body: { a: 1 } })).resolves.toEqual({ ok: true })
    const [, init] = spy.mock.calls[0]
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer tok')
    expect(init!.body).toBe('{"a":1}')
  })
  it('omits Authorization when logged out', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(200, []))
    await request('/x')
    expect((spy.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBeUndefined()
  })
  it('turns error payloads into ApiError with details', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(400, { error: 'Validation failed', details: [{ path: 'body.email', message: 'Invalid email' }] }))
    const err = (await request("/x").catch((e: unknown) => e)) as ApiError
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(400)
    expect(err.message).toBe('Validation failed')
    expect(fieldErrors(err)).toEqual({ email: 'Invalid email' })
  })
  it('falls back to a friendly message for non-JSON errors', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }))
    await expect(request('/x')).rejects.toThrow('Something went wrong. Please try again.')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(429, {}))
    await expect(request('/x')).rejects.toThrow(/Too many requests/)
  })
  it('reports network failures clearly', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const err = (await request("/x").catch((e: unknown) => e)) as ApiError
    expect(err.status).toBe(0)
    expect(errorMessage(err)).toMatch(/Can't reach the server/)
  })
  it('rethrows aborts untouched', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('aborted', 'AbortError'))
    await expect(request('/x')).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('handles 204 No Content', async () => {
    configureClient({ getToken: () => 't', onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }))
    await expect(request('/x', { method: 'DELETE' })).resolves.toBeUndefined()
  })
  it('ends the session on 401 only when a token was sent', async () => {
    const onUnauthorized = vi.fn()
    configureClient({ getToken: () => null, onUnauthorized })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(401, { error: 'Invalid email or password' }))
    await expect(request('/auth/login', { method: 'POST', body: {} })).rejects.toThrow('Invalid email or password')
    expect(onUnauthorized).not.toHaveBeenCalled()
    configureClient({ getToken: () => 'stale', onUnauthorized })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(401, { error: 'Token expired' }))
    await expect(request('/events')).rejects.toThrow()
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })
  it('errorMessage handles unknown values', () => {
    expect(errorMessage('x')).toMatch(/Something went wrong/)
    expect(fieldErrors(new Error('x'))).toEqual({})
  })
  it('keeps the request ID of a server error so the user can quote it', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(500, { error: 'Internal server error', requestId: 'trace-42' }))
    const err = (await request('/x').catch((e: unknown) => e)) as ApiError
    expect(err.requestId).toBe('trace-42')
    expect(errorMessage(err)).toBe('Internal server error (reference trace-42)')
  })
  it('falls back to the X-Request-Id header when a server error has no JSON body', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<html>Bad gateway</html>', { status: 502, headers: { 'X-Request-Id': 'edge-7' } }),
    )
    const err = (await request('/x').catch((e: unknown) => e)) as ApiError
    expect(err.requestId).toBe('edge-7')
    expect(errorMessage(err)).toBe('Something went wrong. Please try again. (reference edge-7)')
  })
  it('shows no reference for errors the user can fix themselves', async () => {
    configureClient({ getToken: () => null, onUnauthorized: () => {} })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'Event is sold out' }), { status: 409, headers: { 'X-Request-Id': 'trace-9' } }),
    )
    const err = (await request('/x').catch((e: unknown) => e)) as ApiError
    expect(errorMessage(err)).toBe('Event is sold out')
  })
})
