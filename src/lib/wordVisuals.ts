import { supabase } from './supabase'
import type { WordReviewStatus } from '../types/app'

export const STATIC_WORD_IMAGE_KEYS = new Set([
  '7a4e42f297a051f4', // กา
  'a12de3013f7921f3', // ปู
  'befd6755b4b154f7', // ปลา
  'a24e81ea25bb4bfc', // กบ
  '5e204a8140bf8523', // หมา
  'adbed855d043e5e3', // แมว
  '6d3f89626a7f7cec', // ช้าง
  '7ea18ac0141d0fae', // ม้า
  'b0e0c00240d19fd4', // ไก่
  'e7b824efb017f4bd', // เป็ด
  '77290a5e415e7d30', // วัว
  '82d191570171f64d', // นก
  '49b30f05fb72aa6f', // งู
  '408dda18c97f2c32', // เต่า
  '53203930974cfc36', // หมู
  '5aa55b9c4fceb522', // เสือ
  '69e0cab1fa21b7b7', // ลิง
  'fac3990148d01e93', // ผีเสื้อ
  'edf2b09a27a09da4', // ข้าว
  '48e157c19d67df97', // ไข่
  '99fd8d37c8bcedf5', // ขนม
  '3244b438239d384e', // ส้ม
  '78aa95cadb1f44a0', // มะม่วง
  '7e50b1c70e360919', // แตงโม
  '131d1377fee50225', // มะละกอ
  'e6635cf0f20c8532', // มะพร้าว
  '444da8a730cb2a41', // ขนุน
  'cb30c38cd3273506', // ดาว
  '404376b1874531af', // เมฆ
  '7cf9341b0c5387f9', // ฝน
  'f6cf7fdf5b4d0411', // ไฟ
  '051b2db5a4baf303', // ต้นไม้
  '012a4c39f69457af', // ดอกไม้
  '33947177d141c239', // ภูเขา
  'f3f591355786b923', // ดอกบัว
  '46953614ecec6496', // กุหลาบ
  '30549788eedc110e', // บ้าน
  '8596e23e17024c30', // โรงเรียน
  'd36796eabd3d1a54', // รถไฟ
  '2c02127fdc396a5d', // เรือ
  '10d3bf60945508fa', // สมุด
  '8fa03a85f399a3db', // ดินสอ
  '872eb31b48d3d61d', // กระเป๋า
  'af8f5d115fe30ea3', // กุญแจ
  'c3459661cce9c127', // จักรยาน
])

export function getWordImageUrl(imagePath: string | null | undefined) {
  if (!imagePath) return null
  return supabase.storage.from('word-images').getPublicUrl(imagePath).data.publicUrl
}

export function resolveWordImageUrl(word: { image_path?: string | null; normalized_text?: string | null; display_text: string }) {
  const uploaded = getWordImageUrl(word.image_path)
  if (uploaded) return uploaded
  const key = wordAudioKey(word.normalized_text || word.display_text)
  if (STATIC_WORD_IMAGE_KEYS.has(key)) return `/word-images/${key}.webp`
  return null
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
