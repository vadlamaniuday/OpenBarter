import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, CheckCircle2 } from 'lucide-react'

interface AuthShellProps {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="page-shell grid min-h-[calc(100vh-4rem)] items-center gap-10 py-10 lg:grid-cols-2 lg:py-16">
      <div className="hidden lg:block">
        <div className="relative overflow-hidden rounded-3xl bg-brand-900 p-10 text-cream shadow-lift">
          <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-brand-800" />
          <div className="pointer-events-none absolute -bottom-24 -left-12 size-72 rounded-full bg-brand-800/70" />
          <div className="relative">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-xl bg-cream text-brand-900">
                <ArrowLeftRight className="size-5" />
              </span>
              <span className="font-display text-2xl font-extrabold">
                Open<span className="text-brand-200">Barter</span>
              </span>
            </Link>
            <h2 className="mt-14 max-w-sm font-display text-4xl font-extrabold leading-tight tracking-tight">
              A marketplace where money is not invited.
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-100">
              Swap locally, chat safely, and confirm every handover. Your unused things can
              become exactly what you need.
            </p>
            <ul className="mt-10 space-y-3.5">
              {[
                'List and discover products within your city',
                'Real-time chat built into every request',
                'Reviews only after a completed exchange',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-brand-50">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-300" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-md">
        <Link to="/" className="mb-8 inline-flex items-center gap-2.5 lg:hidden">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-700 text-cream">
            <ArrowLeftRight className="size-5" />
          </span>
          <span className="font-display text-xl font-extrabold text-ink">
            Open<span className="text-brand-700">Barter</span>
          </span>
        </Link>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{subtitle}</p>
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 text-sm text-muted">{footer}</div>}
      </div>
    </div>
  )
}
