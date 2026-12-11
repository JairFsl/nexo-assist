'use client'

import {
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  Bot,
  CircleCheckBig,
  EllipsisVertical,
  Eye,
  EyeOff,
  Headset,
  LockKeyhole,
  Mail,
  RotateCcwKey,
  Search,
  X,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NexoMark } from '@/components/brand/nexo-mark'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { CountBadge } from '@/components/ui/count-badge'
import { FilterChip } from '@/components/ui/filter-chip'
import { IconButton } from '@/components/ui/icon-button'
import { Kbd } from '@/components/ui/kbd'
import { OptionChip } from '@/components/ui/option-chip'
import { Pill } from '@/components/ui/pill'
import { StatusDot } from '@/components/ui/status-dot'
import { SystemDivider } from '@/components/ui/system-divider'
import { Tag } from '@/components/ui/tag'
import { TextField } from '@/components/ui/text-field'

const AFFECTED_OPTIONS = ['Só eu', 'Minha equipe', 'Toda a empresa', 'Não sei']
const FILTERS = [
  { label: 'Todas' },
  { label: 'Para você', count: 3 },
  { label: 'Com o agent', count: 9 },
  { label: 'Minhas', count: 1 },
]
const PEOPLE = [
  { name: 'Ana Souza', tone: 'blue' },
  { name: 'Carla Mendes', tone: 'orange' },
  { name: 'Bruno Tavares', tone: 'violet' },
  { name: 'Diego Ramos', tone: 'green' },
  { name: 'Elisa Prado', tone: 'rose' },
  { name: 'Fábio Nunes', tone: 'slate' },
  { name: 'Gabriela Rocha', tone: 'amber' },
] as const

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-rule pt-6">
      <h2 className="text-label font-semibold tracking-wide text-ink-3 uppercase">{title}</h2>
      <div className="flex flex-wrap items-center gap-4">{children}</div>
    </section>
  )
}

