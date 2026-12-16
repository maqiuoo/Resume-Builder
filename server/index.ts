import express, { type Request, type Response, type NextFunction } from 'express'
import { rateLimit } from 'express-rate-limit'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { generate, generationSchema } from './ai.ts'
import { files, github, Problem, publish, repoName, repoSchema } from './github.ts'
import { resumeSchema } from '../src/model.ts'

const app = express()
const port = Number(process.env.PORT || 3000)
const origin = process.env.APP_URL || `http://localhost:${port}`
const redirect_uri = new URL('/api/github/callback', origin).href
const client_id = process.env.GITHUB_CLIENT_ID || ''
const client_secret = process.env.GITHUB_CLIENT_SECRET || ''
const oauth = Boolean(client_id && client_secret)
const siteAssets = {
  css: readFileSync('src/paper.css', 'utf8') + readFileSync('src/site.css', 'utf8'),
  script: readFileSync('src/site-runtime.js', 'utf8'),
}
const sessions = new Map<string, { token: string; login: string; expires: number }>()
const flows = new Map<string, { verifier: string; expires: number }>()
const random = () => randomBytes(32).toString('base64url')
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: origin.startsWith('https:'),
  path: '/api',
} as const
const cookie = (req: Request, key: string): string =>
  req.headers.cookie
    ?.split(/;\s*/)
    .find((c) => c.startsWith(key + '='))
    ?.split('=')[1] || ''
function session(req: Request) {
  const value = sessions.get(cookie(req, 'folio'))
  return value && value.expires > Date.now() ? value : undefined
}

setInterval(() => {
  for (const map of [flows, sessions]) {
    for (const [key, value] of map) if (value.expires <= Date.now()) map.delete(key)
  }
}, 60000).unref()

async function connect(req: Request, res: Response, token: string) {
  const { login } = await github('/user', token)
  const id = random()
  const duration = 8 * 60 * 60 * 1000
  sessions.delete(cookie(req, 'folio'))
  sessions.set(id, { login, token, expires: Date.now() + duration })
  res.cookie('folio', id, { ...cookieOptions, maxAge: duration })
  return login
}

const allowedHosts = new Set([new URL(origin).hostname, 'localhost', '127.0.0.1', '[::1]'])
app.disable('x-powered-by')
if (process.env.TRUSTED_PROXIES) app.set('trust proxy', process.env.TRUSTED_PROXIES)
app.use('/api', (req, res, next) => {
  if (!allowedHosts.has(req.hostname?.toLowerCase())) {
    return res.status(403).json({ error: '请使用 APP_URL 配置的地址访问。' })
  }
  next()
})
app.use('/api', rateLimit({ windowMs: 60000, limit: 60, message: { error: '请求频繁，请稍后再试。' } }))
app.use(
  '/api',
  (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method === 'POST' && (!req.is('application/json') || req.get('X-Folio') !== '1')) {
      return res.status(403).json({ error: '请在应用内操作。' })
    }
    next()
  },
  express.json({ limit: '2mb' }),
)

app.get('/api/config', (req, res) => {
  res.json({
    oauth,
    login: session(req)?.login,
    ai: Boolean(process.env.AI_API_KEY),
    model: process.env.AI_MODEL || 'gpt-4o-mini',
    provider: new URL(process.env.AI_BASE_URL || 'https://api.openai.com/v1').host,
  })
})
app.get('/api/github/login', (_req, res) => {
  if (!oauth) throw new Problem('服务端未配置 OAuth。')
  const state = random()
  const verifier = random()
  const code_challenge = createHash('sha256').update(verifier).digest('base64url')
  flows.set(state, { verifier, expires: Date.now() + 600000 })
  res.cookie('folio_state', state, { ...cookieOptions, maxAge: 600000 })
  const params = new URLSearchParams({
    client_id,
    redirect_uri,
    state,
    scope: 'repo',
    code_challenge,
    code_challenge_method: 'S256',
  })
  res.redirect('https://github.com/login/oauth/authorize?' + params)
})
app.get('/api/github/callback', async (req, res) => {
  const state = cookie(req, 'folio_state')
  const flow = flows.get(state)
  flows.delete(state)
  res.clearCookie('folio_state', cookieOptions)
  if (
    !oauth ||
    !flow ||
    flow.expires < Date.now() ||
    state !== req.query.state ||
    typeof req.query.code !== 'string'
  ) {
    return res.redirect('/?github=error')
  }
  try {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        client_id,
        client_secret,
        redirect_uri,
        code: req.query.code,
        code_verifier: flow.verifier,
      }),
      signal: AbortSignal.timeout(15000),
    })
    const data = await response.json()
    if (!data.access_token) throw new Error()
    await connect(req, res, data.access_token)
    res.redirect('/')
  } catch {
    res.redirect('/?github=error')
  }
})
app.post('/api/connect', async (req, res) => {
  const token = z.string().trim().min(1).max(512).parse(req.body.token)
  res.json({ login: await connect(req, res, token) })
})
app.post('/api/logout', (req, res) => {
  sessions.delete(cookie(req, 'folio'))
  res.clearCookie('folio', cookieOptions).json({})
})
app.post('/api/files', async (req, res) => {
  res.json(await files(repoSchema.parse(req.body.repo), session(req)?.token || ''))
})
app.post(
  '/api/generate',
  rateLimit({ windowMs: 60000, limit: 8, message: { error: '生成次数较多，请稍后重试。' } }),
  async (req, res) => {
    res.json(await generate(generationSchema.parse(req.body), session(req)?.token || ''))
  },
)
app.post('/api/publish', async (req, res) => {
  const account = session(req)
  if (!account || account.login !== req.body.login) throw new Problem('请重新连接 GitHub 后发布。')
  const { name, resumes } = z
    .object({ name: repoName, resumes: z.array(resumeSchema).min(1).max(7) })
    .parse(req.body)
  res.json(await publish(account.token, name, resumes, siteAssets))
})
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof Problem) return res.status(err.status).json({ error: err.message })
  if (err instanceof z.ZodError || err instanceof SyntaxError)
    return res.status(400).json({ error: '数据格式有误或内容超长，请检查输入。' })
  if ((err as { status?: number })?.status === 413)
    return res.status(413).json({ error: '提交内容过大，请减少图片或文字。' })
  res.status(502).json({ error: '服务请求失败或超时，请检查网络和服务配置。' })
})
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
}
app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Folio running on port ${port}`))
