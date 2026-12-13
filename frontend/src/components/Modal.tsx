import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconX } from './icons'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Prevent closing while a request is in flight. */
  busy?: boolean
  size?: 'sm' | 'md' | 'lg'
}

export function Modal({ open, title, onClose, children, busy = false, size = 'md' }: ModalProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  const busyRef = useRef(busy)
  useEffect(() => {
    closeRef.current = onClose
    busyRef.current = busy
  })

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Hide the page behind the dialog from keyboard and screen readers.
    const app = document.getElementById('root')
    app?.setAttribute('inert', '')
    // An element marked data-autofocus wins over the first field or button in the dialog.
    const first =
      panel.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel.current?.querySelector<HTMLElement>('input, select, textarea, button')
    first?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) closeRef.current()
      if (e.key !== 'Tab' || !panel.current) return
      const items = panel.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (items.length === 0) return
      const firstEl = items[0]
      const lastEl = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      app?.removeAttribute('inert')
      previous?.focus?.()
    }
  }, [open])

  if (!open) return null
  const widths = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl' }
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`max-h-[92vh] w-full ${widths[size]} overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-900/5 sm:rounded-xl`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-lg leading-snug font-semibold text-slate-900">{title}</h2>
          <button type="button" aria-label="Close" className="btn-ghost -mt-2 -mr-2 w-10 px-0" onClick={onClose} disabled={busy}><IconX size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

interface ConfirmProps {
  open: boolean
  title: string
  body: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
  busy?: boolean
  danger?: boolean
}

export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onClose, busy, danger = true }: ConfirmProps) {
  return (
    <Modal open={open} title={title} onClose={onClose} busy={busy} size="sm">
      <div className="text-sm text-slate-600">{body}</div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy} data-autofocus>Keep it</button>
        <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
