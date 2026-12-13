import { EmailCheck } from '../components/EmailCheck'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { adminApi } from '../api'
import { errorMessage } from '../api/client'
import { Badge, EmptyState, ErrorState, Spinner } from '../components/ui'
import { formatDateTime, formatMoney, formatPercent } from '../lib/format'
import type { AdminStats, EventStats } from '../types'

function Kpi({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="card p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  )
}

function OccupancyMeter({ event }: { event: EventStats }) {
  const pct = Math.round(event.occupancyRate * 100)
  const tone = pct >= 90 ? 'bg-rose-500' : pct >= 60 ? 'bg-amber-500' : 'bg-indigo-500'
  return (
    <div className="flex items-center gap-2">
      <div
        role="meter"
        aria-label={`Occupancy for ${event.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2 w-24 overflow-hidden rounded-full bg-slate-100"
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-12 text-right text-xs tabular-nums text-slate-600">{formatPercent(event.occupancyRate)}</span>
    </div>
  )
}

function statusBadge(event: EventStats) {
  if (event.cancelled) return <Badge tone="rose">Cancelled</Badge>
  if (new Date(event.dateTime).getTime() <= Date.now()) return <Badge tone="slate">Past</Badge>
  if (event.seatsAvailable === 0) return <Badge tone="rose">Sold out</Badge>
  return null
}

export function StatsPage() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    setError(null)
    adminApi
      .stats(ctrl.signal)
      .then(setStats)
      .catch((err) => { if (!ctrl.signal.aborted) setError(errorMessage(err)) })
    return () => ctrl.abort()
  }, [reload])

  const refresh = useCallback(() => setReload((r) => r + 1), [])

  return (
    <section aria-labelledby="stats-heading">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="stats-heading" className="text-2xl font-bold tracking-tight">Sales dashboard</h1>
          <p className="text-sm text-slate-500">Seats sold, revenue and occupancy across all events. Revenue uses the price at booking time.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={refresh}>Refresh</button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : !stats ? (
        <Spinner label="Loading sales" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi label="Revenue" value={formatMoney(stats.totals.revenue)} />
            <Kpi label="Tickets sold" value={stats.totals.ticketsSold.toLocaleString()} sub={`${stats.totals.seatsAvailable.toLocaleString()} seats still available`} />
            <Kpi label="Occupancy" value={formatPercent(stats.totals.occupancyRate)} />
            <Kpi label="Upcoming events" value={`${stats.totals.upcomingEvents.toLocaleString()} of ${stats.totals.events.toLocaleString()}`} />
            <Kpi label="Bookings" value={stats.totals.confirmedBookings.toLocaleString()}
              sub={`${stats.totals.cancelledBookings.toLocaleString()} cancelled${stats.totals.waitlisted ? ` · ${stats.totals.waitlisted.toLocaleString()} on waitlists` : ''}`} />
          </div>

          {stats.events.length === 0 ? (
            <div className="mt-8">
              <EmptyState title="No sales yet" body="Create an event on the Admin page and bookings will show up here." />
            </div>
          ) : (
            <div className="card mt-8 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <caption className="sr-only">Sales per event</caption>
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">Event</th>
                    <th scope="col" className="px-4 py-3">Date</th>
                    <th scope="col" className="px-4 py-3 text-right">Sold / capacity</th>
                    <th scope="col" className="px-4 py-3">Occupancy</th>
                    <th scope="col" className="px-4 py-3 text-right">Bookings</th>
                    <th scope="col" className="px-4 py-3 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.events.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{e.name}</span>
                          {statusBadge(e)}
                          {!!e.waitlisted && !e.cancelled && <Badge tone="indigo">{e.waitlisted.toLocaleString()} waiting</Badge>}
                        </div>
                        <span className="font-mono text-xs text-slate-500">{e.code}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDateTime(e.dateTime)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{`${e.seatsSold.toLocaleString()} / ${e.capacity.toLocaleString()}`}</td>
                      <td className="px-4 py-3"><OccupancyMeter event={e} /></td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                        {e.confirmedBookings.toLocaleString()}
                        {e.cancelledBookings > 0 && <span className="text-xs text-slate-400"> (+{e.cancelledBookings.toLocaleString()} cancelled)</span>}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">{formatMoney(e.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <EmailCheck />
    </section>
  )
}
