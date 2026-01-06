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
        description: item.description,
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
      '- Output item format: { "title": string }.',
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
    try {
      const parsedContent = JSON.parse(messageContent as string)
      return this.enrichCategorizedContent(parsedContent, feed)
    }
    catch (error) {
      logger.error('OpenRouterService: categorizeRssFeed: invalid JSON', error)
      return this.createEmptyCategorizedResult()
    }
  }

  private enrichCategorizedContent(parsed: unknown, feed: RssFeed): CategorizedResult {
    const result = this.createEmptyCategorizedResult()
    if (!parsed || typeof parsed !== 'object') {
      return result
    }

    const itemsByTitle = new Map<string, RssFeed['items'][number]>()
    for (const item of feed.items) {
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
        const title = this.extractTitle(rawItem)
        if (!title) {
          continue
        }

        const matched = itemsByTitle.get(this.normalizeTitle(title))
        result[category].push({
          title: matched?.title ?? title,
          link: matched?.link ?? '',
          guid: matched?.guid ?? '',
          pubDate: matched?.pubDate ?? '',
          description: matched?.description ?? '',
          categories: matched?.categories ?? [],
        })
      }
    }

    return result
  }

  private extractTitle(rawItem: unknown): string {
    if (typeof rawItem === 'string') {
      return rawItem.trim()
    }

    if (!rawItem || typeof rawItem !== 'object') {
      return ''
    }

    const record = rawItem as Record<string, unknown>
    return typeof record['title'] === 'string' ? record['title'].trim() : ''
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
