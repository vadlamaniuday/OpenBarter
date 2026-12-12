import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { Category, ProductCondition } from '../../types'
import { CONDITIONS, SORT_OPTIONS } from '../../lib/constants'
import { Button } from '../ui/Button'
import { Field, Input, Select } from '../ui/Form'

export interface MarketplaceFilters {
  q: string
  category: string
  condition: string
  city: string
  locality: string
  minValue: string
  maxValue: string
  sort: string
}

export const EMPTY_FILTERS: MarketplaceFilters = {
  q: '',
  category: '',
  condition: '',
  city: '',
  locality: '',
  minValue: '',
  maxValue: '',
  sort: 'newest',
}

interface ProductFiltersProps {
  filters: MarketplaceFilters
  categories: Category[]
  onChange: (filters: MarketplaceFilters) => void
  onReset: () => void
  className?: string
}

export function ProductFilters({
  filters,
  categories,
  onChange,
  onReset,
  className,
}: ProductFiltersProps) {
  const update = (partial: Partial<MarketplaceFilters>) =>
    onChange({ ...filters, ...partial })

  return (
    <aside className={className}>
      <div className="surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-sand px-5 py-4">
          <h2 className="flex items-center gap-2 font-display text-sm font-bold text-ink">
            <SlidersHorizontal className="size-4 text-brand-700" />
            Refine results
          </h2>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-brand-700"
          >
            <RotateCcw className="size-3.5" />
            Reset
          </button>
        </div>
        <div className="space-y-4 p-5">
          <Field label="Search" htmlFor="filter-search">
            <Input
              id="filter-search"
              value={filters.q}
              onChange={(event) => update({ q: event.target.value })}
              placeholder="Batteries, books, desk…"
            />
          </Field>
          <Field label="Category" htmlFor="filter-category">
            <Select
              id="filter-category"
              value={filters.category}
              onChange={(event) => update({ category: event.target.value })}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Condition" htmlFor="filter-condition">
            <Select
              id="filter-condition"
              value={filters.condition}
              onChange={(event) => update({ condition: event.target.value as ProductCondition | '' })}
            >
              <option value="">Any condition</option>
              {CONDITIONS.map((condition) => (
                <option key={condition.value} value={condition.value}>
                  {condition.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" htmlFor="filter-city">
              <Input
                id="filter-city"
                value={filters.city}
                onChange={(event) => update({ city: event.target.value })}
                placeholder="Bengaluru"
              />
            </Field>
            <Field label="Locality" htmlFor="filter-locality">
              <Input
                id="filter-locality"
                value={filters.locality}
                onChange={(event) => update({ locality: event.target.value })}
                placeholder="Indiranagar"
              />
            </Field>
          </div>
          <div>
            <p className="label-base">Reference value (₹)</p>
            <div className="flex items-center gap-2">
              <Input
                aria-label="Minimum reference value"
                type="number"
                min={0}
                value={filters.minValue}
                onChange={(event) => update({ minValue: event.target.value })}
                placeholder="Min"
              />
              <span className="text-muted">–</span>
              <Input
                aria-label="Maximum reference value"
                type="number"
                min={0}
                value={filters.maxValue}
                onChange={(event) => update({ maxValue: event.target.value })}
                placeholder="Max"
              />
            </div>
            <p className="mt-1.5 text-xs text-muted">
              For comparison only. Listings are never sold for money.
            </p>
          </div>
          <Field label="Sort by" htmlFor="filter-sort">
            <Select
              id="filter-sort"
              value={filters.sort}
              onChange={(event) => update({ sort: event.target.value })}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button variant="outline" fullWidth onClick={onReset}>
            Clear all filters
          </Button>
        </div>
      </div>
    </aside>
  )
}
