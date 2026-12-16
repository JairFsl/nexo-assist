import type { MastraModelConfig } from '@mastra/core/llm'

export type ToolCall = readonly [tool: string, input: unknown]
export type ScriptedStep = readonly ToolCall[] | string | Error

const usage = { inputTokens: 100, outputTokens: 20, totalTokens: 120 }

function partsOf(step: readonly ToolCall[] | string) {
  if (typeof step === 'string') {
    return [
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: step },
      { type: 'text-end', id: 't' },
      { type: 'finish', finishReason: 'stop', usage },
    ] as const
  }
  return [
    ...step.map(([toolName, input], index) => ({
      type: 'tool-call' as const,
      toolCallId: `call-${String(index)}-${toolName}`,
      toolName,
      input: JSON.stringify(input),
    })),
    { type: 'finish', finishReason: 'tool-calls', usage } as const,
  ]
}

/** A model that replays scripted steps (tool calls, a final text or a provider failure) and counts its calls. */
export function scriptedModel(script: readonly ScriptedStep[]) {
  const queue = [...script]
  let calls = 0
  const next = () => {
    calls++
    const step = queue.shift()
    if (step === undefined) return Promise.reject(new Error('script ended'))
    if (step instanceof Error) return Promise.reject(step)
    const parts = [{ type: 'stream-start', warnings: [] } as const, ...partsOf(step)]
    return Promise.resolve({
      stream: new ReadableStream({
        start(controller) {
          for (const part of parts) controller.enqueue(part)
          controller.close()
        },
      }),
    })
  }
  const model: MastraModelConfig = {
    specificationVersion: 'v2',
    provider: 'google',
    modelId: 'gemini-3.5-flash-lite',
    supportedUrls: {},
    doGenerate: next,
    doStream: next,
  }
  return { model, calls: () => calls }
}

export const understood = (
  intencao: string,
  certeza: 'alta' | 'media' | 'baixa' = 'alta',
): ToolCall => [
  'registrar_entendimento',
  { intencao, entendimento: `entendeu ${intencao}`, certeza, justificativa: 'teste' },
]
