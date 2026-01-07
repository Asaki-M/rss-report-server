import type { NextFunction, Request, Response } from 'express'

import type { RssFeed } from '../services/rssService.js'
import { OpenRouterService, RssService } from '../services/index.js'

export const GITHUB_BLOG_RSS_URL = 'https://github.blog/feed/'
export const GOOGLE_BLOG_RSS_URL = 'https://blog.google/rss/'
export const MDN_BLOG_RSS_URL = 'http://developer.mozilla.org/en-US/blog/rss.xml'

const RSS_SOURCES = [
  { source: 'github-blog', url: GITHUB_BLOG_RSS_URL },
  { source: 'google-blog', url: GOOGLE_BLOG_RSS_URL },
  { source: 'mdn-blog', url: MDN_BLOG_RSS_URL },
]

export async function getCategorizedRss(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const filterRecent24h = parseBoolean(req.query['recent24h'] ?? req.query['filter24h'])
    const pageSize = parsePageSize(req.query['size'])
    const feeds = await Promise.all(
      RSS_SOURCES.map(async source => ({
        ...source,
        feed: await RssService.fetchAndParseRss(source.url),
      })),
    )

    const aggregatedFeedOptions: Parameters<typeof buildAggregatedFeed>[1] = {}
    if (filterRecent24h) {
      aggregatedFeedOptions.filter = filterItemsInLast24Hours
    }
    if (typeof pageSize === 'number') {
      aggregatedFeedOptions.pageSize = pageSize
    }

    const aggregatedFeed = buildAggregatedFeed(
      feeds.map(item => item.feed),
      aggregatedFeedOptions,
    )
    const categorized = await OpenRouterService.categorizeRssFeed(aggregatedFeed)

    res.json({
      success: true,
      fetchedAt: new Date().toISOString(),
      sources: RSS_SOURCES,
      categorized,
    })
  }
  catch (error) {
    next(error)
  }
}

function buildAggregatedFeed(
  feeds: RssFeed[],
  options?: {
    filter?: (items: RssFeed['items']) => RssFeed['items']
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
  const filteredItems = options?.filter ? options.filter(items) : items
  const sortedItems = filteredItems.slice().sort((a, b) => parsePubDate(b.pubDate) - parsePubDate(a.pubDate))
  const limitedItems = typeof options?.pageSize === 'number' ? sortedItems.slice(0, options.pageSize) : sortedItems

  return {
    ...base,
    title: base.title || 'Aggregated RSS',
    items: limitedItems,
  }
}

function filterItemsInLast24Hours(items: RssFeed['items']): RssFeed['items'] {
  const now = Date.now()
  const windowStart = now - 24 * 60 * 60 * 1000

  return items.filter((item) => {
    if (!item.pubDate) {
      return false
    }

    const parsed = Date.parse(item.pubDate)
    if (Number.isNaN(parsed)) {
      return false
    }

    return parsed >= windowStart && parsed <= now
  })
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

function parsePageSize(value: unknown): number | undefined {
  if (Array.isArray(value)) {
    return parsePageSize(value[0])
  }

  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value
  }

  if (typeof value !== 'string') {
    return undefined
  }

  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    return undefined
  }

  return parsed
}
