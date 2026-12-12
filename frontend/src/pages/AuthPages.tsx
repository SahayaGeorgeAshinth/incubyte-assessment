import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { errorMessage, fieldErrors } from '../api/client'
import { errProps, Field } from '../components/ui'
import { passwordStrength, validateLogin, validateRegister } from '../lib/validation'

function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 p-12 text-white lg:flex">
        <div className="flex items-center gap-2 text-lg font-bold"><span aria-hidden>🎟</span> TicketHive</div>
        <div>
          <p className="text-4xl font-bold leading-tight">Your seat at every<br />great event.</p>
          <p className="mt-4 max-w-md text-indigo-100">Browse concerts, conferences, sports and theatre, book in a few taps, and manage every ticket in one place.</p>
        </div>
        <p className="text-sm text-indigo-200">Secure sign-in · Instant confirmation · Free cancellation before the event</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 text-lg font-bold lg:hidden"><span aria-hidden>🎟</span> TicketHive</div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  )
}

function PasswordInput(props: { id: string; value: string; onChange: (v: string) => void; error?: string; autoComplete: string; disabled?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...errProps(props.id, props.error)} type={show ? 'text' : 'password'} className="input pr-16" value={props.value}
        autoComplete={props.autoComplete} maxLength={128} disabled={props.disabled} onChange={(e) => props.onChange(e.target.value)} />
      <button type="button" className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800"
        onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}

export function LoginPage() {
  const { login, sessionEnded } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const v = validateLogin({ email, password })
    setErrors(v as Record<string, string>)
    setFormError(null)
    if (Object.keys(v).length) return
    setBusy(true)
    try {
      await login(email, password)
      // GuestOnly performs the redirect as soon as the session exists.
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(errorMessage(err))
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle={<>New here? <Link to="/register" className="font-semibold text-indigo-600 hover:underline">Create an account</Link></>}>
      {sessionEnded && !formError && (
        <p role="status" className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Your session has ended. Please log in again.</p>
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field id="email" label="Email" error={errors.email}>
          <input {...errProps('email', errors.email)} type="email" className="input" autoComplete="email" value={email} maxLength={254}
            onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        </Field>
        <Field id="password" label="Password" error={errors.password}>
          <PasswordInput id="password" value={password} onChange={setPassword} error={errors.password} autoComplete="current-password" disabled={busy} />
        </Field>
        {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{formError}</p>}
        <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AuthShell>
  )
}

const STRENGTH = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong']
const STRENGTH_COLOR = ['bg-rose-500', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600']

export function RegisterPage() {
  const { register } = useAuth()
  const [v, setV] = useState({ name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof v) => (val: string) => setV((s) => ({ ...s, [k]: val }))
  const strength = passwordStrength(v.password)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const errs = validateRegister(v)
    setErrors(errs as Record<string, string>)
    setFormError(null)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await register(v.name, v.email, v.password)
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Create your account" subtitle={<>Already have one? <Link to="/login" className="font-semibold text-indigo-600 hover:underline">Sign in</Link></>}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field id="name" label="Full name" error={errors.name}>
          <input {...errProps('name', errors.name)} className="input" autoComplete="name" value={v.name} maxLength={100} onChange={(e) => set('name')(e.target.value)} disabled={busy} />
        </Field>
        <Field id="email" label="Email" error={errors.email}>
          <input {...errProps('email', errors.email)} type="email" className="input" autoComplete="email" value={v.email} maxLength={254} onChange={(e) => set('email')(e.target.value)} disabled={busy} />
        </Field>
        <Field id="password" label="Password" error={errors.password} hint="8–72 characters with at least one letter and one number.">
          <PasswordInput id="password" value={v.password} onChange={set('password')} error={errors.password} autoComplete="new-password" disabled={busy} />
        </Field>
        {v.password && (
          <div aria-live="polite">
            <div className="flex gap-1" aria-hidden>
              {[0, 1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded ${i < strength ? STRENGTH_COLOR[strength] : 'bg-slate-200'}`} />)}
            </div>
            <p className="mt-1 text-xs text-slate-500">Strength: {STRENGTH[strength]}</p>
          </div>
        )}
        <Field id="confirm" label="Confirm password" error={errors.confirm}>
          <PasswordInput id="confirm" value={v.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" disabled={busy} />
        </Field>
        {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{formError}</p>}
        <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthShell>
  )
}
