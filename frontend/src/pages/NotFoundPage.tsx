import { Link } from 'react-router-dom'
export function NotFoundPage() {
  return (
    <div className="py-20 text-center">
      <p className="text-6xl font-semibold tracking-tight text-indigo-600 tabular-nums">404</p>
      <h1 className="mt-3 text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-slate-600">The page you're looking for doesn't exist or was moved.</p>
      <Link to="/" className="btn-primary mt-6">Back to events</Link>
    </div>
  )
}
