import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { PackageOpen, Search, SlidersHorizontal } from 'lucide-react'
import { api } from '../lib/api'
import { useDebounce } from '../hooks/useDebounce'
import type { Category, Page, ProductListItem } from '../types'
import {
  EMPTY_FILTERS,
  ProductFilters,
  type MarketplaceFilters,
} from '../components/products/ProductFilters'
import { ProductCard, ProductGridSkeleton } from '../components/products/ProductCard'
import { Pagination } from '../components/ui/Pagination'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/Feedback'
import { Alert } from '../components/ui/Alert'
import { Select } from '../components/ui/Form'
import { SORT_OPTIONS } from '../lib/constants'

export function ExplorePage() {
  const [searchParams] = useSearchParams()
  const [filters, setFilters] = useState<MarketplaceFilters>({
    ...EMPTY_FILTERS,
    q: searchParams.get('q') ?? '',
    category: searchParams.get('category') ?? '',
  })
  const [page, setPage] = useState(1)
  const [mobileFilters, setMobileFilters] = useState(false)
  const debouncedSearch = useDebounce(filters.q, 350)

  useEffect(() => {
    setPage(1)
  }, [
    debouncedSearch,
    filters.category,
    filters.condition,
    filters.city,
    filters.locality,
    filters.minValue,
    filters.maxValue,
    filters.sort,
  ])

  const params = useMemo(() => {
    const query: Record<string, string | number> = { page, page_size: 12, sort: filters.sort }
    if (debouncedSearch.trim()) query.q = debouncedSearch.trim()
    if (filters.category) query.category_id = filters.category
    if (filters.condition) query.condition = filters.condition
    if (filters.city.trim()) query.city = filters.city.trim()
    if (filters.locality.trim()) query.locality = filters.locality.trim()
    if (filters.minValue) query.min_value = filters.minValue
    if (filters.maxValue) query.max_value = filters.maxValue
    return query
  }, [
    page,
    debouncedSearch,
    filters.category,
    filters.condition,
    filters.city,
    filters.locality,
    filters.minValue,
    filters.maxValue,
    filters.sort,
  ])

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Category[]>('/categories')).data,
  })

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['products', params],
    queryFn: async () =>
      (await api.get<Page<ProductListItem>>('/products', { params })).data,
  })

  const reset = () => {
    setFilters(EMPTY_FILTERS)
    setMobileFilters(false)
  }

  return (
    <div className="page-shell py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Marketplace</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Explore nearby listings
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Available products from your community. Every item is offered for exchange —
            never for sale.
          </p>
        </div>
        <Link to="/listings/new">
          <Button>List an item</Button>
        </Link>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            value={filters.q}
            onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
            placeholder="Search by product name or description…"
            aria-label="Search products"
            className="h-12 w-full rounded-xl border border-sand bg-white pl-11 pr-4 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
        <div className="flex gap-2">
          <Select
            value={filters.sort}
            onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value }))}
            aria-label="Sort listings"
            className="h-12 min-w-44"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            className="h-12 lg:hidden"
            onClick={() => setMobileFilters((value) => !value)}
          >
            <SlidersHorizontal className="size-4" />
            Filters
          </Button>
        </div>
      </div>

      {mobileFilters && (
        <ProductFilters
          className="mt-5 lg:hidden"
          filters={filters}
          categories={categories ?? []}
          onChange={setFilters}
          onReset={reset}
        />
      )}

      <div className="mt-7 grid gap-7 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <ProductFilters
          className="hidden lg:block"
          filters={filters}
          categories={categories ?? []}
          onChange={setFilters}
          onReset={reset}
        />

        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {data ? (
                <>
                  <span className="font-semibold text-ink">{data.total}</span> listing
                  {data.total === 1 ? '' : 's'} found
                </>
              ) : (
                'Searching…'
              )}
            </p>
            {(filters.city || filters.locality || filters.category || filters.condition) && (
              <p className="text-xs text-muted">Filters applied</p>
            )}
          </div>

          {isLoading ? (
            <ProductGridSkeleton count={9} />
          ) : isError ? (
            <Alert variant="error" title="Could not load listings">
              {error instanceof Error ? error.message : 'Please try again in a moment.'}
            </Alert>
          ) : data && data.items.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              <Pagination page={data.page} pages={data.pages} onChange={setPage} className="mt-8" />
            </>
          ) : (
            <EmptyState
              icon={PackageOpen}
              title="No listings match those filters"
              description="Try a broader search, a different locality, or clear your filters to see everything nearby."
              action={<Button onClick={reset}>Clear filters</Button>}
            />
          )}
        </div>
      </div>
    </div>
  )
}
