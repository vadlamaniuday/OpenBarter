import { useState, type ComponentType } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Armchair,
  BadgeIndianRupee,
  BookOpen,
  Cable,
  CheckCircle2,
  CookingPot,
  Dumbbell,
  Gamepad2,
  Leaf,
  MapPin,
  Package,
  Pencil,
  Repeat2,
  Search,
  ShieldCheck,
  Shirt,
  Smartphone,
  Sparkles,
  Watch,
} from 'lucide-react'
import { api } from '../lib/api'
import { BENEFITS, HOW_IT_WORKS } from '../lib/constants'

import type { Category, Page, ProductListItem } from '../types'
import { Button } from '../components/ui/Button'
import { ProductCard } from '../components/products/ProductCard'

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  smartphone: Smartphone,
  'book-open': BookOpen,
  'cooking-pot': CookingPot,
  shirt: Shirt,
  armchair: Armchair,
  dumbbell: Dumbbell,
  'gamepad-2': Gamepad2,
  sparkles: Sparkles,
  cable: Cable,
  pencil: Pencil,
  package: Package,
  watch: Watch,
}

function HeroVisual({ products }: { products: ProductListItem[] }) {
  const images = products.filter((product) => product.thumbnail_url).slice(0, 4)
  if (images.length === 0) {
    return (
      <div className="relative mx-auto aspect-square w-full max-w-md">
        <div className="absolute inset-6 rounded-[2rem] bg-brand-700" />
        <div className="absolute inset-0 grid place-items-center">
          <Repeat2 className="size-32 text-cream/80" />
        </div>
      </div>
    )
  }
  return (
    <div className="relative mx-auto grid w-full max-w-md grid-cols-2 gap-3">
      {images.map((product, index) => (
        <div
          key={product.id}
          className={
            index % 3 === 0
              ? 'overflow-hidden rounded-2xl border border-sand bg-white p-2 shadow-soft'
              : 'overflow-hidden rounded-2xl border border-sand bg-white shadow-soft'
          }
        >
          <img
            src={product.thumbnail_url ?? ''}
            alt={product.title}
            className="aspect-square w-full rounded-xl object-cover"
          />
          {index === 0 && (
            <div className="px-1 pb-1 pt-2">
              <p className="truncate text-xs font-semibold text-ink">{product.title}</p>
              <p className="text-[11px] text-muted">{product.locality}</p>
            </div>
          )}
        </div>
      ))}
      <div className="absolute -bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-sand bg-white px-4 py-2.5 shadow-lift">
        <span className="grid size-7 place-items-center rounded-full bg-brand-50 text-brand-700">
          <Repeat2 className="size-4" />
        </span>
        <span className="text-xs font-semibold text-ink">No money. Just swaps.</span>
      </div>
    </div>
  )
}

