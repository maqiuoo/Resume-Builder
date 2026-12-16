import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  CircleCheck,
  Download,
  FilePlus2,
  FileText,
  Github,
  Globe2,
  Languages,
  LayoutTemplate,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  PanelLeft,
  PenLine,
  Plus,
  Redo2,
  Settings2,
  Undo2,
  Upload,
} from 'lucide-react'
import { sample } from './sample'
import { blank, languages, workspaceSchema, type Lang, type Resume, type Workspace } from './model'
import { api, download, type Config } from './api'
import { Editor, IconButton } from './Editor'
import { Appearance, Templates, Versions } from './Panels'
import { AIFields, Connect, Dialog, Exports, Generate, Publish } from './Dialogs'
import { renderResume } from './render'
import { homepage } from './homepage'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/noto-sans-sc/index.css'
import '@fontsource-variable/noto-sans-jp/index.css'
import '@fontsource-variable/noto-sans-kr/index.css'
import './paper.css'
import './style.css'

const storageKey = 'folio:draft:v1'
function restore() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) return workspaceSchema.parse(JSON.parse(saved))
  } catch {
    /* A corrupt draft can still be replaced with a JSON backup. */
  }
  return sample()
}
const panels = { 内容: FileText, 模板: LayoutTemplate, 样式: Palette, 语言: Languages }
type Panel = keyof typeof panels
type Modal = '连接 GitHub' | '导出简历' | '发布到 GitHub Pages' | 'AI 生成简历' | 'AI 翻译' | '工作台设置'
function SitePreview({ resume }: { resume: Resume }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const position = useRef({ y: 0, dark: false })
  const html = useMemo(() => homepage([resume]), [resume])
  useEffect(() => {
    function remember(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow || event.data?.type !== 'folio-preview') return
      position.current = { y: event.data.y, dark: event.data.dark }
    }
    window.addEventListener('message', remember)
    return () => window.removeEventListener('message', remember)
  }, [])
  return (
    <iframe
      ref={frame}
      className="site-preview"
      title="个人主页预览"
      sandbox="allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox"
      srcDoc={html}
      onLoad={() => frame.current?.contentWindow?.postMessage(position.current, '*')}
    />
  )
}

