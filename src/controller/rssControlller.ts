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
    const feeds = await Promise.all(
      RSS_SOURCES.map(async source => ({
        ...source,
        feed: await RssService.fetchAndParseRss(source.url),
      })),
    )

    const aggregatedFeed = buildAggregatedFeed(
      feeds.map(item => item.feed),
      filterRecent24h ? filterItemsInLast24Hours : undefined,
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
  filter?: (items: RssFeed['items']) => RssFeed['items'],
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
  const filteredItems = filter ? filter(items) : items

  return {
    ...base,
    title: base.title || 'Aggregated RSS',
    items: filteredItems,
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
