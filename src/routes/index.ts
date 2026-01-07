import type { Router as ExpressRouter, NextFunction, Request, Response } from 'express'
import { Router } from 'express'

import { getCategorizedRss, refreshDailyCategorizedRss, GITHUB_BLOG_RSS_URL, GOOGLE_BLOG_RSS_URL, MDN_BLOG_RSS_URL } from '../controller/rssControlller.js'
import { RssService } from '../services/index.js'

const router: ExpressRouter = Router()

// API 路由
router.get('/rss/github-blog', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const feed = await RssService.fetchAndParseRss(GITHUB_BLOG_RSS_URL)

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

router.get('/rss/google-blog', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const feed = await RssService.fetchAndParseRss(GOOGLE_BLOG_RSS_URL)

    res.json({
      success: true,
      source: 'google-blog',
      url: GOOGLE_BLOG_RSS_URL,
      fetchedAt: new Date().toISOString(),
      feed,
      ai: null,
    })
  }
  catch (error) {
    next(error)
  }
})

router.get('/rss/mdn-blog', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const feed = await RssService.fetchAndParseRss(MDN_BLOG_RSS_URL)

    res.json({
      success: true,
      source: 'mdn-blog',
      url: MDN_BLOG_RSS_URL,
      fetchedAt: new Date().toISOString(),
      feed,
      ai: null,
    })
  }
  catch (error) {
    next(error)
  }
})

router.get('/rss/ai/categorized', getCategorizedRss)
router.get('/internal/cron/rss-refresh', refreshDailyCategorizedRss)

// 根路径
router.use('/', (_req, res) => {
  res.send('Welcome to RAG Server')
})

export default router
