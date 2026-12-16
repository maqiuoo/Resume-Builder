import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  ExternalLink,
  FileCode2,
  FileDown,
  FileText,
  Github,
  Globe,
  LoaderCircle,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import {
  api,
  download,
  type Config,
  type Credentials,
  type Data,
  type Generation,
  type Source,
  type Publication,
} from './api'
import { blank, languages, workspaceSchema, type Lang, type Resume, type Workspace } from './model'
import { IconButton, ScaledPreview } from './Editor'
import { Visibility } from './Panels'
import { sample } from './sample'
import { markdown, renderResume, renderSite } from './render'
import css from './paper.css?raw'

export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="dialog-title">
        <h2>{title}</h2>
        <IconButton title="关闭" onClick={close}>
          <X />
        </IconButton>
      </div>
      <div className="stack dialog-body">{children}</div>
    </dialog>
  )
}
function useRequest() {
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
  async function request(fn: () => Promise<void>) {
    fail('')
    set(true)
    try {
      await fn()
    } catch (e) {
      fail(e instanceof Error ? e.message : '请稍后重试。')
    } finally {
      set(false)
    }
  }
  return { busy, request, status: error ? <div role="alert">{error}</div> : null }
}
export function Connect({ config, done }: { config: Config; done: (login?: string) => void }) {
  const [token, set] = useState('')
  const { busy, request, status } = useRequest()
  return config.login ? (
    <>
      <h3>已连接 @{config.login}</h3>
      <button
        className="secondary"
        disabled={busy}
        onClick={() =>
          request(async () => {
            await api('logout', {})
            done()
          })
        }
      >
        断开连接
      </button>
      {status}
    </>
  ) : (
    <>
      {config.oauth && (
        <a className="primary" href="/api/github/login">
          <Github />
          使用 GitHub 授权
        </a>
      )}
      <label>
        GitHub 个人访问令牌
        <input
          type="password"
          placeholder="Personal access token"
          autoComplete="off"
          value={token}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <p>
        公开项目可直接读取。发布需要 Contents、Pages、Administration
        写权限。创建仓库还需要相应的账号权限。连接在服务端内存中保留 8 小时。
      </p>
      <a
        className="text-button"
        href="https://github.com/settings/personal-access-tokens/new"
        target="_blank"
        rel="noreferrer"
      >
        创建令牌
        <ExternalLink />
      </a>
      {status}
      <button
        className="primary"
        disabled={!token.trim() || busy}
        onClick={() =>
          request(async () => {
            const data = await api<{ login: string }>('connect', { token })
            done(data.login)
          })
        }
      >
        <Github />
        连接 GitHub
      </button>
    </>
  )
}

export function Exports({
  draft,
  current,
  backup,
}: {
  draft: Workspace
  current: Resume
  backup: () => void
}) {
  const filename = (current.identity.name || draft.title) + '-' + current.lang
  return (
    <>
      <p>当前语言 · {languages[current.lang]}</p>
      <div className="export-list">
        <button onClick={() => window.print()}>
          <FileDown />
          PDF 文档<small>打印 → 另存为 PDF</small>
        </button>
        <button onClick={() => download('README.md', markdown(current, true), 'text/markdown')}>
          <Github />
          GitHub README<small>GitHub 风格 Markdown</small>
        </button>
        <button onClick={() => download(filename + '.md', markdown(current), 'text/markdown')}>
          <FileText />
          Markdown<small>.md</small>
        </button>
        <button onClick={() => download('index.html', renderSite(publicResumes(draft), css), 'text/html')}>
          <Globe />
          独立网页<small>{draft.visible.map((l) => languages[l]).join(' / ')}</small>
        </button>
        <button onClick={backup}>
          <FileCode2 />
          可编辑备份<small>全部版本 · JSON</small>
        </button>
      </div>
    </>
  )
}

type AIProps = { config: Config; credentials: Credentials; configure: (c: Credentials) => void }
export function AIFields({ config, credentials: c, configure }: AIProps) {
  return (
    <>
      <label>
        API Key · {config.provider}
        <input
          type="password"
          autoComplete="off"
          placeholder={config.ai ? '已配置服务端密钥，可留空' : '仅保留在当前页面内存'}
          value={c.apiKey}
          onChange={(e) => configure({ ...c, apiKey: e.target.value })}
        />
      </label>
      <label>
        模型
        <input
          value={c.model}
          placeholder={config.model}
          onChange={(e) => configure({ ...c, model: e.target.value })}
        />
      </label>
    </>
  )
}