export function LandingPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Category[]>('/categories')).data,
  })

  const { data: featured } = useQuery({
    queryKey: ['featured-products'],
    queryFn: async () =>
      (await api.get<Page<ProductListItem>>('/products', { params: { page_size: 4 } })).data,
  })

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    navigate(search.trim() ? `/explore?q=${encodeURIComponent(search.trim())}` : '/explore')
  }

  return (
    <div>
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 -z-10 opacity-70"
          style={{
            background:
              'radial-gradient(60rem 40rem at 85% -10%, #d6ebe1 0%, transparent 60%), radial-gradient(50rem 35rem at 0% 20%, #f2ede2 0%, transparent 55%)',
          }}
        />
        <div className="page-shell grid items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-brand-800">
              <MapPin className="size-3.5" />
              Hyperlocal barter · No money involved
            </span>
            <h1 className="mt-6 max-w-2xl text-balance font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Exchange what you have
              <span className="block text-brand-700">for what you need.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              OpenBarter is your neighbourhood swap market. List the things you no longer
              use, find what you actually want, and trade directly — product for product.
            </p>
            <form onSubmit={submitSearch} className="mt-8 flex max-w-xl flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="What are you looking for?"
                  aria-label="Search listings"
                  className="h-12 w-full rounded-xl border border-sand bg-white pl-11 pr-4 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </div>
              <Button type="submit" size="lg" className="shrink-0">
                Search
                <ArrowRight className="size-4" />
              </Button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link to="/explore">
                <Button variant="outline">Browse marketplace</Button>
              </Link>
              <Link to="/listings/new">
                <Button variant="ghost">
                  List something
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-sand pt-6">
              <div>
                <dt className="text-xs font-medium text-muted">Community swaps</dt>
                <dd className="font-display text-xl font-bold text-ink">Local first</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Payments</dt>
                <dd className="font-display text-xl font-bold text-ink">₹0</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted">Handover</dt>
                <dd className="font-display text-xl font-bold text-ink">In person</dd>
              </div>
            </dl>
          </div>
          <div className="animate-fade-up pb-8 [animation-delay:120ms]">
            <HeroVisual products={featured?.items ?? []} />
          </div>
        </div>
      </section>

      <section className="border-y border-sand bg-white/60">
        <div className="page-shell grid gap-5 py-6 sm:grid-cols-3">
          {[
            { icon: MapPin, title: 'Stay nearby', body: 'Listings from your city and locality.' },
            { icon: BadgeIndianRupee, title: 'No payments', body: 'A reference value, never a price tag.' },
            { icon: ShieldCheck, title: 'Built on trust', body: 'Reviews after both sides confirm.' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <item.icon className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">{item.title}</p>
                <p className="text-xs text-muted">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="page-shell py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Browse by category</p>
            <h2 className="section-heading mt-2">Something for every drawer and shelf</h2>
          </div>
          <Link to="/explore" className="link-quiet flex items-center gap-1 text-sm font-semibold">
            View all listings <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(categories ?? []).map((category) => {
            const Icon = ICONS[category.icon ?? ''] ?? Package
            return (
              <Link
                key={category.id}
                to={`/explore?category=${category.id}`}
                className="group flex flex-col items-start gap-3 rounded-2xl border border-sand bg-white p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
              >
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-700 group-hover:text-cream">
                  <Icon className="size-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold leading-tight text-ink">
                    {category.name}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    {category.product_count} listing{category.product_count === 1 ? '' : 's'}
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="bg-white/70 py-16">
        <div className="page-shell">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Fresh on the shelf</p>
              <h2 className="section-heading mt-2">Recently listed nearby</h2>
            </div>
            <Link to="/explore" className="link-quiet flex items-center gap-1 text-sm font-semibold">
              Explore everything <ArrowRight className="size-4" />
            </Link>
          </div>
          {featured && featured.items.length > 0 ? (
            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featured.items.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="mt-7 rounded-2xl border border-dashed border-sand bg-cream p-10 text-center">
              <Leaf className="mx-auto size-8 text-brand-600" />
              <p className="mt-3 font-display text-lg font-semibold text-ink">
                The marketplace is waiting for its first swap.
              </p>
              <p className="mt-1 text-sm text-muted">Be the one to start it.</p>
              <Link to="/listings/new" className="mt-5 inline-block">
                <Button>List an item</Button>
              </Link>
            </div>
          )}
        </div>
      </section>

      <section id="how-it-works" className="page-shell scroll-mt-24 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">How OpenBarter works</p>
          <h2 className="section-heading mt-2">Four steps from unused to useful</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            No haggling over money. Just a fair, straightforward swap between neighbours.
          </p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((step, index) => (
            <div key={step.title} className="relative rounded-2xl border border-sand bg-white p-5 shadow-soft">
              <span className="font-display text-3xl font-extrabold text-brand-200">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-2 font-display text-base font-bold text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="benefits" className="scroll-mt-24 border-y border-sand bg-brand-900 py-16 text-cream">
        <div className="page-shell grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-200">
              Why barter
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Good things deserve a second turn.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-brand-100">
              Every exchange keeps a usable item out of a landfill and puts it in the hands
              of someone who actually wants it. That is better for your home, your wallet
              and your neighbourhood.
            </p>
            <Link to="/register" className="mt-6 inline-block">
              <Button className="bg-cream text-brand-900 hover:bg-white">
                Join the community
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {BENEFITS.map((benefit) => (
              <div key={benefit.title} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <CheckCircle2 className="size-5 text-brand-200" />
                <h3 className="mt-3 font-display text-base font-bold text-cream">{benefit.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-brand-100/90">{benefit.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-shell py-16">
        <div className="relative overflow-hidden rounded-3xl border border-brand-200 bg-brand-50 px-6 py-12 text-center sm:px-12">
          <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-brand-100/80" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 size-64 rounded-full bg-brand-100/60" />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl font-display text-3xl font-extrabold tracking-tight text-brand-950 sm:text-4xl">
              What is gathering dust at your place?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-brand-900/80">
              List it in a few minutes. You might find exactly what you have been meaning
              to buy — without buying anything at all.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/listings/new">
                <Button size="lg">List an item</Button>
              </Link>
              <Link to="/explore">
                <Button size="lg" variant="outline">Explore the market</Button>
              </Link>
            </div>
            <p className="mt-5 text-xs text-brand-900/60">
              Reference values are only a guide. The swap is what matters.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
