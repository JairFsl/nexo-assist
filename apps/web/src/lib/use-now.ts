'use client'

import { useEffect, useState } from 'react'

const TICK_MS = 30_000

/** Current time for relative labels: starts at the server's render time, so hydration matches, then ticks. */
export function useNow(serverNow: string): Date {
  const [now, setNow] = useState(() => new Date(serverNow))
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date())
    }, TICK_MS)
    return () => {
      clearInterval(timer)
    }
  }, [])
  return now
}
