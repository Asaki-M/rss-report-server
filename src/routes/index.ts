import type { Router as ExpressRouter, NextFunction, Request, Response } from 'express'
import { Router } from 'express'

import { fetchRssFeed, parseRssXml } from '../services/rssService.js'

const router: ExpressRouter = Router()

const GITHUB_BLOG_RSS_URL = 'https://github.blog/feed/'

// API 路由
router.get('/rss/github-blog', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const raw = await fetchRssFeed(GITHUB_BLOG_RSS_URL)
    const feed = await parseRssXml(raw)

    res.json({
      success: true,
      source: 'github-blog',
      url: GITHUB_BLOG_RSS_URL,
      fetchedAt: new Date().toISOString(),
      feed,
      ai: null,
    })
  }
  catch (error) {
    next(error)
  }
})

// 根路径
router.use('/', (_req, res) => {
  res.send('Welcome to RAG Server')
})

export default router
