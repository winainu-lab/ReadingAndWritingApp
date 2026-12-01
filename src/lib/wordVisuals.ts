import { supabase } from './supabase'
import type { WordReviewStatus } from '../types/app'

export function getWordImageUrl(imagePath: string | null | undefined) {
  if (!imagePath) return null
  return supabase.storage.from('word-images').getPublicUrl(imagePath).data.publicUrl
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
