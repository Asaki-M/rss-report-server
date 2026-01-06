import Parser from 'rss-parser'

const DEFAULT_HEADERS = {
  accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8',
}

const parser = new Parser()

export interface RssItem {
  title: string | null
  link: string | null
  guid: string | null
  pubDate: string | null
  description: string | null
  categories: string[]
}

export interface RssFeed {
  title: string | null
  link: string | null
  description: string | null
  language: string | null
  lastBuildDate: string | null
  items: RssItem[]
}

export async function fetchRssFeed(url: string): Promise<string> {
  const response = await fetch(url, { headers: DEFAULT_HEADERS })

  if (!response.ok) {
    throw new Error(`RSS 请求失败: ${response.status} ${response.statusText}`)
  }

  return await response.text()
}

export async function parseRssXml(xml: string): Promise<RssFeed> {
  const feed = await parser.parseString(xml)

  return {
    title: feed.title ?? null,
    link: feed.link ?? null,
    description: feed.description ?? null,
    language: feed['language'] ?? null,
    lastBuildDate: feed['lastBuildDate'] ?? null,
    items: (feed.items ?? []).map(item => ({
      title: item.title ?? null,
      link: item.link ?? null,
      guid: item.guid ?? null,
      pubDate: item.pubDate ?? null,
      description: item.contentSnippet ?? item.content ?? null,
      categories: item.categories ?? [],
    })),
  }
}
