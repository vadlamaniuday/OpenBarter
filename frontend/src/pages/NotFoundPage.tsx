import { Link } from 'react-router-dom'
import { ArrowLeftRight, Compass, Home } from 'lucide-react'
import { Button } from '../components/ui/Button'

export function NotFoundPage() {
  return (
    <div className="page-shell grid min-h-[60vh] place-items-center py-16">
      <div className="text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Compass className="size-8" />
        </span>
        <p className="mt-6 font-display text-6xl font-extrabold tracking-tight text-brand-200">404</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-ink">This shelf is empty</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
          The page you are looking for may have been moved, archived or exchanged. Try the
          marketplace instead — there is plenty to discover.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/">
            <Button variant="outline">
              <Home className="size-4" />
              Home
            </Button>
          </Link>
          <Link to="/explore">
            <Button>
              <ArrowLeftRight className="size-4" />
              Explore listings
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
