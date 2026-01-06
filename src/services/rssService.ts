import Parser from 'rss-parser'

const DEFAULT_HEADERS = {
  accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8',
}

const parser = new Parser()

export interface RssItem {
  title: string
  link: string
  guid: string
  pubDate: string
  description: string
  categories: string[]
}

export interface RssFeed {
  title: string
  link: string
  description: string
  language: string
  lastBuildDate: string
  items: RssItem[]
}

class RSSService {
  private async fetchRssFeed(url: string): Promise<string> {
    const response = await fetch(url, { headers: DEFAULT_HEADERS })

    if (!response.ok) {
      throw new Error(`RSS 请求失败: ${response.status} ${response.statusText}`)
    }

    return await response.text()
  }

  private async parseRssXml(xml: string): Promise<RssFeed> {
    const feed = await parser.parseString(xml)

    return {
      title: feed.title ?? '',
      link: feed.link ?? '',
      description: feed.description ?? '',
      language: feed['language'] ?? '',
      lastBuildDate: feed['lastBuildDate'] ?? '',
      items: (feed.items ?? []).map(item => ({
        title: item.title ?? '',
        link: item.link ?? '',
        guid: item.guid ?? '',
        pubDate: item.pubDate ?? '',
        description: item.contentSnippet ?? item.content ?? '',
        categories: item.categories ?? [],
      })),
    }
  }

  async fetchAndParseRss(url: string): Promise<RssFeed> {
    const raw = await this.fetchRssFeed(url)
    return await this.parseRssXml(raw)
  }
}

export const RssService = new RSSService()
