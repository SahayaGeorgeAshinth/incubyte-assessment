import { useEffect, useState } from 'react'
import { adminApi } from '../api'
import { errorMessage, saveFile } from '../api/client'
import { formatDateTime } from '../lib/format'
import type { AttendeeList, EventItem } from '../types'
import { Modal } from './Modal'
import { Badge, Spinner } from './ui'

interface Props {
  event: EventItem | null
  onClose: () => void
}

/** Who has a confirmed booking for one event, with a CSV export for door lists. */
export function AttendeesModal({ event, onClose }: Props) {
  if (!event) return null
  // Keyed by event so each event starts with fresh state.
  return <AttendeesDialog key={event.id} event={event} onClose={onClose} />
}

function AttendeesDialog({ event, onClose }: { event: EventItem; onClose: () => void }) {
  const [data, setData] = useState<AttendeeList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const ctrl = new AbortController()
    adminApi
      .attendees(event.id, ctrl.signal)
      .then(setData)
      .catch((err) => { if (!ctrl.signal.aborted) setError(errorMessage(err)) })
    return () => ctrl.abort()
  }, [event.id])

  const exportCsv = async () => {
    if (exporting) return
    setExporting(true)
    setError(null)
    try {
      saveFile(await adminApi.attendeesCsv(event.id), `attendees-${event.code}.csv`)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const count = data?.attendees.length ?? 0

  return (
    <Modal open title={`Attendees: ${event.name}`} onClose={onClose} size="lg">
      {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
      {!data ? (
        !error && <div className="flex justify-center py-8"><Spinner /></div>
      ) : count === 0 ? (
        <p className="py-6 text-center text-sm text-slate-600">No confirmed bookings yet.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-600">
            {`${data.totalTickets} ticket${data.totalTickets === 1 ? '' : 's'} across ${count} booking${count === 1 ? '' : 's'}`}
            {typeof data.checkedInTickets === 'number' && ` · ${data.checkedInTickets} checked in`}
          </p>
          <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-3 py-2">Name</th><th className="px-3 py-2">Email</th><th className="px-3 py-2 text-right">Tickets</th><th className="px-3 py-2">Booked</th><th className="px-3 py-2">Door</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.attendees.map((a) => (
                  <tr key={a.bookingId}>
                    <td className="px-3 py-2 font-medium text-slate-900">{a.name}</td>
                    <td className="px-3 py-2 text-slate-600">{a.email}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{a.tickets}</td>
                    <td className="px-3 py-2 text-slate-600">{formatDateTime(a.bookedAt)}</td>
                    <td className="px-3 py-2">{a.checkedInAt ? <span title={formatDateTime(a.checkedInAt)}><Badge tone="green" dot>Checked in</Badge></span> : <span className="text-slate-500">Not yet</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onClose}>Close</button>
        <button type="button" className="btn-primary" onClick={exportCsv} disabled={!data || count === 0 || exporting}>
          {exporting ? 'Preparing…' : 'Download CSV'}
        </button>
      </div>
    </Modal>
  )
}
