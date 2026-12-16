import type { Category, Priority, TicketStatus, TicketType } from './ticket'

export const TICKET_TYPE_LABELS: Readonly<Record<TicketType, string>> = {
  INC: 'Incidente',
  REQ: 'Requisição',
}

export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  acesso: 'Acesso',
  rede_vpn: 'Rede e VPN',
  hardware: 'Hardware',
  software: 'Software',
  email: 'E-mail',
  outros: 'Outros',
}

export const PRIORITY_LABELS: Readonly<Record<Priority, string>> = {
  critica: 'Crítica',
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
}

export const STATUS_LABELS: Readonly<Record<TicketStatus, string>> = {
  aguardando_analista: 'Aguardando analista',
  em_andamento: 'Em andamento',
  aprovado: 'Aprovado',
  resolvido: 'Resolvido',
}
