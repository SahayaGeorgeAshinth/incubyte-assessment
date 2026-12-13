import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { errorMessage, fieldErrors } from '../api/client'
import { Field, PageHeader } from '../components/ui'
import { useToast } from '../components/Toast'
import { validateChangePassword } from '../lib/validation'
import { PasswordInput } from './AuthPages'

const EMPTY = { current: '', password: '', confirm: '' }

/** Profile details and password change for the signed-in user. */
export function AccountPage() {
  const { user, isAdmin, changePassword } = useAuth()
  const toast = useToast()
  const [v, setV] = useState(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof v) => (val: string) => setV((s) => ({ ...s, [k]: val }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const errs = validateChangePassword(v)
    setErrors(errs as Record<string, string>)
    setFormError(null)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await changePassword(v.current, v.password)
      setV(EMPTY)
      toast.success('Password changed. Other devices have been signed out.')
    } catch (err) {
      const fields = fieldErrors(err)
      setErrors({ current: fields.currentPassword, password: fields.newPassword })
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="Account" description={user ? `${user.name} · ${user.email}${isAdmin ? ' · Administrator' : ''}` : undefined} />
      <section className="card p-6">
        <h2 className="text-base font-semibold text-slate-900">Change password</h2>
        <p className="mt-1 text-sm text-slate-600">Changing it signs you out on every other device.</p>
        <form onSubmit={submit} noValidate className="mt-5 space-y-4">
          <Field id="current" label="Current password" error={errors.current}>
            <PasswordInput id="current" value={v.current} onChange={set('current')} error={errors.current} autoComplete="current-password" disabled={busy} />
          </Field>
          <Field id="password" label="New password" error={errors.password} hint="8–72 characters with at least one letter and one number.">
            <PasswordInput id="password" value={v.password} onChange={set('password')} error={errors.password} autoComplete="new-password" disabled={busy} />
          </Field>
          <Field id="confirm" label="Confirm new password" error={errors.confirm}>
            <PasswordInput id="confirm" value={v.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" disabled={busy} />
          </Field>
          {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200 ring-inset">{formError}</p>}
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
        </form>
      </section>
    </div>
  )
}
