import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { readFileSync } from 'node:fs'
import { createApp, type AuthValue } from './app.ts'

const port = Number(process.env.PORT || 3000)
const origin = process.env.APP_URL || `http://localhost:${port}`
const siteAssets = {
  css: readFileSync('src/paper.css', 'utf8') + readFileSync('src/site.css', 'utf8'),
  script: readFileSync('src/site-runtime.js', 'utf8'),
}
const records = new Map<string, AuthValue>()
setInterval(() => {
  for (const [key, value] of records) if (value.expires <= Date.now()) records.delete(key)
}, 60000).unref()

const allowedHosts = new Set([new URL(origin).hostname, 'localhost', '127.0.0.1', '[::1]'])
const limit = rateLimit({ windowMs: 60000, limit: 60, message: { error: '请求频繁，请稍后再试。' } })
const app = createApp({
  origin,
  siteAssets,
  serverKey: process.env.AI_API_KEY,
  store: (key) => ({
    async put(value) {
      records.set(key, value)
    },
    async read(remove) {
      const value = records.get(key)
      if (remove) records.delete(key)
      return value
    },
  }),
  apiLimit(req, res, next) {
    if (!allowedHosts.has(req.hostname?.toLowerCase())) {
      res.status(403).json({ error: '请使用 APP_URL 配置的地址访问。' })
      return
    }
    return limit(req, res, next)
  },
  aiLimit: rateLimit({ windowMs: 60000, limit: 8, message: { error: '生成次数较多，请稍后重试。' } }),
})
if (process.env.TRUSTED_PROXIES) app.set('trust proxy', process.env.TRUSTED_PROXIES)
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
}
app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Folio running on port ${port}`))
