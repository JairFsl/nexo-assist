'use client'

import type { Draft, DraftEdit } from '@nexo/agent'
import { formatDate, formatDateTime, formatTime } from '@nexo/domain/format'
import { CATEGORY_LABELS, PRIORITY_LABELS } from '@nexo/domain/labels'
import { useState, type SubmitEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Kbd } from '@/components/ui/kbd'
import { StatusDot, type StatusTone } from '@/components/ui/status-dot'
import { IMPACT_LABELS, PRIORITY_TONES } from '@/lib/ticket-display'
import { CardField, CardFields, CardHeading } from './card-parts'

const STATUS: Readonly<Record<Draft['status'], { tone: StatusTone; label: string }>> = {
  pendente: { tone: 'warning', label: 'Aguardando confirmação' },
  confirmado: { tone: 'success', label: 'Confirmado' },
  cancelado: { tone: 'neutral', label: 'Cancelado' },
  substituido: { tone: 'neutral', label: 'Substituído' },
  expirado: { tone: 'neutral', label: 'Expirado' },
}

function describe({ payload }: Draft) {
  if (payload.kind === 'create') {
    return {
      kind: 'Novo chamado',
      title: payload.ticket.title,
      text: payload.ticket.description,
      textLabel: 'Descrição',
    }
  }
  return {
    kind:
      payload.kind === 'update'
        ? `Complemento · ${payload.ticketId}`
        : `Reabertura · ${payload.ticketId}`,
    title: payload.ticketTitle,
    text: payload.kind === 'update' ? payload.message : payload.reason,
    textLabel: payload.kind === 'update' ? 'Informação nova' : 'Motivo',
  }
}

function dueLabel(dueAt: string, now: Date) {
  const due = new Date(dueAt)
  return formatDate(due) === formatDate(now) ? formatTime(due) : formatDateTime(due)
}

interface DraftCardProps {
  draft: Draft
  active: boolean
  busy: boolean
  now: Date
  onConfirm: () => void
  onCancel: () => void
  onEdit: (edit: DraftEdit) => Promise<boolean>
}

/** Draft the employee checks before anything is created or changed: Confirmar (⌘↵), Editar inline, Cancelar. */
export function DraftCard({
  draft,
  active,
  busy,
  now,
  onConfirm,
  onCancel,
  onEdit,
}: DraftCardProps) {
  const [editing, setEditing] = useState(false)
  const { payload } = draft
  const { kind, title, text, textLabel } = describe(draft)
  const status =
    draft.status === 'confirmado' && draft.resultTicketId
      ? { tone: 'success' as const, label: `Confirmado · ${draft.resultTicketId}` }
      : STATUS[draft.status]

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => {
      const value = form.get(name)
      return typeof value === 'string' ? value.trim() : ''
    }
    const nextTitle = field('title')
    const nextText = field('text')
    const saved = await onEdit({
      ...(payload.kind === 'create' && nextTitle !== title && { title: nextTitle }),
      ...(nextText !== text && { text: nextText }),
    })
    if (saved) setEditing(false)
  }

  return (
    <Card role="group" aria-label={`Rascunho ${draft.label}`}>
      {editing ? (
        <form
          data-draft-editing
          onSubmit={(event) => {
            void save(event)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              event.currentTarget.requestSubmit()
            }
          }}
          className="flex flex-col gap-3 px-[18px] pt-4 pb-4"
        >
          <p className="text-label font-medium text-ink-3">
            {kind} · Rascunho {draft.label} · editando
          </p>
          {payload.kind === 'create' && (
            <label className="flex flex-col gap-1 text-label text-ink-3">
              Título
              <input
                name="title"
                autoFocus
                defaultValue={title}
                minLength={5}
                maxLength={120}
                required
                className="h-10 rounded-lg px-3 text-body text-ink shadow-input outline -outline-offset-1 outline-stroke focus-visible:outline-2 focus-visible:outline-cta"
              />
            </label>
          )}
          <label className="flex flex-col gap-1 text-label text-ink-3">
            {textLabel}
            <textarea
              name="text"
              autoFocus={payload.kind !== 'create'}
              defaultValue={text}
              minLength={5}
              maxLength={800}
              required
              rows={3}
              className="resize-y rounded-lg px-3 py-2 text-ui leading-normal text-ink shadow-input outline -outline-offset-1 outline-stroke focus-visible:outline-2 focus-visible:outline-cta"
            />
          </label>
          <div className="flex gap-1.5">
            <Button type="submit" loading={busy}>
              Salvar
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setEditing(false)
              }}
            >
              Descartar
            </Button>
          </div>
        </form>
      ) : (
        <>
          <CardHeading
            kind={kind}
            reference={`Rascunho ${draft.label}`}
            status={status}
            title={title}
            description={text}
          />
          {payload.kind === 'create' && (
            <CardFields>
              <CardField label="Categoria">{CATEGORY_LABELS[payload.ticket.category]}</CardField>
              <CardField label="Prioridade">
                <StatusDot tone={PRIORITY_TONES[payload.ticket.priority]} />
                {PRIORITY_LABELS[payload.ticket.priority]}
                <span className="text-ui font-normal text-ink-3">
                  · resposta até {dueLabel(payload.dueAt, now)}
                </span>
              </CardField>
              <CardField label="Afetados">{IMPACT_LABELS[payload.ticket.impact]}</CardField>
            </CardFields>
          )}
        </>
      )}
      {active && !editing && (
        <div className="flex items-center gap-1.5 border-t border-rule bg-desk py-2 pr-3.5 pl-2">
          <Button onClick={onConfirm} loading={busy} className="pr-2.5 pl-3.5">
            Confirmar
            <Kbd>⌘↵</Kbd>
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            className="bg-paper text-ink"
            onClick={() => {
              setEditing(true)
            }}
          >
            Editar
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      )}
    </Card>
  )
}