function normalizeRepo(repo: string) {
  return repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\/$/, '')
    .replace(/\.git$/, '')
}
function Repository({
  source,
  update,
  remove,
}: {
  source: Source
  update: (s: Source) => void
  remove: () => void
}) {
  const [tree, set] = useState<{ paths: string[]; truncated: boolean }>()
  const [query, search] = useState('')
  const { busy, request, status } = useRequest()
  const paths = source.paths || []
  const repo = normalizeRepo(source.repo)
  return (
    <div className="repo stack">
      <div className="row">
        <Github />
        <input
          aria-label="GitHub 仓库"
          value={source.repo}
          disabled={busy}
          placeholder="owner/repo 或 GitHub 仓库网址"
          onChange={(e) => {
            set(undefined)
            update({ repo: e.target.value, analyze: source.analyze })
          }}
        />
        <button
          className="text-button"
          disabled={!repo || busy}
          onClick={() => {
            if (tree) {
              set(undefined)
              update({ repo })
              return
            }
            request(async () => {
              set(await api('files', { repo }))
              update({ repo, paths: [] })
            })
          }}
        >
          {busy ? '读取中' : tree ? '用 README' : '选文件'}
        </button>
        <IconButton title="移除项目" onClick={remove}>
          <X />
        </IconButton>
      </div>
      {status}
      {!tree && (
        <label className="analyze">
          <input
            type="checkbox"
            checked={!!source.analyze}
            onChange={(e) => update({ ...source, analyze: e.target.checked })}
          />
          同时分析项目文档和依赖清单
        </label>
      )}
      {tree && (
        <>
          <input placeholder="搜索文档或代码文件" value={query} onChange={(e) => search(e.target.value)} />
          <div className="files">
            {tree.paths
              .filter((path) => path.toLowerCase().includes(query.toLowerCase()))
              .map((path) => {
                const checked = paths.includes(path)
                return (
                  <label key={path}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && paths.length >= 6}
                      onChange={() =>
                        update({ repo, paths: checked ? paths.filter((p) => p !== path) : [...paths, path] })
                      }
                    />
                    {path}
                  </label>
                )
              })}
          </div>
          <small>
            已选 {paths.length}/6 个文件{tree.truncated ? ' · 仓库较大，仅展示部分文件' : ''}
          </small>
        </>
      )}
    </div>
  )
}

