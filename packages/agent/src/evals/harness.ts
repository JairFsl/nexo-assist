import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { MastraModelConfig } from '@mastra/core/llm'
import type { Employee } from '@nexo/domain'
import { seedEmployees } from '@nexo/domain/seed'
import { createTicketsClient } from '@nexo/tickets-client'
import {
  createTestService,
  NO_CHAOS,
  NOW,
  TEST_TOKEN,
  type ChaosOptions,
} from '@nexo/tickets-service/testing'
import { createNexoAgent, type AgentModelOptions } from '../agent'
import { createAssistant, type UsageLimits } from '../assistant'
import { openDatabase } from '../db/client'
import { createConversationStore } from '../store'

export { NOW }

const isModelOptions = (value: MastraModelConfig | AgentModelOptions): value is AgentModelOptions =>
  typeof value === 'object' && 'primary' in value

/** A full assistant over a seeded in-process ticket service and a throwaway conversations database. */
const UNLIMITED: UsageLimits = {
  modelTurnsPerDay: 100_000,
  messagesPerMinute: 1000,
  clientTurnsPerHour: 100_000,
}

export async function createHarness(
  models: MastraModelConfig | AgentModelOptions,
  chaos: Partial<ChaosOptions> = {},
  limits: Partial<UsageLimits> = {},
) {
  const service = await createTestService({ chaos: { ...NO_CHAOS, ...chaos } })
  const dir = mkdtempSync(join(tmpdir(), 'nexo-agent-'))
  const db = await openDatabase(`file:${join(dir, 'app.db')}`)
  const tickets = createTicketsClient({
    baseUrl: 'http://tickets.local',
    token: TEST_TOKEN,
    fetch: async (url, init) => service.app.request(url.href, init),
    sleep: () => Promise.resolve(),
  })
  const clock = () => NOW
  const store = createConversationStore(db, clock)
  const agent = createNexoAgent(isModelOptions(models) ? models : { primary: models })
  const assistant = createAssistant({
    store,
    tickets,
    agent,
    limits: { ...UNLIMITED, ...limits },
    now: clock,
  })
  const employees = new Map(seedEmployees(NOW).map((employee) => [employee.id, employee]))

  return {
    assistant,
    agent,
    store,
    tickets,
    service,
    employee(id: string): Employee {
      const employee = employees.get(id)
      if (!employee) throw new Error(`Funcionário desconhecido: ${id}`)
      return employee
    },
    close() {
      db.$client.close()
      service.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

export type Harness = Awaited<ReturnType<typeof createHarness>>
