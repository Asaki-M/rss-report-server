import { createVercelKvRestClient } from './vercelKvRestService.js'

const kv = createVercelKvRestClient()

const LATEST_KEY = 'rss:categorized:latest'
const KEY_PREFIX = 'rss:categorized:'

export interface DailyCategorizedCacheValue {
  success: true
  fetchedAt: string
  sources: Array<{ source: string, url: string }>
  size: number
  categorized: unknown
}

function getUtcDateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

class DailyCategorizedCacheService {
  async getLatest(): Promise<DailyCategorizedCacheValue | null> {
    if (!kv) {
      return null
    }

    const latest = await kv.get(LATEST_KEY)
    if (!latest || typeof latest !== 'string') {
      return null
    }

    return await this.getByDate(latest)
  }

  async getByDate(date: string): Promise<DailyCategorizedCacheValue | null> {
    if (!kv) {
      return null
    }
    if (!isValidDateString(date)) {
      return null
    }

    const raw = await kv.get(`${KEY_PREFIX}${date}`)
    if (!raw) {
      return null
    }

    try {
      return JSON.parse(raw) as DailyCategorizedCacheValue
    }
    catch {
      return null
    }
  }

  async setForDate(value: DailyCategorizedCacheValue, date?: string): Promise<{ date: string }> {
    if (!kv) {
      return { date: date && isValidDateString(date) ? date : getUtcDateString(new Date(value.fetchedAt)) }
    }

    const resolvedDate = date && isValidDateString(date) ? date : getUtcDateString(new Date(value.fetchedAt))
    const key = `${KEY_PREFIX}${resolvedDate}`

    // keep ~60 days
    await kv.set(key, JSON.stringify(value), { exSeconds: 60 * 24 * 60 * 60 })
    await kv.set(LATEST_KEY, resolvedDate, { exSeconds: 60 * 24 * 60 * 60 })

    return { date: resolvedDate }
  }
}

export const DailyCategorizedCache = new DailyCategorizedCacheService()

