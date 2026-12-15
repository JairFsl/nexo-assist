interface Price {
  input: number
  output: number
}

const USD_PER_MILLION_TOKENS: Readonly<Record<string, Price>> = {
  'gemini-3.5-flash': { input: 1.5, output: 9 },
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
}

const PRICED_MODELS = Object.keys(USD_PER_MILLION_TOKENS).sort((a, b) => b.length - a.length)

/** Estimated cost of a turn at the provider's paid rates; null for models without a known price. */
export function estimateCostUsd(
  modelId: string | null,
  inputTokens: number,
  outputTokens: number,
): number | null {
  const name = modelId?.replace(/^.*\//, '')
  const priced = name ? PRICED_MODELS.find((model) => name.startsWith(model)) : undefined
  const price = priced ? USD_PER_MILLION_TOKENS[priced] : undefined
  if (!price) return null
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000
}
