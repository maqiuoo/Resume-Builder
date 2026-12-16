import { useState } from 'react'
import { Check, Languages, Plus, RotateCcw, Trash2, WandSparkles } from 'lucide-react'
import {
  defaultStyle,
  label,
  languages,
  suggestTheme,
  themes,
  type Lang,
  type Resume,
  type Theme,
  type Workspace,
} from './model'
import { IconButton, ScaledPreview } from './Editor'
import { renderResume } from './render'
import { sample } from './sample'

type Props = { resume: Resume; change: (r: Resume) => void }
export function Templates({ resume, change }: Props) {
  const recommended = suggestTheme(resume)
  const example = resume.identity.name ? resume : sample().resumes[0]
  return (
    <>
      <h2>简历模板</h2>
      <p>选择模板，在右侧预览实际排版。</p>
      <div className="templates">
        {(Object.keys(themes) as Theme[]).map((theme) => {
          const style = { ...resume.style, theme }
          const active = resume.style.theme === theme
          return (
            <button key={theme} aria-pressed={active} onClick={() => change({ ...resume, style })}>
              <ScaledPreview className="mini" html={renderResume({ ...example, style })}>
                {active && <Check />}
              </ScaledPreview>
              <strong>
                {themes[theme][0]}
                {theme === recommended && <small>推荐</small>}
              </strong>
              <span>{themes[theme][1]}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
export function Appearance({ resume, change }: Props) {
  const { style } = resume
  const set = (patch: Partial<Resume['style']>) => change({ ...resume, style: { ...style, ...patch } })
  return (
    <>
      <div className="panel-heading">
        <h2>排版样式</h2>
        <button className="text-button" onClick={() => set({ ...defaultStyle, theme: style.theme })}>
          <RotateCcw />
          重置
        </button>
      </div>
      <div className="style-controls">
        <h3>主题色</h3>
        <div className="swatches">
          {['#146451', '#163263', '#26272a', '#7a3743', '#524383', '#a3531e'].map((color) => (
            <button key={color} title={color} style={{ background: color }} onClick={() => set({ color })}>
              {style.color === color && <Check />}
            </button>
          ))}
          <input
            type="color"
            title="自定义颜色"
            value={style.color}
            onChange={(e) => set({ color: e.target.value })}
          />
        </div>
        <label>
          正文字号 <b>{style.size} px</b>
          <input
            type="range"
            min="12"
            max="18"
            value={style.size}
            onChange={(e) => set({ size: Number(e.target.value) })}
          />
        </label>
        <label>
          段落间距 <b>{Math.round(style.spacing * 100)}%</b>
          <input
            type="range"
            min=".65"
            max="1.5"
            step=".05"
            value={style.spacing}
            onChange={(e) => set({ spacing: Number(e.target.value) })}
          />
        </label>
        <button
          className="secondary"
          onClick={() => {
            const length = JSON.stringify(resume.sections.filter((s) => !s.hidden)).length
            const dense = length > 3500
            set({ theme: suggestTheme(resume), size: dense ? 13 : 14, spacing: dense ? 0.8 : 1 })
          }}
        >
          <WandSparkles />
          根据内容推荐排版
        </button>
      </div>
    </>
  )
}

export function Visibility({ draft, save }: { draft: Workspace; save: (w: Workspace) => void }) {
  return (
    <div className="visibility">
      {draft.resumes.map(({ lang }) => {
        const selected = draft.visible.includes(lang)
        return (
          <label key={lang}>
            <input
              type="checkbox"
              checked={selected}
              disabled={selected && draft.visible.length === 1}
              onChange={() =>
                save({
                  ...draft,
                  visible: selected ? draft.visible.filter((l) => l !== lang) : [...draft.visible, lang],
                })
              }
            />
            {languages[lang]}
            {draft.visible[0] === lang && <small>默认</small>}
          </label>
        )
      })}
    </div>
  )
}
export function Versions({
  draft,
  save,
  translate,
}: {
  draft: Workspace
  save: (w: Workspace) => void
  translate: (l: Lang) => void
}) {
  const available = (Object.keys(languages) as Lang[]).filter((l) => !draft.resumes.some((r) => r.lang === l))
  const [target, set] = useState<Lang>(available[0])
  const lang = available.includes(target) ? target : available[0]
  const current = draft.resumes.find((r) => r.lang === draft.current)!
  function copy() {
    const sections = current.sections.map((s) => ({
      ...s,
      title: s.title === label(s.kind, current.lang) ? label(s.kind, lang) : s.title,
    }))
    save({ ...draft, current: lang, resumes: [...draft.resumes, { ...current, lang, sections }] })
  }
  return (
    <>
      <h2>语言版本</h2>
      <p>各版本可单独编辑，切换版本不会覆盖原文。</p>
      {draft.resumes.map((r) => (
        <div className="version" key={r.lang}>
          <button onClick={() => save({ ...draft, current: r.lang })}>
            <Languages />
            {languages[r.lang]}
            {r.lang === draft.current && <Check />}
          </button>
          <IconButton
            title="删除版本"
            disabled={draft.resumes.length === 1}
            onClick={() => {
              if (!confirm('删除 ' + languages[r.lang] + ' 版本？')) return
              const resumes = draft.resumes.filter((v) => v.lang !== r.lang)
              const visible = draft.visible.filter((l) => l !== r.lang)
              save({
                ...draft,
                current: draft.current === r.lang ? resumes[0].lang : draft.current,
                resumes,
                visible: visible.length ? visible : [resumes[0].lang],
              })
            }}
          >
            <Trash2 />
          </IconButton>
        </div>
      ))}
      {!!available.length && (
        <div className="stack language-add">
          <label>
            从 {languages[draft.current]} 添加版本
            <select value={lang} onChange={(e) => set(e.target.value as Lang)}>
              {available.map((l) => (
                <option key={l} value={l}>
                  {languages[l]}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button className="secondary" onClick={copy}>
              <Plus />
              复制排版和内容
            </button>
            <button className="primary" onClick={() => translate(lang)}>
              <WandSparkles />
              AI 翻译
            </button>
          </div>
        </div>
      )}
      <h3>网页保留版本</h3>
      <p>按勾选顺序显示，首个版本为默认语言。</p>
      <Visibility draft={draft} save={save} />
    </>
  )
}
