import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { IconMenu, IconTicket, IconX } from './icons'

/** Read once at load: the footer year does not need to change while the page is open. */
const YEAR = new Date().getFullYear()

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:text-slate-900'}`

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900">
      <span className="grid size-8 place-items-center rounded-lg bg-indigo-600 text-white"><IconTicket size={18} /></span>
      TicketHive
    </span>
  )
}

export function Layout() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const initials = (user?.name ?? '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  const links = (
    <>
      <NavLink to="/" end className={linkClass} onClick={() => setOpen(false)}>Events</NavLink>
      <NavLink to="/bookings" className={linkClass} onClick={() => setOpen(false)}>My bookings</NavLink>
      {isAdmin && <NavLink to="/admin" end className={linkClass} onClick={() => setOpen(false)}>Admin</NavLink>}
      {isAdmin && <NavLink to="/admin/stats" className={linkClass} onClick={() => setOpen(false)}>Sales</NavLink>}
      <NavLink to="/account" className={linkClass} onClick={() => setOpen(false)}>Account</NavLink>
    </>
  )

  const onLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link to="/" aria-label="TicketHive home"><Logo /></Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">{links}</nav>
          <div className="ml-auto hidden items-center gap-3 md:flex">
            {user && (
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700" aria-hidden>{initials}</span>
                <div className="text-sm leading-tight">
                  <p className="font-medium text-slate-900">{user.name}</p>
                  <p className="text-xs text-slate-500">{isAdmin ? 'Administrator' : user.email}</p>
                </div>
              </div>
            )}
            <span className="h-6 w-px bg-slate-200" aria-hidden />
            <button type="button" className="btn-ghost" onClick={onLogout}>Log out</button>
          </div>
          <button type="button" className="btn-ghost ml-auto px-2.5 md:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
            {open ? <IconX size={20} /> : <IconMenu size={20} />}
          </button>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Mobile" className="flex flex-col gap-1 border-t border-slate-200 bg-white px-4 py-3 md:hidden">
            {links}
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-sm text-slate-600">{user?.name}</span>
              <button type="button" className="btn-secondary" onClick={onLogout}>Log out</button>
            </div>
          </nav>
        )}
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">© {YEAR} TicketHive</footer>
    </div>
  )
}
