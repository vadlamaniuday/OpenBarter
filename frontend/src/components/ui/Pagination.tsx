import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

interface PaginationProps {
  page: number
  pages: number
  onChange: (page: number) => void
  className?: string
}

function pageNumbers(page: number, pages: number): Array<number | '…'> {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1)
  const result: Array<number | '…'> = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(pages - 1, page + 1)
  if (start > 2) result.push('…')
  for (let current = start; current <= end; current += 1) result.push(current)
  if (end < pages - 1) result.push('…')
  result.push(pages)
  return result
}

export function Pagination({ page, pages, onChange, className }: PaginationProps) {
  if (pages <= 1) return null
  return (
    <nav className={cn('flex items-center justify-center gap-1.5', className)} aria-label="Pagination">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="grid size-9 place-items-center rounded-lg border border-sand bg-white text-ink transition hover:bg-parchment disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Previous page"
      >
        <ChevronLeft className="size-4" />
      </button>
      {pageNumbers(page, pages).map((value, index) =>
        value === '…' ? (
          <span key={`ellipsis-${index}`} className="px-1 text-sm text-muted">
            …
          </span>
        ) : (
          <button
            key={value}
            type="button"
            onClick={() => onChange(value)}
            aria-current={value === page ? 'page' : undefined}
            className={cn(
              'grid size-9 place-items-center rounded-lg text-sm font-semibold transition',
              value === page
                ? 'bg-brand-700 text-white'
                : 'border border-sand bg-white text-ink hover:bg-parchment',
            )}
          >
            {value}
          </button>
        ),
      )}
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= pages}
        className="grid size-9 place-items-center rounded-lg border border-sand bg-white text-ink transition hover:bg-parchment disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Next page"
      >
        <ChevronRight className="size-4" />
      </button>
    </nav>
  )
}