function App() {
  const [draft, set] = useState<Workspace>(restore)
  const [undo, setUndo] = useState<Workspace[]>([])
  const [redo, setRedo] = useState<Workspace[]>([])
  const [panel, tab] = useState<Panel>('内容')
  const [modal, show] = useState<Modal>()
  const [target, translate] = useState<Lang>()
  const [mobile, view] = useState(false)
  const [full, focus] = useState(false)
  const [notice, notify] = useState('')
  const [saved, mark] = useState(true)
  const [config, configure] = useState<Config>({
    oauth: false,
    ai: false,
    provider: 'api.openai.com',
    model: 'gpt-4o-mini',
  })
  const [credentials, key] = useState({ apiKey: '', model: '' })
  const [web, setWeb] = useState(true)
  const [scale, zoom] = useState<number>()
  const [fit, measure] = useState(0.9)
  const preview = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLInputElement>(null)
  const resume = draft.resumes.find((r) => r.lang === draft.current)!
  const factor = scale || fit
  const ai = { config, credentials, configure: key }
  function save(w: Workspace) {
    if (!workspaceSchema.safeParse(w).success) {
      notify('已达到内容长度或数量上限')
      return
    }
    setUndo((list) => [...list.slice(-79), draft])
    setRedo([])
    set(w)
  }
  function change(r: Resume) {
    save({ ...draft, resumes: draft.resumes.map((v) => (v.lang === r.lang ? r : v)) })
  }
  function history(back: boolean) {
    const list = back ? undo : redo
    if (!list.length) return
    const [pop, push] = back ? [setUndo, setRedo] : [setRedo, setUndo]
    pop(list.slice(0, -1))
    push((s) => [...s, draft])
    set(list.at(-1)!)
  }
  function close() {
    show(undefined)
  }
  function openPanel(p: Panel) {
    tab(p)
    if (p === '模板') setWeb(false)
    view(false)
    focus(false)
  }
  function backup() {
    download(draft.title + '.json', JSON.stringify(draft, null, 2), 'application/json')
  }
  useEffect(() => {
    api<Config>('config')
      .then(configure)
      .catch(() => notify('无法连接服务端，当前可本地编辑'))
    if (location.search.includes('github=error')) {
      notify('GitHub 授权失败，请重试')
      window.history.replaceState(null, '', '/')
    }
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      if (width > 0) measure(Math.max(0.2, Math.min(1, Math.floor((width / 794) * 100) / 100)))
    })
    observer.observe(preview.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft))
      mark(true)
    } catch {
      mark(false)
    }
  }, [draft])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 3500)
    return () => clearTimeout(timer)
  }, [notice])
  const connect = modal === '连接 GitHub' || (modal === '发布到 GitHub Pages' && !config.login)
  return (
    <>
      <div className={`app ${mobile ? 'show-preview' : ''} ${full ? 'focus' : ''}`}>
        <header className="top">
          <div className="logo">
            <span>
              <i />
              <i />
              <i />
            </span>
            Folio
          </div>
          <div className="doc">
            <input
              ref={name}
              aria-label="简历名称"
              value={draft.title}
              maxLength={40}
              style={{
                width:
                  Math.max(
                    5,
                    [...draft.title].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 1 : 0.62), 0) + 0.5,
                  ) + 'em',
              }}
              onChange={(e) => save({ ...draft, title: e.target.value })}
            />
            <IconButton title="重命名" onClick={() => name.current?.select()}>
              <PenLine size={15} />
            </IconButton>
          </div>
          <div className="saved" title="草稿保存在此浏览器">
            <CircleCheck size={17} />
            {saved ? '已保存' : '本地保存失败'}
          </div>
          <div className="actions">
            <button className="connect" onClick={() => show('连接 GitHub')}>
              <Github />
              {config.login || '连接 GitHub'}
            </button>
            <span className="separator" />
            <button className="secondary" onClick={() => show('导出简历')}>
              <Download />
              导出
              <ChevronDown size={14} />
            </button>
            <button className="primary" onClick={() => show('发布到 GitHub Pages')}>
              <Globe2 />
              发布<span>到网页</span>
            </button>
          </div>
        </header>
        <div className="work">
          <nav>
            {(Object.keys(panels) as Panel[]).map((p) => {
              const Icon = panels[p]
              return (
                <button key={p} aria-pressed={panel === p && !mobile} onClick={() => openPanel(p)}>
                  <Icon />
                  {p}
                </button>
              )
            })}
            <button className="mobile" onClick={() => view(true)} aria-pressed={mobile}>
              <PanelLeft />
              预览
            </button>
            <button className="settings" onClick={() => show('工作台设置')}>
              <Settings2 />
              设置
            </button>
          </nav>
          <aside className="panel" key={panel + draft.current}>
            {panel === '内容' && (
              <Editor {...{ resume, change, notify }} generate={() => show('AI 生成简历')} />
            )}
            {panel === '模板' && <Templates {...{ resume, change }} />}
            {panel === '样式' && <Appearance {...{ resume, change }} />}
            {panel === '语言' && (
              <Versions
                {...{ draft, save }}
                translate={(l) => {
                  translate(l)
                  show('AI 翻译')
                }}
              />
            )}
          </aside>
          <div className="workspace">
            <div className="toolbar">
              <div className="row">
                <IconButton title="撤销" disabled={!undo.length} onClick={() => history(true)}>
                  <Undo2 />
                </IconButton>
                <IconButton title="重做" disabled={!redo.length} onClick={() => history(false)}>
                  <Redo2 />
                </IconButton>
                <span className="separator" />
                <div className="preview-choice" role="group" aria-label="预览方式">
                  <button aria-pressed={web} onClick={() => setWeb(true)}>
                    个人主页
                  </button>
                  <button aria-pressed={!web} onClick={() => setWeb(false)}>
                    A4 简历
                  </button>
                </div>
              </div>
              <div className="row">
                <label className="lang">
                  <Languages />
                  {languages[draft.current]}
                  <ChevronDown size={14} />
                  <select
                    aria-label="切换语言"
                    value={draft.current}
                    onChange={(e) => {
                      if (e.target.value === 'add') openPanel('语言')
                      else save({ ...draft, current: e.target.value as Lang })
                    }}
                  >
                    {draft.resumes.map((r) => (
                      <option value={r.lang} key={r.lang}>
                        {languages[r.lang]}
                      </option>
                    ))}
                    <option value="add">+ 添加语言</option>
                  </select>
                </label>
                <span className="separator" />
                {!web && (
                  <>
                    <IconButton
                      title="缩小"
                      disabled={factor <= 0.25}
                      onClick={() => zoom(Math.max(0.25, factor - 0.1))}
                    >
                      <Minus />
                    </IconButton>
                    <button className="zoom" title="适应宽度" onClick={() => zoom(undefined)}>
                      {Math.round(factor * 100)}%
                    </button>
                    <IconButton
                      title="放大"
                      disabled={factor >= 1.6}
                      onClick={() => zoom(Math.min(1.6, factor + 0.1))}
                    >
                      <Plus />
                    </IconButton>
                    <span className="separator" />
                  </>
                )}
                <IconButton
                  title={full ? '退出专注预览' : '专注预览'}
                  onClick={() => {
                    focus(!full)
                    zoom(undefined)
                  }}
                >
                  {full ? <Minimize2 /> : <Maximize2 />}
                </IconButton>
              </div>
            </div>
            {web && <SitePreview key={resume.lang} resume={resume} />}
            <div hidden={web} className="canvas" ref={preview}>
              <div
                className="sheet"
                style={{ zoom: factor }}
                dangerouslySetInnerHTML={{ __html: renderResume(resume) }}
              />
            </div>
          </div>
        </div>
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
        {modal && (
          <Dialog title={connect ? '连接 GitHub' : modal} close={close}>
            {connect && (
              <Connect
                config={config}
                done={(login) => {
                  configure({ ...config, login })
                  if (modal !== '发布到 GitHub Pages') close()
                }}
              />
            )}
            {modal === '导出简历' && <Exports draft={draft} current={resume} backup={backup} />}
            {modal === '发布到 GitHub Pages' && config.login && (
              <Publish draft={draft} save={save} login={config.login} />
            )}
            {(modal === 'AI 生成简历' || modal === 'AI 翻译') && (
              <Generate
                {...ai}
                current={resume}
                draft={draft}
                target={modal === 'AI 翻译' ? target : undefined}
                apply={(w) => {
                  save(w)
                  close()
                  openPanel('内容')
                  notify('已应用，可继续编辑')
                }}
              />
            )}
            {modal === '工作台设置' && (
              <>
                <h3>AI 接口</h3>
                <AIFields {...ai} />
                <p>密钥仅在当前页面有效。可在服务端配置 OpenAI 兼容接口。</p>
                <h3>简历管理</h3>
                <div className="grid">
                  <button
                    className="secondary"
                    onClick={() => {
                      save(blank(draft.current))
                      close()
                      openPanel('内容')
                    }}
                  >
                    <FilePlus2 />
                    新建空白简历
                  </button>
                  <button
                    className="secondary"
                    onClick={() => {
                      save(sample())
                      close()
                      openPanel('内容')
                    }}
                  >
                    <FileText />
                    恢复示例
                  </button>
                  <button className="secondary" onClick={backup}>
                    <Download />
                    备份 JSON
                  </button>
                  <label className="secondary">
                    <Upload />
                    导入备份
                    <input
                      className="file-control"
                      aria-label="导入备份"
                      type="file"
                      accept=".json"
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        try {
                          save(workspaceSchema.parse(JSON.parse(await file.text())))
                          close()
                          openPanel('内容')
                        } catch {
                          e.target.value = ''
                          alert('文件格式不匹配，请导入 Folio 备份。')
                        }
                      }}
                    />
                  </label>
                </div>
                <p>新建、恢复或导入会替换本地草稿，可在本次编辑中撤销。</p>
                <button className="secondary" onClick={() => show('连接 GitHub')}>
                  <Github />
                  {config.login || '连接 GitHub'}
                </button>
                <button className="primary" onClick={close}>
                  <Check />
                  完成
                </button>
              </>
            )}
          </Dialog>
        )}
      </div>
      <div className="printed" dangerouslySetInnerHTML={{ __html: renderResume(resume) }} />
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
