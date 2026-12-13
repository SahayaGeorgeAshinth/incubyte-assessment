import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { authApi } from '../api'
import { useAuth } from '../auth/AuthContext'
import { errorMessage, fieldErrors } from '../api/client'
import { errProps } from '../lib/a11y'
import { Field } from '../components/ui'
import { Logo } from '../components/Layout'
import { IconCheck } from '../components/icons'
import { passwordStrength, validateEmail, validateLogin, validateNewPassword, validateRegister } from '../lib/validation'

function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.1fr]">
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Logo />
          <h1 className="mt-10 text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <aside className="relative hidden overflow-hidden bg-indigo-600 lg:block" aria-hidden>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18),transparent_45%),radial-gradient(circle_at_80%_90%,rgba(15,23,42,0.35),transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-white">
          <p className="max-w-md text-3xl leading-tight font-semibold tracking-tight">Your seat at every great event.</p>
          <ul className="mt-6 space-y-3 text-sm text-indigo-100">
            {['Concerts, conferences, sports and theatre in one place', 'Instant confirmation, no paper tickets', 'Free cancellation until the event starts'].map((t) => (
              <li key={t} className="flex items-center gap-3"><span className="grid size-5 place-items-center rounded-full bg-white/15"><IconCheck size={12} /></span>{t}</li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  )
}

export function PasswordInput(props: { id: string; value: string; onChange: (v: string) => void; error?: string; autoComplete: string; disabled?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...errProps(props.id, props.error)} type={show ? 'text' : 'password'} className="input pr-16" value={props.value}
        autoComplete={props.autoComplete} maxLength={128} disabled={props.disabled} onChange={(e) => props.onChange(e.target.value)} />
      <button type="button" className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-slate-600 hover:text-slate-900"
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
        <p role="status" className="mb-6 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200 ring-inset">Your session has ended. Please log in again.</p>
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field id="email" label="Email" error={errors.email}>
          <input {...errProps('email', errors.email)} type="email" className="input" autoComplete="email" value={email} maxLength={254}
            onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        </Field>
        <Field id="password" label="Password" error={errors.password}>
          <PasswordInput id="password" value={password} onChange={setPassword} error={errors.password} autoComplete="current-password" disabled={busy} />
        </Field>
        <p className="-mt-1 text-right text-sm"><Link to="/forgot-password" className="font-medium text-indigo-600 hover:underline">Forgot password?</Link></p>
        {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200 ring-inset">{formError}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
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
        {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200 ring-inset">{formError}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthShell>
  )
}

const SuccessNote = ({ children }: { children: ReactNode }) => (
  <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 ring-1 ring-emerald-200 ring-inset">{children}</p>
)
const ErrorNote = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200 ring-inset">{children}</p>
)

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const v = validateEmail(email)
    setError(v)
    setFormError(null)
    if (v) return
    setBusy(true)
    try {
      setSent((await authApi.forgotPassword(email.trim().toLowerCase())).message)
    } catch (err) {
      setError(fieldErrors(err).email)
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Reset your password" subtitle={<>Remembered it? <Link to="/login" className="font-semibold text-indigo-600 hover:underline">Sign in</Link></>}>
      {sent ? (
        <SuccessNote>{sent} The link works once and expires in 30 minutes.</SuccessNote>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field id="email" label="Email" error={error} hint="We'll send a link to set a new password.">
            <input {...errProps('email', error)} type="email" className="input" autoComplete="email" value={email} maxLength={254}
              onChange={(e) => setEmail(e.target.value)} disabled={busy} />
          </Field>
          {formError && <ErrorNote>{formError}</ErrorNote>}
          <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [v, setV] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof v) => (val: string) => setV((s) => ({ ...s, [k]: val }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const errs = validateNewPassword(v)
    setErrors(errs as Record<string, string>)
    setFormError(null)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      setDone((await authApi.resetPassword(token, v.password)).message)
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Signing in again is needed on every device afterwards.">
      {!token ? (
        <ErrorNote>
          This reset link is incomplete. <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link>
        </ErrorNote>
      ) : done ? (
        <div className="space-y-4">
          <SuccessNote>{done}</SuccessNote>
          <Link to="/login" className="btn-primary w-full">Sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field id="password" label="New password" error={errors.password} hint="8–72 characters with at least one letter and one number.">
            <PasswordInput id="password" value={v.password} onChange={set('password')} error={errors.password} autoComplete="new-password" disabled={busy} />
          </Field>
          <Field id="confirm" label="Confirm new password" error={errors.confirm}>
            <PasswordInput id="confirm" value={v.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" disabled={busy} />
          </Field>
          {formError && (
            <ErrorNote>
              {formError} <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link>
            </ErrorNote>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Set new password'}</button>
        </form>
      )}
    </AuthShell>
  )
}
