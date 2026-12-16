import {
  useLayoutEffect,
  useState,
  useRef,
  useEffect,
  type ReactNode,
  type DragEvent,
  type ComponentProps,
} from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  BriefcaseBusiness,
  Camera,
  ChevronDown,
  ChevronUp,
  Code2,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  GraduationCap,
  GripVertical,
  Link,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import {
  emptyItem,
  kinds,
  label,
  section,
  type Identity,
  type Kind,
  type Resume,
  type Section,
} from './model'
import { resize } from './api'

const icons = {
  profile: FileText,
  experience: BriefcaseBusiness,
  education: GraduationCap,
  projects: FolderGit2,
  skills: Code2,
  awards: Award,
  publications: BookOpen,
  posts: MessageSquare,
  affiliations: Users,
  links: Link,
  custom: Plus,
}

export function IconButton({ title, children, ...props }: ComponentProps<'button'>) {
  return (
    <button type="button" className="icon" title={title} aria-label={title} {...props}>
      {children}
    </button>
  )
}

function moved<T>(list: T[], from: number, to: number) {
  const copy = list.slice()
  const [entry] = copy.splice(from, 1)
  copy.splice(to, 0, entry)
  return copy
}

type Props = {
  resume: Resume
  change: (r: Resume) => void
  generate: () => void
  notify: (s: string) => void
}
export function Editor({ resume: r, change, generate, notify }: Props) {
  const [open, expand] = useState(-1)
  const [add, showAdd] = useState(false)
  const [phone, showPhone] = useState(false)
  const [hover, setHover] = useState(-1)
  const latest = useRef({ resume: r, change })
  const upload = useRef(0)
  useLayoutEffect(() => {
    latest.current = { resume: r, change }
  })
  useLayoutEffect(
    () => () => {
      upload.current++
    },
    [r.photo],
  )
  const id = r.identity
  function field(key: keyof Identity, title: string, placeholder?: string) {
    return (
      <label>
        {title}
        <input
          value={id[key]}
          maxLength={250}
          placeholder={placeholder || '选填'}
          onChange={(e) => change({ ...r, identity: { ...id, [key]: e.target.value } })}
        />
      </label>
    )
  }
  function update(i: number, patch: Partial<Section>) {
    change({ ...r, sections: r.sections.map((s, n) => (n === i ? { ...s, ...patch } : s)) })
  }
  function move(from: number, to: number) {
    change({ ...r, sections: moved(r.sections, from, to) })
    expand(to)
  }
  function drop(e: DragEvent, i: number) {
    e.preventDefault()
    setHover(-1)
    const data = e.dataTransfer.getData('application/folio')
    if (data) move(Number(data), i)
  }
  function append(kind: Kind) {
    change({ ...r, sections: [...r.sections, section(kind, r.lang)] })
    expand(r.sections.length)
    showAdd(false)
    requestAnimationFrame(() =>
      document.querySelector('.block:last-child')?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
    )
  }
  return (
    <>
      <div className="panel-heading">
        <h2>简历内容</h2>
        <button className="text-button" onClick={() => showAdd(!add)}>
          <Plus size={16} />
          添加模块
        </button>
        {add && (
          <>
            <div className="backdrop" onClick={() => showAdd(false)} />
            <div className="options">
              {kinds.map((k) => (
                <button key={k} onClick={() => append(k)}>
                  {label(k, 'zh')}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <button className="generate" onClick={generate}>
        <span className="magic">
          <Sparkles size={22} fill="currentColor" />
        </span>
        <span>
          <strong>AI 生成简历</strong>
          <small>从 GitHub 项目提炼简历内容</small>
        </span>
        <ArrowRight className="ai-arrow" size={19} />
      </button>
      <div className="blocks">
        <div className="block">
          <button
            className="section-toggle"
            onClick={() => expand(open === -1 ? -2 : -1)}
            aria-expanded={open === -1}
          >
            <UserRound />
            基本信息{open === -1 ? <ChevronUp /> : <ChevronDown />}
          </button>
          {open === -1 && (
            <div className="fields">
              <div className="personal">
                <div className="avatar">
                  <label title="上传头像">
                    {r.photo ? <img src={r.photo} alt="头像" /> : <UserRound />}
                    <span>
                      <Camera size={14} />
                    </span>
                    <input
                      type="file"
                      className="file-control"
                      aria-label="上传头像"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        e.target.value = ''
                        const request = ++upload.current
                        try {
                          const photo = await resize(file)
                          if (request === upload.current) {
                            latest.current.change({ ...latest.current.resume, photo })
                          }
                        } catch {
                          notify('图片读取失败')
                        }
                      }}
                    />
                  </label>
                  {r.photo && (
                    <IconButton title="移除头像" onClick={() => change({ ...r, photo: '' })}>
                      <X size={13} />
                    </IconButton>
                  )}
                </div>
                <div>
                  {field('name', '姓名')}
                  {field('role', '职位')}
                </div>
              </div>
              <div className="grid">
                {field('email', '邮箱')}
                {field('location', '所在地')}
                {field('website', '个人网站')}
                {field('github', 'GitHub', '用户名')}
              </div>
              {phone || id.phone ? (
                field('phone', '电话')
              ) : (
                <button className="muted-link" onClick={() => showPhone(true)}>
                  <Plus size={14} />
                  添加电话
                </button>
              )}
            </div>
          )}
        </div>
        {r.sections.map((s, i) => {
          const Icon = icons[s.kind]
          const simple = s.kind === 'profile' || s.kind === 'skills'
          return (
            <div
              className={'block ' + (hover === i ? 'over' : '')}
              key={i}
              onDragOver={(e) => {
                e.preventDefault()
                setHover(i)
              }}
              onDrop={(e) => drop(e, i)}
              onDragEnd={() => setHover(-1)}
            >
              <div className={'row ' + (s.hidden ? 'dim' : '')}>
                <button
                  className="section-toggle"
                  onClick={() => expand(open === i ? -2 : i)}
                  aria-expanded={open === i}
                >
                  <Icon />
                  {s.kind === 'custom' ? s.title : label(s.kind, 'zh')}
                  {s.items.length > 1 && <small>{s.items.length}</small>}
                  {open === i ? <ChevronUp /> : <ChevronDown />}
                </button>
                <IconButton
                  title={s.hidden ? '显示模块' : '隐藏模块'}
                  onClick={() => update(i, { hidden: !s.hidden })}
                >
                  {s.hidden ? <EyeOff /> : <Eye />}
                </IconButton>
                <span
                  className="handle"
                  draggable
                  title="拖动排序"
                  onDragStart={(e) => e.dataTransfer.setData('application/folio', String(i))}
                >
                  <GripVertical />
                </span>
              </div>
              {open === i && (
                <div className="fields">
                  <div className="row">
                    <input
                      aria-label="模块标题"
                      maxLength={250}
                      value={s.title}
                      onChange={(e) => update(i, { title: e.target.value })}
                    />
                    <IconButton title="模块上移" disabled={!i} onClick={() => move(i, i - 1)}>
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      title="模块下移"
                      disabled={i === r.sections.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowDown />
                    </IconButton>
                    <IconButton
                      title="删除模块"
                      onClick={() => {
                        change({ ...r, sections: r.sections.filter((_, n) => n !== i) })
                        expand(-2)
                      }}
                    >
                      <Trash2 />
                    </IconButton>
                  </div>
                  {s.items.map((item, j) => {
                    const edit = (key: keyof typeof item, v: string) =>
                      update(i, { items: s.items.map((a, n) => (j === n ? { ...item, [key]: v } : a)) })
                    return (
                      <div className="entry" key={j}>
                        {(!simple ||
                          item.title ||
                          item.subtitle ||
                          item.period ||
                          item.url ||
                          s.items.length > 1) && (
                          <>
                            <div className="row">
                              <b>条目 {j + 1}</b>
                              <IconButton
                                title="条目上移"
                                disabled={!j}
                                onClick={() => update(i, { items: moved(s.items, j, j - 1) })}
                              >
                                <ArrowUp />
                              </IconButton>
                              <IconButton
                                title="条目下移"
                                disabled={j === s.items.length - 1}
                                onClick={() => update(i, { items: moved(s.items, j, j + 1) })}
                              >
                                <ArrowDown />
                              </IconButton>
                              <IconButton
                                title="删除条目"
                                onClick={() => update(i, { items: s.items.filter((_, n) => n !== j) })}
                              >
                                <Trash2 />
                              </IconButton>
                            </div>
                            <label>
                              标题 / 职位
                              <input
                                value={item.title}
                                maxLength={250}
                                onChange={(e) => edit('title', e.target.value)}
                              />
                            </label>
                            <div className="grid">
                              <label>
                                {s.kind === 'projects' ? '技术栈 / 副标题' : '副标题 / 机构'}
                                <input
                                  value={item.subtitle}
                                  maxLength={250}
                                  onChange={(e) => edit('subtitle', e.target.value)}
                                />
                              </label>
                              <label>
                                时间
                                <input
                                  value={item.period}
                                  maxLength={250}
                                  onChange={(e) => edit('period', e.target.value)}
                                />
                              </label>
                            </div>
                            <label>
                              外部链接
                              <input
                                value={item.url}
                                maxLength={1500}
                                placeholder="https://"
                                onChange={(e) => edit('url', e.target.value)}
                              />
                            </label>
                          </>
                        )}
                        <label>
                          {s.kind === 'skills' ? '技能（逗号分隔）' : '内容'}
                          <textarea
                            rows={5}
                            maxLength={12000}
                            value={item.body}
                            onChange={(e) => edit('body', e.target.value)}
                          />
                        </label>
                      </div>
                    )
                  })}
                  {(!simple || !s.items.length) && (
                    <button
                      className="text-button"
                      onClick={() => update(i, { items: [...s.items, emptyItem] })}
                    >
                      <Plus />
                      添加条目
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function ScaledPreview({
  html,
  className,
  children,
}: {
  html: string
  className: string
  children?: ReactNode
}) {
  const container = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.2)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 794))
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div className={className} ref={container}>
      <div inert={className === 'mini'} style={{ zoom: scale }} dangerouslySetInnerHTML={{ __html: html }} />
      {children}
    </div>
  )
}
