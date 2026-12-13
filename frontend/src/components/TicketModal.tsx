import { useEffect, useState } from 'react'
import { bookingRef } from '../lib/calendar'
import { formatDateTime } from '../lib/format'
import { ticketCode, ticketQrDataUrl } from '../lib/ticket'
import type { Booking } from '../types'
import { Modal } from './Modal'
import { Badge, Spinner } from './ui'

/** A booking's e-ticket: the QR code the door scans, with what a guest needs to find their seat. */
export function TicketModal({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  if (!booking) return null
  return <TicketDialog key={booking.id} booking={booking} onClose={onClose} />
}

function TicketDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [qr, setQr] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const ref = bookingRef(booking.id)
  const { event, tickets } = booking

  useEffect(() => {
    let live = true
    ticketQrDataUrl(ticketCode(booking))
      .then((url) => { if (live) setQr(url) })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [booking])

  return (
    <Modal open title={`Ticket: ${event.name}`} onClose={onClose}>
      <div className="flex flex-col items-center text-center">
        <div className="flex size-56 items-center justify-center rounded-xl bg-white p-2 ring-1 ring-slate-200">
          {qr ? (
            <img src={qr} alt={`QR code for booking ${ref}`} className="size-full" />
          ) : failed ? (
            <p className="px-4 text-sm text-slate-600">The QR code could not be drawn. Show the reference below at the door.</p>
          ) : (
            <Spinner label="Drawing your ticket" />
          )}
        </div>
        <p className="mt-4 text-xs uppercase tracking-wide text-slate-500">Reference</p>
        <p className="font-mono text-2xl font-semibold tracking-widest text-slate-900">{ref}</p>
        {booking.checkedInAt ? (
          <div className="mt-3"><Badge tone="green" dot>{`Checked in ${formatDateTime(booking.checkedInAt)}`}</Badge></div>
        ) : (
          <p className="mt-3 text-sm text-slate-600">
            {tickets === 1 ? 'Show this at the door.' : `Show this at the door. One scan admits all ${tickets} guests.`}
          </p>
        )}
        <dl className="mt-5 grid w-full grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-left text-sm">
          <div><dt className="text-xs text-slate-500">When</dt><dd className="font-medium text-slate-900">{formatDateTime(event.dateTime)}</dd></div>
          <div><dt className="text-xs text-slate-500">Seats</dt><dd className="font-medium text-slate-900">{`${tickets} ticket${tickets === 1 ? '' : 's'}`}</dd></div>
          <div className="col-span-2"><dt className="text-xs text-slate-500">Venue</dt><dd className="font-medium text-slate-900">{event.venue}</dd></div>
        </dl>
      </div>
      <div className="mt-5 flex justify-end">
        <button type="button" className="btn-secondary" onClick={onClose}>Close</button>
      </div>
    </Modal>
  )
}
