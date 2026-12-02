import { supabase } from './supabase'
import type { WordReviewStatus } from '../types/app'

export function getWordImageUrl(imagePath: string | null | undefined) {
  if (!imagePath) return null
  return supabase.storage.from('word-images').getPublicUrl(imagePath).data.publicUrl
}

export function wordAudioKey(text: string) {
  const bytes = new TextEncoder().encode(text.trim())
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i]
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= bytes[i]
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
}

export const REVIEW_STATUS_LABELS: Record<WordReviewStatus, string> = {
  approved: 'ตรวจทานแล้ว',
  pending: 'รอตรวจทาน',
  needs_fix: 'ต้องแก้ไข',
}

export const QUICK_WORD_EMOJIS = [
  '🐶', '🐱', '🐦', '🐟', '🐸', '🐢', '🐘', '🐴', '🐮', '🐷', '🐔', '🦆',
  '🍚', '🥚', '🥛', '🍌', '🍊', '🥭', '🍉', '🍎', '🥬', '🧁',
  '☀️', '🌙', '⭐', '☁️', '🌧️', '🌈', '🌳', '🌸', '🌊', '⛰️',
  '🏠', '🏫', '🚗', '🚂', '⛵', '✈️', '📖', '✏️', '🎒', '⚽', '🔔', '🎁',
]
