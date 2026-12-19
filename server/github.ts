import { z } from 'zod'
import { renderSite, type SiteAssets } from '../src/site.ts'
import type { Resume } from '../src/model.ts'

export class Problem extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export const repoName = z.string().regex(/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/)
export const repoSchema = z.string().regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/)
const readable = (path: string) => {
  if (path.split('/').some((p) => !p || p.startsWith('.') || p === 'node_modules')) return false
  return /(?:\.(mdx?|rst|txt|adoc|py|ts|tsx|js|jsx|go|rs|cpp|c|java|kt|swift|vue|rb|jl|f90)|package\.json|Cargo\.toml|pyproject\.toml|README)$/i.test(
    path,
  )
}
export const sourceSchema = z.object({
  repo: repoSchema,
  analyze: z.boolean().optional(),
  paths: z.array(z.string().max(500).refine(readable)).min(1).max(6).optional(),
})
export type Source = z.infer<typeof sourceSchema>

type TreeEntry = { type: string; size: number; path: string }
type FileContent = { content: string; path: string; encoding: string; size: number; sha: string }
type Repository = {
  html_url: string
  language: string | null
  description: string | null
  topics: string[]
  owner: { login: string }
  private: boolean
  fork: boolean
  default_branch: string
  has_pages: boolean
}
type Pages = { html_url: string; build_type: string; source?: { branch: string; path: string } }

export function github<T>(path: string, token: string, method?: string, data?: unknown): Promise<T>
export function github<T>(path: string, token: string, method: string, data: unknown, optional: boolean): Promise<T | null>
export async function github<T>(path: string, token: string, method = 'GET', data?: unknown, optional = false) {
  const res = await fetch('https://api.github.com' + path, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'Folio-Resume-Builder',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(18000),
  })
  if (optional && res.status === 404) return null
  if (!res.ok) {
    const hints: Record<number, string> = {
      401: '授权已过期，请重新连接 GitHub。',
      403: '请检查 GitHub 权限或 API 配额。',
      404: '仓库或文件不存在，或当前账号无权访问。',
      409: '仓库为空或远端有新提交，请检查后重试。',
      422: '请检查仓库名、分支和 Pages 权限。',
    }
    throw new Problem(`GitHub ${res.status} · ${hints[res.status] || '请求失败，请稍后重试。'}`)
  }
  return res.json<T>()
}

export async function files(repo: string, token: string) {
  const tree = await github<{ tree: TreeEntry[]; truncated: boolean }>(`/repos/${repo}/git/trees/HEAD?recursive=1`, token)
  const paths = tree.tree
    .filter((f) => f.type === 'blob' && f.size < 500000 && readable(f.path))
    .map((f) => f.path)
  paths.sort((a, b) => Number(!/\.md$/i.test(a)) - Number(!/\.md$/i.test(b)) || a.localeCompare(b))
  return { paths: paths.slice(0, 5000), truncated: tree.truncated || paths.length > 5000 }
}

// Prefer architecture and usage docs, then a package manifest. Never read arbitrary source automatically.
function overview(paths: string[]) {
  const docs = paths.filter(
    (p) => /^(docs?\/|architecture|usage|overview)/i.test(p) && /\.(mdx?|rst|adoc|txt)$/i.test(p),
  )
  const manifest = paths.find((p) => /^(package\.json|pyproject\.toml|Cargo\.toml)$/i.test(p))
  const selected = docs.slice(0, 2)
  if (manifest) selected.push(manifest)
  return selected
}

export async function evidence(source: Source, token: string) {
  const base = '/repos/' + source.repo
  const metadata = await github<Repository>(base, token)
  const paths: (string | null)[] = source.paths ?? [null]
  if (!source.paths && source.analyze) {
    const tree = await files(source.repo, token)
    paths.push(...overview(tree.paths))
  }
  const documents = await Promise.all(
    paths.map(async (path) => {
      const resource = path ? '/contents/' + path.split('/').map(encodeURIComponent).join('/') : '/readme'
      const file = await github<FileContent>(base + resource, token, 'GET', undefined, !path)
      if (!file) return null
      if (file.encoding !== 'base64' || file.size > 500000)
        throw new Problem('文件过大，请选择小于 500 KB 的文本文件。')
      const text = Buffer.from(file.content, 'base64').toString('utf8')
      return { path: file.path, text: text.slice(0, Math.floor(18000 / paths.length)) }
    }),
  )
  return {
    repo: source.repo,
    url: metadata.html_url,
    language: metadata.language,
    description: metadata.description,
    topics: metadata.topics,
    documents: documents.filter((d) => d !== null),
  }
}

export async function publish(token: string, name: string, resumes: Resume[], assets: SiteAssets) {
  const html = renderSite(resumes, assets)
  if (Buffer.byteLength(html) > 950000) throw new Problem('网页超过 950 KB，请精简内容或减少公开语言。')
  const { login } = await github<{ login: string }>('/user', token)
  const base = `/repos/${login}/${name}`
  const existing = await github<Repository>(base, token, 'GET', undefined, true)
  const repo =
    existing || (await github<Repository>('/user/repos', token, 'POST', { name, private: false, auto_init: true }))
  if (repo.private || repo.fork || repo.owner.login !== login) {
    throw new Problem('请选择本人名下独立的公开仓库。')
  }
  const branch = repo.default_branch
  const pages = repo.has_pages ? await github<Pages>(base + '/pages', token) : null
  if (
    pages &&
    (pages.build_type === 'workflow' || pages.source?.branch !== branch || pages.source?.path !== '/')
  ) {
    throw new Problem('该仓库已绑定其他 Pages 来源，请换一个新仓库名。')
  }
  const filePath = base + '/contents/index.html'
  const file = existing ? await github<FileContent>(filePath, token, 'GET', undefined, true) : null
  const previous = file ? Buffer.from(file.content ?? '', 'base64').toString('utf8') : ''
  if (file && !previous.startsWith('<!doctype html><!-- Folio resume -->')) {
    throw new Problem('已有其他首页，请换一个新仓库名，避免覆盖。')
  }
  if (existing && !file) {
    const root = await github<{ name: string }[]>(base + '/contents', token, 'GET', undefined, true)
    if (pages || root?.some((entry) => entry.name !== 'README.md')) {
      throw new Problem('该仓库已有其他内容，请使用新的简历仓库。')
    }
  }
  const changed = previous !== html
  if (changed) {
    await github(filePath, token, 'PUT', {
      message: 'Publish resume from Folio',
      content: Buffer.from(html).toString('base64'),
      ...(file && { sha: file.sha }),
    })
  }
  const result = { changed, repository: repo.html_url }
  try {
    const site = pages || (await github<Pages>(base + '/pages', token, 'POST', { source: { branch, path: '/' } }))
    return { ...result, url: site.html_url }
  } catch {
    throw new Problem(
      '简历已提交，但 Pages 启用失败。请检查 Pages、Administration 写权限，使用相同仓库名重试。',
    )
  }
}
