import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { admin, mockApi, renderApp, signIn } from '../test/utils'

const base = {
  'GET /auth/me': { body: { user: admin } },
  'GET /admin/stats': {
    body: {
      totals: { events: 0, upcomingEvents: 0, ticketsSold: 0, seatsAvailable: 0, revenue: 0, confirmedBookings: 0, cancelledBookings: 0, occupancyRate: 0 },
      events: [],
    },
  },
}

describe('admin email check', () => {
  it("sends a test email to the admin's own address and says where it went", async () => {
    signIn(admin)
    let sentBody: unknown
    mockApi({
      ...base,
      'POST /admin/email-check': ({ body }) => {
        sentBody = body
        return { body: { sent: true, to: admin.email } }
      },
    })
    renderApp('/admin/stats')

    await userEvent.click(await screen.findByRole('button', { name: 'Send test email' }))

    expect(await screen.findByRole('status')).toHaveTextContent(`Test email sent to ${admin.email}. Check that inbox and its spam folder.`)
    expect(sentBody).toEqual({})
  })

  it('sends to another address when one is typed', async () => {
    signIn(admin)
    let sentBody: unknown
    mockApi({
      ...base,
      'POST /admin/email-check': ({ body }) => {
        sentBody = body
        return { body: { sent: true, to: 'inbox@example.com' } }
      },
    })
    renderApp('/admin/stats')

    await userEvent.type(await screen.findByLabelText('Send to (optional)'), 'inbox@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send test email' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Test email sent to inbox@example.com.')
    expect(sentBody).toEqual({ to: 'inbox@example.com' })
  })

  it("shows the email service's own reason when it refuses", async () => {
    signIn(admin)
    mockApi({
      ...base,
      'POST /admin/email-check': {
        status: 502,
        body: { error: 'Brevo refused the email (HTTP 401): {"code":"unauthorized","message":"Key not found"}' },
      },
    })
    renderApp('/admin/stats')

    await userEvent.click(await screen.findByRole('button', { name: 'Send test email' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Brevo refused the email (HTTP 401): {"code":"unauthorized","message":"Key not found"}')
  })
})
