'use client'

import { useEffect, useState } from 'react'
import { CountBadge } from '@/components/ui/count-badge'
import { PENDING_EVENT } from '@/lib/console-display'

/** Rail counter of conversations waiting for an analyst, kept current by the console screen. */
export function PendingBadge({ initial }: { initial: number }) {
  const [count, setCount] = useState(initial)

  useEffect(() => {
    const update = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === 'number') setCount(event.detail)
    }
    window.addEventListener(PENDING_EVENT, update)
    return () => {
      window.removeEventListener(PENDING_EVENT, update)
    }
  }, [])

  if (count === 0) return null
  return (
    <CountBadge
      count={count}
      size="sm"
      label={`${String(count)} aguardando atendente`}
      className="absolute top-1 left-6"
    />
  )
}
