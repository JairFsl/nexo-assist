'use server'

import { formatTime } from '@nexo/domain'
import { requireEmployee } from './auth'

/** Simulates sending the network password reset link; returns the desk time it was sent. */
export async function requestPasswordReset(): Promise<string> {
  await requireEmployee()
  return formatTime(new Date())
}
