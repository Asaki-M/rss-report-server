import type { NextFunction, Request, Response } from 'express'

import type { RssFeed } from '../services/rssService.js'

import process from 'node:process'
import { DailyCategorizedCache, OpenRouterService, RssService } from '../services/index.js'

export const GITHUB_BLOG_RSS_URL = 'https://github.blog/feed/'
export const GOOGLE_BLOG_RSS_URL = 'https://blog.google/rss/'
export const MDN_BLOG_RSS_URL = 'http://developer.mozilla.org/en-US/blog/rss.xml'

const DAILY_SIZE = 20

const RSS_SOURCES = [
  { source: 'github-blog', url: GITHUB_BLOG_RSS_URL },
  { source: 'google-blog', url: GOOGLE_BLOG_RSS_URL },
  { source: 'mdn-blog', url: MDN_BLOG_RSS_URL },
]

export async function getCategorizedRss(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const filterRecent24h = parseBoolean(req.query['recent24h'] ?? req.query['filter24h'])
    const cached = await DailyCategorizedCache.getLatest()
    if (!cached) {
      if (process.env['VERCEL'] !== '1') {
        res.status(500).json({
          success: false,
          error: 'KV 未配置，无法读取缓存（本地调试请先配置 KV 或直接调用刷新接口）',
        })
        return
      }

      res.status(503).json({
        success: false,
        error: '缓存尚未生成，请稍后重试',
      })
      return
    }

    const categorized = filterRecent24h ? filterCategorizedInLast24Hours(cached.categorized) : cached.categorized

    res.json({
      ...cached,
      categorized,
    })
  }
  catch (error) {
    next(error)
  }
}

export async function refreshDailyCategorizedRss(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isCronAuthorized(req)) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
      })
      return
    }

    const targetDate = typeof req.query['date'] === 'string' ? req.query['date'] : undefined

    const feeds = await Promise.all(
      RSS_SOURCES.map(async source => ({
        ...source,
        feed: await RssService.fetchAndParseRss(source.url),
      })),
    )

    const aggregatedFeed = buildAggregatedFeed(
      feeds.map(item => item.feed),
      { pageSize: DAILY_SIZE },
    )

    const categorized = await OpenRouterService.categorizeRssFeed(aggregatedFeed)

    const payload = {
      success: true as const,
      fetchedAt: new Date().toISOString(),
      sources: RSS_SOURCES,
      size: DAILY_SIZE,
      categorized,
    }

    const stored = await DailyCategorizedCache.setForDate(payload, targetDate)

    res.json({
      ...payload,
      date: stored.date,
    })
  }
  catch (error) {
    next(error)
  }
}

function buildAggregatedFeed(
  feeds: RssFeed[],
  options?: {
    pageSize?: number
  },
): RssFeed {
  const base = feeds[0] ?? {
    title: '',
    link: '',
    description: '',
    language: '',
    lastBuildDate: '',
    items: [],
  }

  const items = feeds.flatMap(feed => feed.items)
  const sortedItems = items.slice().sort((a, b) => parsePubDate(b.pubDate) - parsePubDate(a.pubDate))
  const limitedItems = typeof options?.pageSize === 'number' ? sortedItems.slice(0, options.pageSize) : sortedItems

  return {
    ...base,
    title: base.title || 'Aggregated RSS',
    items: limitedItems,
  }
}

function parsePubDate(value: string | undefined): number {
  if (!value) {
    return 0
  }

  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}

function parseBoolean(value: unknown): boolean {
  if (Array.isArray(value)) {
    return parseBoolean(value[0])
  }

  if (typeof value === 'boolean') {
    return value
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on'
  }

  return false
}

function isCronAuthorized(req: Request): boolean {
  const secret = process.env['CRON_SECRET']
  if (!secret) {
    return true
  }

  const isVercelCron
    = process.env['VERCEL'] === '1'
    // eslint-disable-next-line style/indent-binary-ops
    && (req.headers['x-vercel-cron'] === '1' || req.headers['x-vercel-cron'] === 'true')

  if (isVercelCron) {
    return true
  }

  const header = req.headers.authorization ?? ''
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim()
    if (token && token === secret) {
      return true
    }
  }

  const querySecret = req.query['secret']
  if (typeof querySecret === 'string' && querySecret === secret) {
    return true
  }

  return false
}

function filterCategorizedInLast24Hours(categorized: unknown): unknown {
  if (!categorized || typeof categorized !== 'object') {
    return categorized
  }

  const now = Date.now()
  const windowStart = now - 24 * 60 * 60 * 1000

  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(categorized as Record<string, unknown>)) {
    if (!Array.isArray(value)) {
      out[key] = value
      continue
    }

    out[key] = value.filter((item) => {
      if (!item || typeof item !== 'object') {
        return false
      }

      const pubDate = (item as Record<string, unknown>)['pubDate']
      if (typeof pubDate !== 'string' || !pubDate) {
        return false
      }

      const parsed = Date.parse(pubDate)
      if (Number.isNaN(parsed)) {
        return false
      }

      return parsed >= windowStart && parsed <= now
    })
  }

  return out
}
