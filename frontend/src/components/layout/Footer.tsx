import { Link } from 'react-router-dom'
import { ArrowLeftRight, Mail } from 'lucide-react'

export function Footer() {
  return (
    <footer className="mt-20 border-t border-sand bg-parchment/60">
      <div className="page-shell grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-700 text-cream">
              <ArrowLeftRight className="size-5" />
            </span>
            <span className="font-display text-xl font-extrabold text-ink">
              Open<span className="text-brand-700">Barter</span>
            </span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
            A hyperlocal community marketplace for exchanging products directly — no money,
            no auctions, just useful things finding new homes.
          </p>
          <a
            href="mailto:support@openbarter.dev"
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:text-brand-900"
          >
            <Mail className="size-4" />
            support@openbarter.dev
          </a>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">Marketplace</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><Link to="/explore" className="hover:text-brand-700">Explore listings</Link></li>
            <li><Link to="/listings/new" className="hover:text-brand-700">List an item</Link></li>
            <li><Link to="/register" className="hover:text-brand-700">Create an account</Link></li>
            <li><a href="/#how-it-works" className="hover:text-brand-700">How it works</a></li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">Trust & support</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><Link to="/safety" className="hover:text-brand-700">Safety guidelines</Link></li>
            <li><Link to="/support" className="hover:text-brand-700">Help centre</Link></li>
            <li><Link to="/terms" className="hover:text-brand-700">Terms of use</Link></li>
            <li><Link to="/privacy" className="hover:text-brand-700">Privacy policy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-sand">
        <div className="page-shell flex flex-col gap-2 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} OpenBarter. Made for local communities.</p>
          <p>No monetary transactions. Reference values are informational only.</p>
        </div>
      </div>
    </footer>
  )
}