type GenerateProps = AIProps & {
  draft: Workspace
  current: Resume
  target?: Lang
  apply: (w: Workspace) => void
}
export function Generate({ draft, current, target, apply, ...ai }: GenerateProps) {
  const [notes, edit] = useState('')
  const nextId = useRef(1)
  const [sources, set] = useState<(Source & { id: number })[]>([{ id: 0, repo: '' }])
  const [mode, switchMode] = useState<Generation['mode']>(target ? 'translate' : 'generate')
  const [lang, select] = useState(target || current.lang)
  const [result, preview] = useState<Resume>()
  const [references, cite] = useState<{ repo: string; files: string[] }[]>([])
  const { busy, request, status } = useRequest()
  const needsKey = !ai.config.ai && !ai.credentials.apiKey.trim()
  const [expanded, expand] = useState(needsKey)
  const selected = sources.filter((s) => s.repo.trim())
  const existing = draft.resumes.some((r) => r.lang === lang)
  const normalized = selected.map(({ repo, paths, analyze }) => ({
    paths,
    analyze,
    repo: normalizeRepo(repo),
  }))
  const replacesSample =
    mode === 'generate' &&
    draft.resumes.length === 1 &&
    JSON.stringify(current) === JSON.stringify(sample().resumes[0])
  const [applyError, setApplyError] = useState('')
  function applyResult(result: Resume) {
    if (replacesSample) {
      apply({ ...blank(lang), title: result.identity.name || '我的简历', resumes: [result] })
      return
    }
    const updated = workspaceSchema.safeParse({
      ...draft,
      current: lang,
      resumes: existing
        ? draft.resumes.map((r) => (r.lang === lang ? result : r))
        : [...draft.resumes, result],
    })
    if (!updated.success) {
      setApplyError('简历内容超出限制（最多 30 个模块），请先精简内容。')
      return
    }
    apply(updated.data)
  }
  function submit() {
    setApplyError('')
    return request(async () => {
      const original = target ? { identity: current.identity, sections: current.sections } : undefined
      const data = await api<Data & { references?: typeof references }>('generate', {
        ...ai.credentials,
        mode,
        lang,
        original,
        notes,
        sources: normalized,
      })
      cite(data.references || [])
      if (mode === 'projects') {
        preview({ ...current, sections: [...current.sections, ...data.sections] })
      } else {
        preview({
          ...blank(lang).resumes[0],
          style: current.style,
          identity: data.identity,
          sections: data.sections,
          photo: target ? current.photo : '',
        })
      }
    })
  }
  if (result)
    return (
      <>
        <p>
          {replacesSample
            ? '应用后将替换示例简历，可撤销。'
            : existing
              ? '应用会更新当前所选的 ' + languages[lang] + ' 版本，可撤销。'
              : '将添加 ' + languages[lang] + ' 版本。'}
          请核对项目描述和数字。
        </p>
        {references.map((ref, i) => (
          <p key={i}>
            {ref.repo} · {ref.files.join('、') || '仅元数据'}
          </p>
        ))}
        <ScaledPreview html={renderResume(result)} className="review" />
        {applyError && <div role="alert">{applyError}</div>}
        <div className="row end">
          <button className="secondary" onClick={() => preview(undefined)}>
            返回修改
          </button>
          <button className="primary" onClick={() => applyResult(result)}>
            <Check />
            应用到简历
          </button>
        </div>
      </>
    )
  return (
    <>
      {target ? (
        <p>
          {languages[current.lang]} → {languages[target]}，保留原版和排版，翻译后可逐条修改。
        </p>
      ) : (
        <>
          <div className="grid">
            <label>
              生成方式
              <select
                value={mode}
                onChange={(e) => {
                  switchMode(e.target.value as Generation['mode'])
                  select(current.lang)
                }}
              >
                <option value="generate">生成整份简历</option>
                <option value="projects">追加项目经历</option>
              </select>
            </label>
            <label>
              目标语言
              <select
                value={lang}
                disabled={mode === 'projects'}
                onChange={(e) => select(e.target.value as Lang)}
              >
                {Object.entries(languages).map(([l, name]) => (
                  <option value={l} key={l}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            个人资料与求职方向
            <textarea
              rows={4}
              value={notes}
              maxLength={8000}
              onChange={(e) => edit(e.target.value)}
              placeholder="姓名、联系方式、目标岗位、教育与工作经历、你在项目中的贡献…"
            />
          </label>
          <div className="panel-heading">
            <h3>GitHub 项目</h3>
            <button
              className="text-button"
              disabled={sources.length >= 4}
              onClick={() => set([...sources, { id: nextId.current++, repo: '' }])}
            >
              <Plus />
              添加项目
            </button>
          </div>
          {sources.map((source) => (
            <Repository
              key={source.id}
              source={source}
              update={(s) => set((list) => list.map((v) => (v.id === source.id ? { ...s, id: v.id } : v)))}
              remove={() => set((list) => list.filter((v) => v.id !== source.id))}
            />
          ))}
          <p>默认读取仓库简介、语言、主题和 README。选择文件后，仅读取所选文件正文和仓库元数据。</p>
        </>
      )}
      <details open={expanded} onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>AI 接口 · {ai.config.provider}</summary>
        <div className="stack">
          <AIFields {...ai} />
        </div>
      </details>
      <p>
        {target ? '当前版本的文字（含隐藏模块）' : '填写的资料与选中的项目内容'}将发送给所配置的 AI 服务。
      </p>
      {status}
      <button
        className="primary"
        disabled={
          busy ||
          needsKey ||
          (!target && !notes.trim() && !selected.length) ||
          selected.some((s) => s.paths?.length === 0)
        }
        onClick={submit}
      >
        {busy ? <LoaderCircle className="spin" /> : <Sparkles />}
        {busy ? '正在生成…' : target ? '翻译并预览' : '一键生成'}
      </button>
    </>
  )
}

function publicResumes(draft: Workspace) {
  return draft.visible.map((lang) => draft.resumes.find((r) => r.lang === lang)!)
}
export function Publish({
  draft,
  save,
  login,
}: {
  draft: Workspace
  save: (w: Workspace) => void
  login: string
}) {
  const key = 'folio:site:' + login
  const [name, edit] = useState(localStorage.getItem(key) || 'resume')
  const [site, set] = useState<Publication>()
  const { busy, request, status } = useRequest()
  const userSite = login.toLowerCase() + '.github.io'
  const url = 'https://' + userSite + '/' + (name.toLowerCase() === userSite ? '' : name + '/')
  if (site)
    return (
      <>
        <h3>{site.changed ? '简历已提交，等待 GitHub Pages 构建' : '已同步，内容一致'}</h3>
        <a href={site.url} className="text-button" target="_blank" rel="noreferrer">
          {site.url}
          <ArrowRight />
        </a>
        <a href={site.repository} target="_blank" rel="noreferrer">
          查看仓库
        </a>
      </>
    )
  return (
    <>
      <label>
        公开仓库 · {login} /
        <input value={name} maxLength={100} onChange={(e) => edit(e.target.value.trim())} />
      </label>
      <div className="row">
        <button className="text-button" onClick={() => edit(userSite)}>
          使用个人主页地址
        </button>
        <button className="text-button" onClick={() => edit('resume')}>
          使用 /resume/
        </button>
      </div>
      <strong>{url}</strong>
      <h3>公开的语言版本</h3>
      <Visibility draft={draft} save={save} />
      <p>
        首次发布将创建或使用同名公开仓库，提交网页并启用 GitHub Pages。联系方式、头像及可见模块会公开并保留在
        Git 历史中。修改后再次同步即可更新。
      </p>
      {status}
      <button
        className="primary"
        disabled={busy || !name}
        onClick={() =>
          request(async () => {
            const result = await api<Publication>('publish', { name, login, resumes: publicResumes(draft) })
            localStorage.setItem(key, name)
            set(result)
          })
        }
      >
        <RefreshCw className={busy ? 'spin' : ''} />
        {busy ? '提交中…' : '发布并同步'}
      </button>
    </>
  )
}
