import type { TicketConflictCode } from '@nexo/domain'

/** The ticket service did not answer after every retry; tell the user and try again later. */
export class TicketServiceUnavailableError extends Error {
  constructor(
    readonly attempts: number,
    options?: ErrorOptions,
  ) {
    super(`Serviço de chamados indisponível após ${attempts} tentativas`, options)
    this.name = 'TicketServiceUnavailableError'
  }
}

/** The ticket does not exist or belongs to another employee (the service does not tell which). */
export class TicketNotFoundError extends Error {
  constructor(readonly ticketId: string) {
    super(`Chamado ${ticketId} não encontrado`)
    this.name = 'TicketNotFoundError'
  }
}

/** A business rule refused the change, e.g. updating a resolved ticket or reopening after 7 days. */
export class TicketConflictError extends Error {
  constructor(
    readonly ticketId: string,
    readonly code: TicketConflictCode,
  ) {
    super(`Chamado ${ticketId}: ${code}`)
    this.name = 'TicketConflictError'
  }
}

/** The service answered with a body outside the expected contract. */
export class TicketResponseError extends Error {
  constructor(
    readonly status: number,
    cause: unknown,
  ) {
    super(`Resposta fora do contrato do serviço de chamados (HTTP ${status})`, { cause })
    this.name = 'TicketResponseError'
  }
}

/** The request was rejected as invalid; retrying it unchanged will not help. */
export class TicketRequestError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`Requisição recusada pelo serviço de chamados (HTTP ${status})`)
    this.name = 'TicketRequestError'
  }
}
