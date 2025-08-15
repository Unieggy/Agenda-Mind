import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, parseISO, addMinutes, subMinutes } from 'date-fns'
import { zonedTimeToUtc, utcToZonedTime } from 'date-fns-tz'
import CryptoJS from 'crypto-js'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Date utilities
export function formatDateTime(date: string | Date, timezone: string = 'UTC'): string {
  const dateObj = typeof date === 'string' ? parseISO(date) : date
  const zonedDate = utcToZonedTime(dateObj, timezone)
  return format(zonedDate, 'MMM d, yyyy h:mm a')
}

export function formatDate(date: string | Date, timezone: string = 'UTC'): string {
  const dateObj = typeof date === 'string' ? parseISO(date) : date
  const zonedDate = utcToZonedTime(dateObj, timezone)
  return format(zonedDate, 'MMM d, yyyy')
}

export function formatTime(date: string | Date, timezone: string = 'UTC'): string {
  const dateObj = typeof date === 'string' ? parseISO(date) : date
  const zonedDate = utcToZonedTime(dateObj, timezone)
  return format(zonedDate, 'h:mm a')
}

export function toUTC(date: string | Date, timezone: string): string {
  const dateObj = typeof date === 'string' ? parseISO(date) : date
  const utcDate = zonedTimeToUtc(dateObj, timezone)
  return utcDate.toISOString()
}

export function fromUTC(date: string, timezone: string): Date {
  const utcDate = parseISO(date)
  return utcToZonedTime(utcDate, timezone)
}

// Duration utilities
export function parseDuration(duration: string): number {
  // Parse ISO 8601 duration (e.g., "PT2H30M" = 2 hours 30 minutes)
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?/)
  if (!match) return 0
  
  const hours = parseInt(match[1] || '0')
  const minutes = parseInt(match[2] || '0')
  return hours * 60 + minutes
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}

// Encryption utilities
export function encrypt(text: string, secret: string): string {
  return CryptoJS.AES.encrypt(text, secret).toString()
}

export function decrypt(encryptedText: string, secret: string): string {
  const bytes = CryptoJS.AES.decrypt(encryptedText, secret)
  return bytes.toString(CryptoJS.enc.Utf8)
}

// Validation utilities
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

export function generateIdempotencyKey(): string {
  return `key_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

// Work hours utilities
export function isWithinWorkHours(date: Date, workHours: any, timezone: string): boolean {
  const dayOfWeek = format(date, 'EEEE').toLowerCase()
  const time = format(date, 'HH:mm')
  
  const dayHours = workHours[dayOfWeek]
  if (!dayHours) return false
  
  return time >= dayHours.start && time <= dayHours.end
}

// Travel time utilities
export function calculateTravelBuffer(
  previousEventEnd: string,
  nextEventStart: string,
  travelTimeMinutes: number,
  bufferMinutes: number = 15
): boolean {
  const gap = parseISO(nextEventStart).getTime() - parseISO(previousEventEnd).getTime()
  const gapMinutes = gap / (1000 * 60)
  
  return gapMinutes >= (travelTimeMinutes + bufferMinutes)
}

// Default work hours
export const defaultWorkHours = {
  monday: { start: '09:00', end: '17:00' },
  tuesday: { start: '09:00', end: '17:00' },
  wednesday: { start: '09:00', end: '17:00' },
  thursday: { start: '09:00', end: '17:00' },
  friday: { start: '09:00', end: '17:00' },
  saturday: { start: '10:00', end: '16:00' },
  sunday: { start: '10:00', end: '16:00' },
}

export const defaultBuffers = {
  before: 15,
  after: 15,
}
