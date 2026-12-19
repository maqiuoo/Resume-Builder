import express, { type Request, type Response, type NextFunction } from 'express'
import { createHash, randomBytes } from 'node:crypto'
import type { SiteAssets } from '../src/site.ts'
import { z } from 'zod'
import { generate, generationSchema } from './ai.ts'
import { files, github, Problem, publish, repoName, repoSchema } from './github.ts'
import { resumeSchema } from '../src/model.ts'

export type AuthValue = { expires: number } & (
  | { verifier: string }
  | { token: string; login: string }
)

export interface AuthStore {
  put(value: AuthValue): Promise<void>
  read(remove: boolean): Promise<AuthValue | undefined>
}

type Options = {
  origin?: string
  siteAssets: SiteAssets
  serverKey?: string
  store: (key: string) => AuthStore
  apiLimit: express.RequestHandler
  aiLimit: express.RequestHandler
}

const random = () => Buffer.from(randomBytes(32)).toString('base64url')
const cookie = (req: Request, key: string): string =>
  req.headers.cookie
    ?.split(/;\s*/)
    .find((c) => c.startsWith(key + '='))
    ?.split('=')[1] || ''

export function createApp({ origin, siteAssets, serverKey, store, apiLimit, aiLimit }: Options) {
  const app = express()
  const redirect_uri = origin ? new URL('/api/github/callback', origin).href : ''
  const client_id = process.env.GITHUB_CLIENT_ID || ''
  const client_secret = process.env.GITHUB_CLIENT_SECRET || ''
  const oauth = Boolean(client_id && client_secret && redirect_uri)
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: !origin || origin.startsWith('https:'),
    path: '/api',
  } as const

  async function readCookie(req: Request, name: 'folio' | 'folio_state', remove = false) {
    const id = cookie(req, name)
    if (!/^[a-zA-Z0-9_-]{43}$/.test(id)) return
    const value = await store(name + ':' + id).read(remove)
    return value && value.expires > Date.now() ? value : undefined
  }

  async function session(req: Request) {
    const value = await readCookie(req, 'folio')
    if (value && 'token' in value) return value
  }

  async function connect(req: Request, res: Response, token: string) {
    const { login } = await github<{ login: string }>('/user', token)
    const id = random()
    const duration = 8 * 60 * 60 * 1000
    await readCookie(req, 'folio', true)
    await store('folio:' + id).put({ login, token, expires: Date.now() + duration })
    res.cookie('folio', id, { ...cookieOptions, maxAge: duration })
    return login
  }

  app.disable('x-powered-by')
  app.use('/api', apiLimit)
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

  app.get('/api/config', async (req, res) => {
    res.json({
      oauth,
      login: (await session(req))?.login,
      ai: Boolean(serverKey),
      model: process.env.AI_MODEL || 'gpt-4o-mini',
      provider: new URL(process.env.AI_BASE_URL || 'https://api.openai.com/v1').host,
    })
  })
  app.get('/api/github/login', async (_req, res) => {
    if (!oauth) throw new Problem('服务端未配置 OAuth。')
    const state = random()
    const verifier = random()
    const code_challenge = createHash('sha256').update(verifier).digest('base64url')
    await store('folio_state:' + state).put({ verifier, expires: Date.now() + 600000 })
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
    const flow = await readCookie(req, 'folio_state', true)
    res.clearCookie('folio_state', cookieOptions)
    if (
      !oauth ||
      !flow ||
      !('verifier' in flow) ||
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
      const data = z.object({ access_token: z.string() }).parse(await response.json())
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
  app.post('/api/logout', async (req, res) => {
    await readCookie(req, 'folio', true)
    res.clearCookie('folio', cookieOptions).json({})
  })
  app.post('/api/files', async (req, res) => {
    res.json(await files(repoSchema.parse(req.body.repo), (await session(req))?.token || ''))
  })
  app.post(
    '/api/generate',
    aiLimit,
    async (req, res) => {
      res.json(await generate(generationSchema.parse(req.body), (await session(req))?.token || '', serverKey))
    },
  )
  app.post('/api/publish', async (req, res) => {
    const account = await session(req)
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
  return app
}
