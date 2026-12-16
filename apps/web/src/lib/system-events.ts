import { ArrowRightLeft, Bot, CircleCheckBig, Headset, type LucideIcon } from 'lucide-react'

/** Icon of a system event line (transfer, analyst took over, gave back, closed), as in the prototype. */
export function systemEventIcon(text: string): LucideIcon {
  if (text.includes('assumiu')) return Headset
  if (text.includes('devolveu')) return Bot
  if (text.includes('encerrou')) return CircleCheckBig
  return ArrowRightLeft
}