export function UiPreview() {
  const [affected, setAffected] = useState('Só eu')
  const [filter, setFilter] = useState('Para você')
  const [showPassword, setShowPassword] = useState(false)

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-8 py-12">
      <header className="flex items-center gap-2.5">
        <NexoMark size={20} className="text-nexo-mark" />
        <h1 className="text-brand font-bold tracking-[-0.2px]">Nexo Assist · componentes</h1>
      </header>

      <Section title="Tipografia">
        <p className="font-display text-display tracking-[-0.8px]">Entrar</p>
        <p className="text-body">Corpo 14,5</p>
        <p className="text-ui text-ink-2">Interface 13,5</p>
        <p className="text-label text-ink-3">Rótulo 12,5</p>
      </Section>

      <Section title="Botões">
        <Button trailingIcon={ArrowRight} size="lg" className="w-[380px]">
          Entrar
        </Button>
        <Button className="gap-2 pr-2.5">
          Confirmar <Kbd>⌘↵</Kbd>
        </Button>
        <Button variant="secondary" className="bg-paper text-ink">
          Editar
        </Button>
        <Button variant="ghost">Cancelar</Button>
        <Button size="sm" leadingIcon={ArrowUp} className="rounded-md pl-3">
          Enviar
        </Button>
        <Button variant="secondary" leadingIcon={Bot}>
          Devolver ao agent
        </Button>
        <Button leadingIcon={Headset} iconSize={16} className="pr-4 pl-3.5">
          Assumir atendimento
        </Button>
        <Button variant="secondary" size="sm" leadingIcon={Bot} className="shadow-none">
          Devolver ao agent
        </Button>
        <Button variant="danger" size="sm" leadingIcon={CircleCheckBig}>
          Encerrar atendimento
        </Button>
        <Button variant="secondary" leadingIcon={RotateCcwKey}>
          Redefinir senha
        </Button>
        <Button loading>Carregando</Button>
        <Button disabled>Desabilitado</Button>
        <IconButton icon={Search} label="Pesquisar" />
        <IconButton icon={EllipsisVertical} label="Mais opções" />
        <IconButton icon={X} label="Fechar" />
      </Section>

      <Section title="Campos">
        <div className="flex w-[380px] flex-col gap-[18px]">
          <TextField
            label="E-mail corporativo"
            icon={Mail}
            type="email"
            placeholder="nome@nexo.com.br"
            defaultValue="ana.souza@nexo.com.br"
          />
          <TextField
            label="Senha"
            icon={LockKeyhole}
            type={showPassword ? 'text' : 'password'}
            defaultValue="qualquer-senha"
            labelAction={
              <a href="#senha" className="text-ui font-medium text-primary-text">
                Esqueci minha senha
              </a>
            }
            trailing={
              <IconButton
                icon={showPassword ? EyeOff : Eye}
                label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                iconSize={16}
                className="size-[30px] rounded-md text-ink-3"
                onClick={() => {
                  setShowPassword((value) => !value)
                }}
              />
            }
          />
          <TextField label="Com erro" icon={Mail} error="E-mail não encontrado na Nexo." />
          <Checkbox label="Manter conectado neste computador" defaultChecked />
        </div>
      </Section>

      <Section title="Status">
        <Pill tone="success">Assistente online</Pill>
        <Pill tone="success" className="gap-1.5">
          Disponível
        </Pill>
        <Pill tone="warning" icon={Bot}>
          Aguardando atendente
        </Pill>
        <span className="inline-flex items-center gap-1.5 text-label font-medium text-warning-text">
          <StatusDot tone="warning" /> Aguardando confirmação
        </span>
        <span className="inline-flex items-center gap-1.5 text-label text-ink-3">
          <StatusDot tone="primary" /> Em andamento
        </span>
        <span className="inline-flex items-center gap-1.5 text-label text-ink-3">
          <StatusDot tone="success" /> Aprovado
        </span>
        <span className="inline-flex items-center gap-1.5 text-label text-ink-3">
          <StatusDot tone="neutral" /> Resolvida pelo agent
        </span>
        <span className="inline-flex items-center gap-1.5 text-body font-medium">
          <StatusDot tone="neutral-strong" /> Média
        </span>
        <span className="inline-flex items-center gap-1.5 text-label text-ink-3">
          <StatusDot tone="neutral-soft" size={7} /> Resolvido em 02 set
        </span>
        <Tag tone="primary">IA</Tag>
        <Tag tone="success">Suporte N2</Tag>
        <CountBadge count={2} label="2 mensagens não lidas" />
        <CountBadge count={5} size="sm" label="5 conversas pendentes" />
      </Section>

      <Section title="Opções rápidas">
        {AFFECTED_OPTIONS.map((option) => (
          <OptionChip
            key={option}
            selected={affected === option}
            onClick={() => {
              setAffected(option)
            }}
          >
            {option}
          </OptionChip>
        ))}
      </Section>

      <Section title="Filtros">
        {FILTERS.map(({ label, count }) => (
          <FilterChip
            key={label}
            label={label}
            count={count}
            active={filter === label}
            onClick={() => {
              setFilter(label)
            }}
          />
        ))}
      </Section>

      <Section title="Avatares">
        <Avatar name="Ana Souza" size="sm" tone="brand" />
        <Avatar name="Rafael Lima" size="md" tone="brand" online ringClassName="ring-desk" />
        <Avatar name="Ana Souza" size="lg" tone="blue" />
        {PEOPLE.map((person) => (
          <Avatar key={person.name} name={person.name} size="xl" tone={person.tone} online />
        ))}
      </Section>

      <Section title="Superfícies">
        <Card className="w-[600px] p-[18px]">
          <p className="text-label text-ink-3">Novo chamado · Rascunho D-381</p>
          <p className="mt-1.5 text-lg leading-[1.25] font-semibold tracking-[-0.2px]">
            VPN não conecta no notebook — erro 809
          </p>
        </Card>
        <div className="w-[600px] rounded-xl bg-canvas p-6">
          <SystemDivider icon={ArrowRightLeft}>Transferida para Suporte N2 · 10:05</SystemDivider>
        </div>
      </Section>
    </main>
  )
}
