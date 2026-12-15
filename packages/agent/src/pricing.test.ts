import { describe, expect, it } from 'vitest'
import { estimateCostUsd } from './pricing'

describe('estimateCostUsd', () => {
  it('prices by the longest known model name', () => {
    expect(estimateCostUsd('google/gemini-3.5-flash-lite', 1_000_000, 0)).toBe(0.3)
    expect(estimateCostUsd('gemini-3.5-flash-lite-preview-12', 0, 1_000_000)).toBe(2.5)
    expect(estimateCostUsd('gemini-3.5-flash', 1_000_000, 0)).toBe(1.5)
  })

  it('returns null for unknown models', () => {
    expect(estimateCostUsd('groq/llama-3.3-70b-versatile', 10, 10)).toBeNull()
    expect(estimateCostUsd(null, 10, 10)).toBeNull()
  })
})
