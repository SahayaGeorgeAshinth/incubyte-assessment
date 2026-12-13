import { IconCheck } from './icons'

/*
 * Decorative panel beside the sign-in and sign-up forms. It shows what the
 * product gives you (a sample e-ticket with its door QR) instead of an empty
 * coloured block. Everything is drawn with CSS and inline SVG, so it needs no
 * image requests, stays sharp at any size and works offline.
 */

const QR_SIZE = 21

function isFinder(x: number, y: number): boolean {
  const inBox = (bx: number, by: number) => x >= bx && x < bx + 7 && y >= by && y < by + 7
  return inBox(0, 0) || inBox(QR_SIZE - 7, 0) || inBox(0, QR_SIZE - 7)
}

function finderCell(x: number, y: number): boolean {
  const lx = x >= QR_SIZE - 7 ? x - (QR_SIZE - 7) : x
  const ly = y >= QR_SIZE - 7 ? y - (QR_SIZE - 7) : y
  const ring = lx === 0 || lx === 6 || ly === 0 || ly === 6
  const core = lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4
  return ring || core
}

/** A fixed, made-up pattern: it looks like a QR code but encodes nothing. */
const QR_CELLS: ReadonlyArray<readonly [number, number]> = (() => {
  const cells: Array<[number, number]> = []
  for (let y = 0; y < QR_SIZE; y++) {
    for (let x = 0; x < QR_SIZE; x++) {
      if (isFinder(x, y)) {
        if (finderCell(x, y)) cells.push([x, y])
      } else if (((x * 7 + y * 13 + x * y) % 5) < 2) {
        cells.push([x, y])
      }
    }
  }
  return cells
})()

function SampleQr() {
  return (
    <svg viewBox={`-1 -1 ${QR_SIZE + 2} ${QR_SIZE + 2}`} className="size-20 shrink-0 rounded-md bg-white" shapeRendering="crispEdges">
      {QR_CELLS.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} className="fill-slate-900" />)}
    </svg>
  )
}

function SampleTicket() {
  return (
    <div data-showcase="ticket" className="relative w-80 -rotate-3 rounded-2xl bg-white text-slate-900 shadow-2xl shadow-indigo-950/40">
      <div className="p-5">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-indigo-700 uppercase">Concert</span>
          <span className="text-xs font-semibold text-slate-500">Admit 2</span>
        </div>
        <p className="mt-4 text-lg leading-snug font-semibold">Monsoon Jazz Night</p>
        <p className="mt-1 text-sm text-slate-500">Riverside Arena, Hall B</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div><dt className="text-slate-400">Date</dt><dd className="mt-0.5 font-semibold">Sat, 20 Dec</dd></div>
          <div><dt className="text-slate-400">Doors</dt><dd className="mt-0.5 font-semibold">7:30 PM</dd></div>
        </dl>
      </div>
      <div className="relative">
        <span className="absolute top-1/2 -left-3 size-6 -translate-y-1/2 rounded-full bg-indigo-700" />
        <span className="absolute top-1/2 -right-3 size-6 -translate-y-1/2 rounded-full bg-violet-800" />
        <div className="mx-4 border-t-2 border-dashed border-slate-200" />
      </div>
      <div className="flex items-center gap-4 p-5">
        <SampleQr />
        <div className="min-w-0 text-xs">
          <p className="text-slate-400">Booking ref</p>
          <p className="mt-0.5 font-mono font-semibold tracking-wider">TH-8F2K4Q</p>
          <p className="mt-2 text-slate-500">Show this at the door. Staff scan it with their phone.</p>
        </div>
      </div>
    </div>
  )
}

const PERKS = ['Concerts, conferences, sports and theatre in one place', 'Instant confirmation, no paper tickets', 'Free cancellation until the event starts']

export function AuthShowcase() {
  return (
    <aside className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 lg:block" aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:22px_22px]" />
      <div className="absolute -top-24 -right-24 size-96 rounded-full bg-violet-400/30 blur-3xl" />
      <div className="absolute -bottom-32 -left-20 size-96 rounded-full bg-sky-400/20 blur-3xl" />

      <div className="relative flex h-full flex-col p-12 text-white">
        <div className="grid flex-1 place-items-center py-10">
          <div className="relative">
            <div className="absolute inset-0 translate-x-8 -translate-y-6 rotate-6 rounded-2xl bg-white/15 ring-1 ring-white/20" />
            <SampleTicket />
            <div className="absolute -top-5 -right-10 flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 shadow-lg">
              <span className="grid size-5 place-items-center rounded-full bg-emerald-100"><IconCheck size={12} /></span>
              Checked in at the door
            </div>
            <div className="absolute -bottom-6 -left-10 rounded-xl bg-slate-900/80 px-3 py-2 text-xs shadow-lg ring-1 ring-white/10 backdrop-blur">
              <p className="text-slate-300">Seats left</p>
              <p className="mt-0.5 font-semibold">48 of 300</p>
            </div>
          </div>
        </div>

        <p className="max-w-md text-3xl leading-tight font-semibold tracking-tight">Your seat at every great event.</p>
        <ul className="mt-6 space-y-3 text-sm text-indigo-100">
          {PERKS.map((t) => (
            <li key={t} className="flex items-center gap-3"><span className="grid size-5 place-items-center rounded-full bg-white/15"><IconCheck size={12} /></span>{t}</li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
