import type { RssFeed } from './rssService.js'

import { OpenRouter } from '@openrouter/sdk'
import config from '../config/index.js'
import { createLogger } from '../utils/logger.js'

const logger = createLogger('OpenRouterService')

export const CATEGORY_NAMES = [
  'Frontend',
  'Backend',
  'AI',
  'Security',
  'Tooling',
  'News',
  'Other',
] as const

type CategoryName = typeof CATEGORY_NAMES[number]

interface CategorizedItem {
  title: string
  link: string
  guid: string
  pubDate: string
  description: string
  categories: string[]
}

type CategorizedResult = Record<CategoryName, CategorizedItem[]>

interface CategorizedItemRef {
  title: string
  link: string
  guid: string
}

class OpenRouterService {
  private openRouter: OpenRouter

  constructor() {
    this.openRouter = new OpenRouter({
      apiKey: config.openRouterKey,
    })
  }

  private buildCategorizeFeedPrompt(feed: RssFeed): string {
    const payload = {
      feed: {
        title: feed.title,
        link: feed.link,
        description: feed.description,
        language: feed.language,
        lastBuildDate: feed.lastBuildDate,
      },
      items: feed.items.map(item => ({
        title: item.title,
        link: item.link,
        guid: item.guid,
        pubDate: item.pubDate,
        description: item.description.slice(0, 800),
        categories: item.categories,
      })),
    }

    return [
      'You are a careful content curator. The input is structured RSS JSON; do not parse XML.',
      `Classify items into exactly these categories: ${CATEGORY_NAMES.join(', ')}.`,
      'Rules:',
      '- Filter out items with empty title or link, ads, job posts, or event registrations.',
      '- Deduplicate by link or guid (keep the most recent by pubDate if needed).',
      '- Each item must appear in exactly one category; if unsure, use Other.',
      '- Output JSON only with all category keys.',
      '- Output item format: { "title": string, "link": string, "guid": string }.',
      '- Use the exact link/guid from the input items; do not invent new ones.',
      '- Use feed.title as source; if empty, use the host from feed.link.',
      'Input JSON:',
      JSON.stringify(payload),
    ].join('\n')
  }

  async categorizeRssFeed(feed: RssFeed): Promise<CategorizedResult> {
    const prompt = this.buildCategorizeFeedPrompt(feed)
    const completion = await this.openRouter.chat.send({
      model: 'openai/gpt-oss-120b:free',
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      stream: false,
    })
    const messageContent = completion.choices[0]?.message.content
    if (!messageContent) {
      return this.createEmptyCategorizedResult()
    }

    const parsedContent = this.parseModelJson(String(messageContent))
    if (!parsedContent) {
      logger.error('OpenRouterService: categorizeRssFeed: invalid JSON')
      return this.createEmptyCategorizedResult()
    }

    return this.enrichCategorizedContent(parsedContent, feed)
  }

  private parseModelJson(text: string): unknown | null {
    const trimmed = text.trim()
    if (!trimmed) {
      return null
    }

    try {
      return JSON.parse(trimmed)
    }
    catch {
      // continue
    }

    const unfenced = this.stripCodeFences(trimmed)

    const firstBrace = unfenced.indexOf('{')
    const lastBrace = unfenced.lastIndexOf('}')
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      return null
    }

    const sliced = unfenced.slice(firstBrace, lastBrace + 1)
    try {
      return JSON.parse(sliced)
    }
    catch {
      return null
    }
  }

  private stripCodeFences(text: string): string {
    const firstFence = text.indexOf('```')
    if (firstFence === -1) {
      return text.trim()
    }

    const startContent = text.indexOf('\n', firstFence + 3)
    if (startContent === -1) {
      return text.trim()
    }

    const endFence = text.indexOf('```', startContent + 1)
    if (endFence === -1) {
      return text.trim()
    }

    return text.slice(startContent + 1, endFence).trim()
  }

  private enrichCategorizedContent(parsed: unknown, feed: RssFeed): CategorizedResult {
    const result = this.createEmptyCategorizedResult()
    if (!parsed || typeof parsed !== 'object') {
      return result
    }

    const itemsByLink = new Map<string, RssFeed['items'][number]>()
    const itemsByGuid = new Map<string, RssFeed['items'][number]>()
    const itemsByTitle = new Map<string, RssFeed['items'][number]>()
    for (const item of feed.items) {
      const linkKey = item.link.trim()
      if (linkKey && !itemsByLink.has(linkKey)) {
        itemsByLink.set(linkKey, item)
      }

      const guidKey = item.guid.trim()
      if (guidKey && !itemsByGuid.has(guidKey)) {
        itemsByGuid.set(guidKey, item)
      }

      const key = this.normalizeTitle(item.title)
      if (!key) {
        continue
      }
      if (!itemsByTitle.has(key)) {
        itemsByTitle.set(key, item)
      }
    }

    for (const category of CATEGORY_NAMES) {
      const rawItems = (parsed as Record<string, unknown>)[category]
      if (!Array.isArray(rawItems)) {
        continue
      }

      for (const rawItem of rawItems) {
        const itemRef = this.extractItemRef(rawItem)
        const title = itemRef.title
        if (!title) {
          continue
        }

        const matched = (
          (itemRef.link ? itemsByLink.get(itemRef.link) : undefined)
          ?? (itemRef.guid ? itemsByGuid.get(itemRef.guid) : undefined)
          ?? itemsByTitle.get(this.normalizeTitle(title))
        )
        result[category].push({
          title: matched?.title ?? title,
          link: matched?.link ?? itemRef.link,
          guid: matched?.guid ?? '',
          pubDate: matched?.pubDate ?? '',
          description: matched?.description ?? '',
          categories: matched?.categories ?? [],
        })
      }
    }

    return result
  }

  private extractItemRef(rawItem: unknown): CategorizedItemRef {
    if (typeof rawItem === 'string') {
      return { title: rawItem.trim(), link: '', guid: '' }
    }

    if (!rawItem || typeof rawItem !== 'object') {
      return { title: '', link: '', guid: '' }
    }

    const record = rawItem as Record<string, unknown>
    const title = typeof record['title'] === 'string' ? record['title'].trim() : ''
    const link = typeof record['link'] === 'string' ? record['link'].trim() : ''
    const guid = typeof record['guid'] === 'string' ? record['guid'].trim() : ''
    return { title, link, guid }
  }

  private normalizeTitle(title: string): string {
    return title.trim().toLowerCase()
  }

  private createEmptyCategorizedResult(): CategorizedResult {
    return {
      Frontend: [],
      Backend: [],
      AI: [],
      Security: [],
      Tooling: [],
      News: [],
      Other: [],
    }
  }
}

export const openRouterService = new OpenRouterService()
