/*
 * Scaffolding placeholder -- replace this with your own application.
 *
 * It exists only to prove the toolchain works: React renders, Tailwind
 * classes apply, and the API base URL is read from the environment. It does
 * no routing, no data fetching and no authentication by design.
 *
 * When you start building, delete this file and mount your router here.
 */

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '(not set)'

export default function App() {
  return (
    <main className="min-h-screen bg-slate-50 p-8 font-sans text-slate-800">
      <div className="mx-auto max-w-xl rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">
          Family Command Center
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Frontend scaffolding. Nothing here is part of the application.
        </p>

        <ul className="mt-5 space-y-1.5 text-sm">
          <li>React is rendering this component.</li>
          <li>
            Tailwind is working if this box is white on grey with rounded
            corners.
          </li>
          <li>
            API base URL:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              {apiBaseUrl}
            </code>
          </li>
        </ul>

        <p className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-500">
          Replace <code className="font-mono">src/App.jsx</code> to begin.
        </p>
      </div>
    </main>
  )
}
