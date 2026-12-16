import type { Option } from '@nexo/agent'
import { OptionChip } from '@/components/ui/option-chip'

interface QuickOptionsProps {
  question: string | null
  options: readonly Option[]
  chosen: string | null
  disabled: boolean
  onChoose: (option: Option) => void
}

/** Question with one-click answers under an agent message; the chosen answer stays highlighted. */
export function QuickOptions({ question, options, chosen, disabled, onChoose }: QuickOptionsProps) {
  return (
    <>
      {question && <p className="font-semibold">{question}</p>}
      <div role="group" aria-label={question ?? 'Opções'} className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <OptionChip
            key={option.id}
            selected={chosen === option.id}
            disabled={disabled}
            onClick={() => {
              onChoose(option)
            }}
          >
            {option.label}
          </OptionChip>
        ))}
      </div>
    </>
  )
}
