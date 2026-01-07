import process from 'node:process'

import { createLogger } from '../utils/logger.js'

const logger = createLogger('VercelKvRestService')

export interface VercelKvClient {
  get: (key: string) => Promise<string | null>
  set: (key: string, value: string, options?: { exSeconds?: number }) => Promise<void>
}

function getKvEnv(): { url: string, token: string } | null {
  const url = process.env['KV_REST_API_URL'] ?? process.env['UPSTASH_REDIS_REST_URL'] ?? ''
  const token = process.env['KV_REST_API_TOKEN'] ?? process.env['UPSTASH_REDIS_REST_TOKEN'] ?? ''

  if (!url || !token) {
    return null
  }

  return { url: url.replace(/\/+$/, ''), token }
}

async function execPipeline(url: string, token: string, commands: Array<Array<string | number>>): Promise<any[]> {
  const response = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(commands),
  })

  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`KV pipeline request failed: ${response.status} ${response.statusText} ${body}`)
  }

  const json = await response.json() as any[]
  return json
}

export function createVercelKvRestClient(): VercelKvClient | null {
  const env = getKvEnv()
  if (!env) {
    logger.warn('KV env missing; falling back to no-cache mode')
    return null
  }

  return {
    async get(key: string): Promise<string | null> {
      const results = await execPipeline(env.url, env.token, [['GET', key]])
      const first = results[0] as any
      const value = first?.result
      return typeof value === 'string' ? value : null
    },

    async set(key: string, value: string, options?: { exSeconds?: number }): Promise<void> {
      const commands: Array<Array<string | number>> = [['SET', key, value]]
      if (typeof options?.exSeconds === 'number' && options.exSeconds > 0) {
        commands.push(['EXPIRE', key, options.exSeconds])
      }
      await execPipeline(env.url, env.token, commands)
    },
  }
}
