import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ProductCard } from './ProductCard'
import type { ProductListItem } from '../../types'

const product: ProductListItem = {
  id: 'product-1',
  title: 'AAA batteries pack of ten',
  description: 'Unopened pack, bought by mistake.',
  condition: 'new',
  reference_value: '80.00',
  city: 'Bengaluru',
  locality: 'Indiranagar',
  status: 'available',
  created_at: '2026-12-01T10:00:00Z',
  owner: {
    id: 'user-1',
    full_name: 'Aarav Sharma',
    avatar_url: null,
    city: 'Bengaluru',
    locality: 'Indiranagar',
  },
  category: {
    id: 'category-1',
    name: 'Electronics',
    slug: 'electronics',
    description: null,
    icon: 'smartphone',
    is_active: true,
    sort_order: 0,
    product_count: 4,
  },
  thumbnail_url: null,
  image_count: 0,
}

describe('ProductCard', () => {
  it('renders the key listing details and links to the product page', () => {
    render(
      <MemoryRouter>
        <ProductCard product={product} />
      </MemoryRouter>,
    )

    expect(screen.getByText('AAA batteries pack of ten')).toBeInTheDocument()
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.getByText('Electronics')).toBeInTheDocument()
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument()
    expect(screen.getByText(/Indiranagar, Bengaluru/)).toBeInTheDocument()
    expect(screen.getByText(/80/)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/products/product-1')
  })
})
