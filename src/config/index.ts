import process from 'node:process'
import dotenv from 'dotenv'

// 加载环境变量
dotenv.config()

interface Config {
  port: number
  openRouterKey: string
}

const config: Config = {
  port: Number.parseInt(process.env['PORT'] ?? '3008', 10),
  openRouterKey: process.env['OPENROUTER_API_KEY'] ?? process.env['OPEN_ROUTER_KEY'] ?? '',
}

// 验证必需的配置
export function validateConfig(): void {
  if (!config.openRouterKey) {
    throw new Error('OPENROUTER_API_KEY 未设置')
  }
}

export default config
