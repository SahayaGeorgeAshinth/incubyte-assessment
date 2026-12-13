import QRCode from 'qrcode'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { loadSession } from '../auth/token'
import { admin, makeToken, mockApi, renderApp, signIn, user } from '../test/utils'

describe('login', () => {
  it('redirects guests to login from protected pages', async () => {
    renderApp('/bookings')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('shows a sample e-ticket and what TicketHive offers beside the form', () => {
    const { container } = renderApp('/login')
    const panel = container.querySelector('aside')
    expect(panel).not.toBeNull()
    expect(panel).toHaveAttribute('aria-hidden', 'true')
    expect(panel?.querySelector('[data-showcase="ticket"]')).not.toBeNull()
    expect(panel?.querySelector('[data-showcase="ticket"] svg')).not.toBeNull()
    expect(panel).toHaveTextContent('Your seat at every great event.')
    expect(panel).toHaveTextContent('Admit 2')
    expect(panel).toHaveTextContent('Checked in at the door')
  })

  it('makes the sample ticket QR a real code for the home page, so scanning it never errors', () => {
    const create = vi.spyOn(QRCode, 'create')
    renderApp('/login')
    expect(create).toHaveBeenCalledWith(`${window.location.origin}/`, expect.anything())
    expect(document.querySelectorAll('[data-showcase="qr"] rect').length).toBeGreaterThan(100)
    create.mockRestore()
  })

  it('validates before calling the API', async () => {
    const api = mockApi({})
    renderApp('/login')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Email is required.')).toBeInTheDocument()
    expect(screen.getByText('Password is required.')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })

  it('logs in, normalises the email, stores the session and returns to the original page', async () => {
    let sent: unknown
    mockApi({
      'POST /auth/login': ({ body }) => { sent = body; return { body: { token: makeToken(), user } } },
      'GET /auth/me': { body: { user } },
      'GET /bookings/me': { body: [] },
    })
    renderApp('/bookings')
    await userEvent.type(await screen.findByLabelText('Email'), '  Asha@Example.com ')
    await userEvent.type(screen.getByLabelText('Password'), 'password1')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument()
    expect(sent).toEqual({ email: 'asha@example.com', password: 'password1' })
    expect(loadSession()?.user.email).toBe('asha@example.com')
  })

  it('shows the server error and clears the password on bad credentials', async () => {
    mockApi({ 'POST /auth/login': { status: 401, body: { error: 'Invalid email or password' } } })
    renderApp('/login')
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co')
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
    expect(screen.getByLabelText('Password')).toHaveValue('')
  })

  it('toggles password visibility', async () => {
    renderApp('/login')
    const pw = screen.getByLabelText('Password')
    expect(pw).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(pw).toHaveAttribute('type', 'text')
  })

  it('sends logged-in users away from the login page', async () => {
    signIn()
    mockApi({ 'GET /auth/me': { body: { user } }, 'GET /events': { body: [] } })
    renderApp('/login')
    expect(await screen.findByRole('heading', { name: 'Find your next event' })).toBeInTheDocument()
  })

  it('logs out when the server rejects the stored token', async () => {
    signIn(user, makeToken())
    mockApi({ 'GET /auth/me': { status: 401, body: { error: 'Invalid token' } }, 'GET /events': { status: 401, body: { error: 'Invalid token' } } })
    renderApp('/')
    expect(await screen.findByText('Your session has ended. Please log in again.')).toBeInTheDocument()
    expect(loadSession()).toBeNull()
  })

  it('ignores an already expired stored token', async () => {
    signIn(user, makeToken(-5000))
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('logs out from the header', async () => {
    signIn()
    mockApi({ 'GET /auth/me': { body: { user } }, 'GET /events': { body: [] } })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(loadSession()).toBeNull()
  })

  it('refreshes the role from /auth/me', async () => {
    signIn(user)
    mockApi({ 'GET /auth/me': { body: { user: { ...user, role: 'ADMIN' } } }, 'GET /events': { body: [] } })
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Admin' })).toBeInTheDocument()
    void admin
  })
})

describe('register', () => {
  it('checks the confirmation and shows password strength', async () => {
    const api = mockApi({})
    renderApp('/register')
    await userEvent.type(screen.getByLabelText('Full name'), 'Asha')
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password1')
    expect(screen.getByText(/Strength:/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Confirm password'), 'password2')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })

  it('maps server field errors such as a duplicate email', async () => {
    mockApi({ 'POST /auth/register': { status: 409, body: { error: 'Email already registered' } } })
    renderApp('/register')
    await userEvent.type(screen.getByLabelText('Full name'), 'Asha')
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password1')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'password1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email already registered')
  })

  it('registers and lands on the dashboard', async () => {
    mockApi({
      'POST /auth/register': { status: 201, body: { token: makeToken(), user } },
      'GET /events': { body: [] },
      'GET /auth/me': { body: { user } },
    })
    renderApp('/register')
    await userEvent.type(screen.getByLabelText('Full name'), 'Asha')
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password1')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'password1')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(screen.getByText('No upcoming events yet')).toBeInTheDocument())
  })
})
