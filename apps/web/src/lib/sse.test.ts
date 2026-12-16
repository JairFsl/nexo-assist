import { describe, expect, it } from 'vitest'
import { readServerEvents } from './sse'

function streamOf(chunks: string[]) {
  const encoder = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

describe('readServerEvents', () => {
  it('parses events split across chunks and ignores other fields', async () => {
    const events: unknown[] = []
    const body = streamOf([
      'data: {"type":"text","del',
      'ta":"Olá"}\n\n: ping\n\ndata: {"type":"done"}\n\n',
    ])
    for await (const event of readServerEvents(body)) events.push(event)
    expect(events).toEqual([{ type: 'text', delta: 'Olá' }, { type: 'done' }])
  })
})
