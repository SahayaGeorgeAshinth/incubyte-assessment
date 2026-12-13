import { useEffect, useState, type FormEvent } from 'react'
import { adminApi } from '../api'
import { errorMessage } from '../api/client'
import { hasStarted } from '../lib/events'
import { formatDateTime } from '../lib/format'
import type { EventItem, PromoCode, PromoCodeInput } from '../types'
import { Modal } from './Modal'
import { Badge, type Tone } from './ui'

function status(p: PromoCode, now = Date.now()): { text: string; tone: Tone } {
  if (!p.active) return { text: 'Off', tone: 'slate' }
  if (p.expiresAt && new Date(p.expiresAt).getTime() <= now) return { text: 'Expired', tone: 'slate' }
  if (p.maxUses !== null && p.usedCount >= p.maxUses) return { text: 'Used up', tone: 'amber' }
  return { text: 'Active', tone: 'green' }
}

const EMPTY = { code: '', percentOff: '', eventId: '', maxUses: '', expires: '' }

/** Admins create promo codes, see how often each was used and switch them off. */
export function PromoCodesModal({ open, events, onClose }: { open: boolean; events: EventItem[]; onClose: () => void }) {
  const [codes, setCodes] = useState<PromoCode[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [switching, setSwitching] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    adminApi
      .promoCodes(ctrl.signal)
      .then((list) => setCodes(Array.isArray(list) ? list : []))
      .catch((err) => { if (!ctrl.signal.aborted) setLoadError(errorMessage(err)) })
    return () => ctrl.abort()
  }, [open])

  const bookable = events.filter((e) => !e.cancelledAt && !hasStarted(e))
  const set = (key: keyof typeof EMPTY, value: string) => { setForm((f) => ({ ...f, [key]: value })); setFormError(null) }

  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const code = form.code.trim().toUpperCase()
    const percentOff = Number(form.percentOff)
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return setFormError('Code must be 3-32 letters, digits, "-" or "_".')
    if (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > 100) return setFormError('Discount must be a whole number from 1 to 100.')
    const input: PromoCodeInput = { code, percentOff }
    if (form.eventId) input.eventId = form.eventId
    if (form.maxUses.trim()) {
      const uses = Number(form.maxUses)
      if (!Number.isInteger(uses) || uses < 1) return setFormError('Use limit must be a whole number of at least 1.')
      input.maxUses = uses
    }
    if (form.expires) {
      // The code works until the end of the chosen day, in the admin's time zone.
      const end = new Date(`${form.expires}T23:59:59.999`)
      if (Number.isNaN(end.getTime()) || end.getTime() <= Date.now()) return setFormError('Expiry must be today or later.')
      input.expiresAt = end.toISOString()
    }
    setSaving(true)
    try {
      const created = await adminApi.createPromoCode(input)
      setCodes((list) => [created, ...(list ?? [])])
      setForm(EMPTY)
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const switchOff = async (p: PromoCode) => {
    if (switching) return
    setSwitching(p.id)
    try {
      const updated = await adminApi.deactivatePromoCode(p.id)
      setCodes((list) => list?.map((x) => (x.id === p.id ? updated : x)) ?? null)
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setSwitching(null)
    }
  }

  return (
    <Modal open={open} title="Promo codes" onClose={onClose} size="lg" busy={saving}>
      <form onSubmit={create} className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-6" noValidate>
        <div className="sm:col-span-2">
          <label htmlFor="pc-code" className="label">Code</label>
          <input id="pc-code" className="input uppercase" value={form.code} maxLength={32} autoComplete="off" onChange={(e) => set('code', e.target.value)} />
        </div>
        <div>
          <label htmlFor="pc-pct" className="label">% off</label>
          <input id="pc-pct" className="input" inputMode="numeric" value={form.percentOff} onChange={(e) => set('percentOff', e.target.value.replace(/[^\d]/g, '').slice(0, 3))} />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="pc-event" className="label">Event</label>
          <select id="pc-event" className="input" value={form.eventId} onChange={(e) => set('eventId', e.target.value)}>
            <option value="">All events</option>
            {bookable.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pc-uses" className="label">Use limit (optional)</label>
          <input id="pc-uses" className="input" inputMode="numeric" placeholder="Unlimited" value={form.maxUses} onChange={(e) => set('maxUses', e.target.value.replace(/[^\d]/g, '').slice(0, 7))} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pc-exp" className="label">Last day (optional)</label>
          <input id="pc-exp" type="date" className="input" value={form.expires} onChange={(e) => set('expires', e.target.value)} />
        </div>
        <div className="flex items-end sm:col-span-2">
          <button type="submit" className="btn-primary w-full" disabled={saving}>{saving ? 'Creating…' : 'Create code'}</button>
        </div>
        {formError && <p role="alert" className="text-sm text-rose-700 sm:col-span-6">{formError}</p>}
      </form>

      <div className="mt-5">
        {loadError && <p role="alert" className="mb-3 text-sm text-rose-700">{loadError}</p>}
        {codes === null ? (
          !loadError && <p className="text-sm text-slate-500">Loading…</p>
        ) : codes.length === 0 ? (
          <p className="text-sm text-slate-500">No promo codes yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-3">Code</th>
                  <th scope="col" className="py-2 pr-3">Discount</th>
                  <th scope="col" className="py-2 pr-3">Event</th>
                  <th scope="col" className="py-2 pr-3 text-right">Used</th>
                  <th scope="col" className="py-2 pr-3">Status</th>
                  <th scope="col" className="py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {codes.map((p) => {
                  const s = status(p)
                  return (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-mono font-medium text-slate-900">{p.code}</td>
                      <td className="py-2 pr-3">{p.percentOff}% off</td>
                      <td className="py-2 pr-3 text-slate-600">
                        <span>{p.eventName ?? 'All events'}</span>
                        {p.expiresAt && <span className="block text-xs text-slate-500">Until {formatDateTime(p.expiresAt)}</span>}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">{p.maxUses === null ? p.usedCount.toLocaleString() : `${p.usedCount.toLocaleString()} / ${p.maxUses.toLocaleString()}`}</td>
                      <td className="py-2 pr-3"><Badge tone={s.tone} dot>{s.text}</Badge></td>
                      <td className="py-2 text-right">
                        {p.active && (
                          <button type="button" className="btn-ghost px-3" disabled={switching === p.id}
                            onClick={() => switchOff(p)} aria-label={`Switch off ${p.code}`}>Switch off</button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  )
}
