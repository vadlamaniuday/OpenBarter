import { describe, expect, it } from 'vitest'
import { formatCurrency, initials, truncate } from './format'

describe('format helpers', () => {
  it('formats reference values as Indian rupees', () => {
    expect(formatCurrency(80)).toContain('80')
    expect(formatCurrency('1250')).toContain('1,250')
    expect(formatCurrency(null)).toBe('—')
    expect(formatCurrency('not-a-number')).toBe('—')
  })

  it('builds initials from a full name', () => {
    expect(initials('Aarav Sharma')).toBe('AS')
    expect(initials('Diya')).toBe('D')
    expect(initials('  ')).toBe('')
  })

  it('truncates long text without cutting mid-word', () => {
    expect(truncate('a short description')).toBe('a short description')
    const result = truncate('this is a very long description that must be shortened', 20)
    expect(result.endsWith('…')).toBe(true)
    expect(result.length).toBeLessThanOrEqual(21)
  })
})
