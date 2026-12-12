import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { InfoPage } from './InfoPage'
import { NotFoundPage } from './NotFoundPage'

describe('static content pages', () => {
  it('renders the safety guidelines content', () => {
    render(
      <MemoryRouter>
        <InfoPage kind="safety" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Safety guidelines' })).toBeInTheDocument()
    expect(screen.getByText(/Meet in a public, well-lit place/)).toBeInTheDocument()
  })

  it('renders a useful 404 page with marketplace navigation', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    )
    expect(screen.getByText('404')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Explore listings/i })).toHaveAttribute(
      'href',
      '/explore',
    )
  })
})
