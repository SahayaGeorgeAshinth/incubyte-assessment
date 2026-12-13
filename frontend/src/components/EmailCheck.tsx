import { useState, type FormEvent } from 'react'
import { adminApi } from '../api'

/** Sends one test email so an admin can see whether email delivery works, and why not. */
export function EmailCheck() {
  const [to, setTo] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    setResult(null)
    try {
      const res = await adminApi.emailCheck(to.trim() || undefined)
      setResult({ ok: true, message: `Test email sent to ${res.to}. Check that inbox and its spam folder.` })
    } catch (err) {
      setResult({ ok: false, message: err instanceof Error ? err.message : 'The test email could not be sent.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <section aria-labelledby="email-check-heading" className="card mt-8 p-5">
      <h2 id="email-check-heading" className="text-lg font-semibold">Email delivery</h2>
      <p className="text-sm text-slate-500">Send a test email to check that password reset links and notices reach people. Leave the address empty to use your own.</p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={onSubmit}>
        <label className="flex flex-col text-sm">
          <span className="mb-1 font-medium text-slate-700">Send to (optional)</span>
          <input type="email" className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@example.com" />
        </label>
        <button type="submit" className="btn-secondary" disabled={sending}>{sending ? 'Sending…' : 'Send test email'}</button>
      </form>
      {result && (
        <p role={result.ok ? 'status' : 'alert'} className={`mt-3 break-words text-sm ${result.ok ? 'text-emerald-700' : 'text-red-700'}`}>
          {result.message}
        </p>
      )}
    </section>
  )
}
