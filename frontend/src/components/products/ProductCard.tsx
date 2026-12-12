import { Link } from 'react-router-dom'
import { ImageOff, MapPin, Repeat2 } from 'lucide-react'
import type { ProductListItem } from '../../types'
import { CONDITION_LABELS } from '../../lib/constants'
import { formatCurrency } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Badge } from '../ui/Badge'
import { ProductStatusBadge } from '../StatusBadge'

interface ProductCardProps {
  product: ProductListItem
  showStatus?: boolean
  className?: string
}

export function ProductCard({ product, showStatus = false, className }: ProductCardProps) {
  return (
    <Link
      to={`/products/${product.id}`}
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl border border-sand bg-white shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-lift',
        className,
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-parchment">
        {product.thumbnail_url ? (
          <img
            src={product.thumbnail_url}
            alt={product.title}
            loading="lazy"
            className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="grid size-full place-items-center text-muted/50">
            <ImageOff className="size-10" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <Badge className="bg-white/90 text-ink ring-white/70 backdrop-blur">
            {CONDITION_LABELS[product.condition]}
          </Badge>
          {showStatus && product.status !== 'available' && (
            <ProductStatusBadge status={product.status} />
          )}
        </div>
        <div className="absolute bottom-3 left-3">
          <Badge className="bg-brand-900/85 text-cream ring-white/10 backdrop-blur">
            {product.category.name}
          </Badge>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-ink group-hover:text-brand-800">
          {product.title}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">
          {product.description}
        </p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-xs text-muted">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">
                {product.locality}, {product.city}
              </span>
            </p>
            <p className="mt-1.5 truncate text-xs font-medium text-ink">
              {product.owner.full_name}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted">
              Ref. value
            </p>
            <p className="text-sm font-bold text-brand-800">
              {formatCurrency(product.reference_value)}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-1.5 border-t border-sand/70 pt-3 text-[11px] font-medium text-brand-700">
          <Repeat2 className="size-3.5" />
          Open to exchanges
        </div>
      </div>
    </Link>
  )
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-2xl border border-sand bg-white">
          <div className="aspect-[4/3] animate-pulse bg-parchment" />
          <div className="space-y-3 p-4">
            <div className="h-4 w-4/5 animate-pulse rounded bg-parchment" />
            <div className="h-3 w-full animate-pulse rounded bg-parchment" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-parchment" />
          </div>
        </div>
      ))}
    </div>
  )
}
