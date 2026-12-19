/// <reference types="@cloudflare/workers-types" />
import { httpServerHandler } from 'cloudflare:node'
import { DurableObject, env } from 'cloudflare:workers'
import type { RequestHandler } from 'express'
import paper from '../src/paper.css'
import site from '../src/site.css'
import script from '../src/site-runtime.js'
import { createApp, type AuthValue } from './app.ts'

declare global {
  namespace Cloudflare {
    interface Env {
      AUTH: DurableObjectNamespace<AuthRecord>
      API_LIMIT: RateLimit
      AI_LIMIT: RateLimit
    }
  }
}

// Each random cookie names one object. Consume OAuth state in a single synchronous turn.
export class AuthRecord extends DurableObject {
  async put(value: AuthValue) {
    await this.ctx.storage.setAlarm(value.expires)
    this.ctx.storage.kv.put('auth', value)
  }

  async read(remove: boolean) {
    const value = this.ctx.storage.kv.get<AuthValue>('auth')
    if (remove && value) {
      this.ctx.storage.kv.delete('auth')
      await this.ctx.storage.deleteAlarm()
    }
    return value
  }

  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}

function limit(binding: RateLimit): RequestHandler {
  return async (req, res, next) => {
    const key = req.get('cf-connecting-ip') || 'local'
    if (!(await binding.limit({ key })).success) {
      res.status(429).json({ error: '请求频繁，请稍后再试。' })
      return
    }
    next()
  }
}

const app = createApp({
  origin: process.env.APP_URL,
  siteAssets: { css: paper + site, script },
  store: (key) => env.AUTH.getByName(key),
  apiLimit: limit(env.API_LIMIT),
  aiLimit: limit(env.AI_LIMIT),
  // Public deployments always require the visitor's own key.
})
app.listen(3000)
export default httpServerHandler({ port: 3000 })
