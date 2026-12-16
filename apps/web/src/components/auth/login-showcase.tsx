import { NexoMark } from '@/components/brand/nexo-mark'
import { StatusDot } from '@/components/ui/status-dot'
import { cn } from '@/lib/cn'

const STATS = [
  { value: '8 s', label: 'primeira resposta, em média' },
  { value: '72%', label: 'resolvidos sem fila' },
  { value: '6', label: 'analistas online agora', online: true },
]

/** Dark presentation panel of the login screen, with an illustrative conversation. */
export function LoginShowcase() {
  return (
    <section className="flex w-[800px] shrink-0 flex-col justify-between overflow-hidden bg-ink px-16 pt-10 pb-12 text-white">
      <div className="flex items-center gap-2.5">
        <NexoMark size={24} className="text-white" />
        <span className="text-brand font-bold tracking-[-0.2px]">Nexo Assist</span>
      </div>

      <div className="flex flex-col gap-9">
        <div className="flex flex-col gap-[18px]">
          <p className="text-ui font-medium text-white/55">Service desk de TI da Nexo</p>
          <p className="font-display text-display-lg leading-[1.04] tracking-[-1.2px]">
            Seu problema de TI, resolvido em uma conversa.
          </p>
          <p className="w-[520px] text-base leading-[1.55] text-white/65">
            Descreva o que está acontecendo. O assistente consulta seus chamados, busca na central
            de ajuda e chama um analista quando precisa.
          </p>
        </div>

        <div className="pl-24" aria-hidden="true">
          <div className="flex w-[500px] flex-col gap-2.5 rounded-2xl bg-white/4 p-[18px] outline -outline-offset-1 outline-white/8">
            <div className="flex justify-end">
              <p className="rounded-[12px_12px_4px_12px] bg-paper px-3.5 py-[9px] text-ui text-ink">
                Meu notebook não conecta na VPN. Erro 809.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <p className="flex items-center gap-1.5 text-label">
                <span className="font-semibold text-white/80">Nexo Assist</span>
                <span className="text-white/60">consultou seus chamados · criou um chamado</span>
              </p>
              <p className="w-[380px] rounded-[4px_12px_12px_12px] bg-white/8 px-3.5 py-2.5 text-ui leading-normal">
                Pronto: abri o chamado com prioridade alta. Um analista fala com você em até 4 h
                úteis.
              </p>
              <p className="flex items-center gap-2 self-start rounded-xl bg-paper px-3 py-[7px] text-label">
                <StatusDot tone="warning" size={7} />
                <span className="font-semibold text-ink">INC-20517</span>
                <span className="text-ink-3">Rede e VPN · Alta · em até 4 h</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-3 border-t border-white/10 pt-6">
        {STATS.map((stat, index) => (
          <div
            key={stat.label}
            className={cn(
              'flex flex-col-reverse gap-1.5',
              index > 0 && 'border-l border-white/10 pl-6',
            )}
          >
            <dt className="text-ui text-white/55">{stat.label}</dt>
            <dd className="flex items-center gap-2 font-display text-display-sm tracking-[-0.6px]">
              {stat.value}
              {stat.online && <StatusDot tone="success" size={8} />}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
