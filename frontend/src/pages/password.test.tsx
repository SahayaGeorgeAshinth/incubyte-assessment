import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { loadSession } from '../auth/token'
import { makeToken, mockApi, renderApp, signIn, user } from '../test/utils'

describe('forgot password', () => {
  it('is linked from the login page', async () => {
    mockApi({})
    renderApp('/login')
    await userEvent.click(screen.getByRole('link', { name: 'Forgot password?' }))
    expect(await screen.findByRole('heading', { name: 'Reset your password' })).toBeInTheDocument()
  })

  it('validates the email before calling the API', async () => {
    const api = mockApi({})
    renderApp('/forgot-password')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(screen.getByText('Email is required.')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })

  it('sends the normalised email and shows the same confirmation whatever the outcome', async () => {
    let sent: unknown
    mockApi({
      'POST /auth/forgot-password': ({ body }) => {
        sent = body
        return { status: 202, body: { message: 'If an account exists for that email, we have sent a password reset link to it.', emailDelivery: true } }
      },
    })
    renderApp('/forgot-password')
    await userEvent.type(screen.getByLabelText('Email'), ' Asha@Example.com ')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('If an account exists for that email')
    expect(screen.getByRole('status')).toHaveTextContent('The link works once and expires in 30 minutes.')
    expect(sent).toEqual({ email: 'asha@example.com' })
  })

  it('does not promise a link when the site cannot send email', async () => {
    const plain = "Email isn't switched on for this site yet, so no reset link will arrive. Please contact the event team to get back in."
    mockApi({ 'POST /auth/forgot-password': { status: 202, body: { message: plain, emailDelivery: false } } })
    renderApp('/forgot-password')
    expect(screen.queryByText(/We'll send a link/)).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    const note = await screen.findByRole('status')
    expect(note).toHaveTextContent(plain)
    expect(note).not.toHaveTextContent('expires in 30 minutes')
  })
})

describe('reset password', () => {
  it('explains when the link has no token', async () => {
    mockApi({})
    renderApp('/reset-password')
    expect(await screen.findByText(/This reset link is incomplete/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password')
  })

  it('checks the new password and the confirmation before sending', async () => {
    const api = mockApi({})
    renderApp('/reset-password?token=abc')
    await userEvent.type(screen.getByLabelText('New password'), 'newpass12')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'different12')
    await userEvent.click(screen.getByRole('button', { name: 'Set new password' }))
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })

  it('sets the password with the token from the link and offers sign in', async () => {
    let sent: unknown
    mockApi({
      'POST /auth/reset-password': ({ body }) => {
        sent = body
        return { body: { message: 'Your password has been reset. You can now log in.' } }
      },
    })
    renderApp('/reset-password?token=abc_DEF-123')
    await userEvent.type(screen.getByLabelText('New password'), 'newpass12')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass12')
    await userEvent.click(screen.getByRole('button', { name: 'Set new password' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Your password has been reset')
    expect(sent).toEqual({ token: 'abc_DEF-123', password: 'newpass12' })
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })

  it('shows the server error for an expired link', async () => {
    mockApi({ 'POST /auth/reset-password': { status: 400, body: { error: 'This reset link is invalid or has expired' } } })
    renderApp('/reset-password?token=old')
    await userEvent.type(screen.getByLabelText('New password'), 'newpass12')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass12')
    await userEvent.click(screen.getByRole('button', { name: 'Set new password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This reset link is invalid or has expired')
  })
})

describe('change password', () => {
  const me = { 'GET /auth/me': { body: { user } } }

  it('is reachable from the Account link', async () => {
    signIn()
    mockApi({ ...me, 'GET /events': { body: [] } })
    renderApp('/')
    await userEvent.click(await screen.findByRole('link', { name: 'Account' }))
    expect(await screen.findByRole('heading', { name: 'Account' })).toBeInTheDocument()
  })

  it('changes the password and keeps the user signed in with the fresh token', async () => {
    signIn()
    const fresh = makeToken()
    let sent: unknown
    mockApi({
      ...me,
      'POST /auth/change-password': ({ body }) => {
        sent = body
        return { body: { token: fresh, user } }
      },
    })
    renderApp('/account')
    await userEvent.type(await screen.findByLabelText('Current password'), 'oldpass12')
    await userEvent.type(screen.getByLabelText('New password'), 'newpass34')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass34')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText('Password changed. Other devices have been signed out.')).toBeInTheDocument()
    expect(sent).toEqual({ currentPassword: 'oldpass12', newPassword: 'newpass34' })
    expect(loadSession()?.token).toBe(fresh)
    expect(screen.getByLabelText('Current password')).toHaveValue('')
  })

  it('refuses a new password equal to the current one without calling the API', async () => {
    signIn()
    const api = mockApi(me)
    renderApp('/account')
    await userEvent.type(await screen.findByLabelText('Current password'), 'samepass12')
    await userEvent.type(screen.getByLabelText('New password'), 'samepass12')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'samepass12')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(screen.getByText('Choose a password different from the current one.')).toBeInTheDocument()
    await waitFor(() => expect(api.mock.calls.some(([u]) => String(u).includes('change-password'))).toBe(false))
  })

  it('shows a wrong current password next to the form and stays signed in', async () => {
    signIn()
    mockApi({ ...me, 'POST /auth/change-password': { status: 400, body: { error: 'Current password is incorrect' } } })
    renderApp('/account')
    await userEvent.type(await screen.findByLabelText('Current password'), 'wrongpass1')
    await userEvent.type(screen.getByLabelText('New password'), 'newpass34')
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass34')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect')
    expect(loadSession()).not.toBeNull()
  })
})
