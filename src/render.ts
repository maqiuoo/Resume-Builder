import { languages, type Resume, type Section, type Item } from './model.ts'

const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
function link(input: string) {
  if (!input.trim()) return ''
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : 'https://' + input)
    return url.hostname.includes('.') && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}
const icons = {
  email: 'M3 5h18v14H3z M3 6l9 7 9-7',
  phone: 'M5 3h4l2 5-3 2q2 4 6 6l2-3 5 2v4q0 3-5 2Q5 18 3 7q-1-4 2-4Z',
  location: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  website: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  github:
    'M9 22v-3c-4 1-4-2-6-2m12 5v-4q0-1-.8-2c4-.5 7-2 7-7 0-1-.4-2-1.5-3.2Q20 4 19 2q-2 0-4 1.3a13 13 0 0 0-6 0Q7 2 5 2q-1 2-.5 4Q3 7 3 9c0 5 3 6.5 7 7q-1 1-1 2',
}
function contacts(r: Resume) {
  const { email, phone, location, website, github } = r.identity
  const account = github.replace(/^(?:https?:\/\/)?github\.com\/|^@/i, '')
  const fields: [keyof typeof icons, string, string][] = [
    ['email', email, 'mailto:' + email],
    ['phone', phone, 'tel:' + phone],
    ['location', location, ''],
    ['website', website.replace(/^https?:\/\//, ''), link(website)],
    ['github', account && 'github.com/' + account, link('github.com/' + account)],
  ]
  return fields.filter(([, value]) => value.trim())
}
function visible(r: Resume) {
  return r.sections
    .filter((s) => !s.hidden)
    .map((s) => ({
      ...s,
      items: s.items.filter((i) => Object.values(i).some((v) => v.trim())),
    }))
    .filter((s) => s.items.length)
}
function renderItem(item: Item, kind: Section['kind']) {
  const url = link(item.url)
  const title = escape(item.title || item.url)
  const name = url
    ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${title} <small>↗</small></a>`
    : title
  const head =
    name || item.period || item.subtitle
      ? `<header><strong>${name}</strong>${item.subtitle ? `<span>${escape(item.subtitle)}</span>` : ''}<time>${escape(item.period)}</time></header>`
      : ''
  const body = escape(item.body.trim())
  let detail = body && `<p>${body}</p>`
  if (body && kind === 'skills') {
    detail = `<div class="tags">${body
      .split(/[,，、\n]/)
      .filter((v) => v.trim())
      .map((v) => `<span>${v.trim()}</span>`)
      .join('')}</div>`
  } else if (body && (kind === 'experience' || (kind === 'projects' && body.includes('\n')))) {
    detail = `<ul>${body
      .split('\n')
      .filter((v) => v.trim())
      .map((v) => `<li>${v.replace(/^[-•]\s*/, '')}</li>`)
      .join('')}</ul>`
  }
  return `<article>${head}${detail}</article>`
}

export function renderResume(r: Resume) {
  const { theme, color, size, spacing } = r.style
  const { name, role } = r.identity
  const info = contacts(r)
    .map(([key, value, href]) => {
      const icon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="${icons[key]}"/></svg>`
      return `<div>${icon}${href ? `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(value)}</a>` : escape(value)}</div>`
    })
    .join('')
  const contact = info ? `<address>${info}</address>` : ''
  const main: string[] = []
  const side: string[] = []
  for (const s of visible(r)) {
    const target =
      theme === 'column' && ['skills', 'links', 'education', 'affiliations', 'awards'].includes(s.kind)
        ? side
        : main
    target.push(
      `<section>${s.title ? `<h2>${escape(s.title)}</h2>` : ''}${s.items.map((i) => renderItem(i, s.kind)).join('')}</section>`,
    )
  }
  const split = theme === 'column' && main.length && (side.length || info)
  const picture = r.photo ? `<img alt="" src="${escape(r.photo)}">` : ''
  return `<div class="paper ${theme}" lang="${r.lang}" style="--ink:${color};--gap:${spacing};font-size:${size}px">
    <div class="intro">${picture}<div class="bio"><h1>${escape(name)}</h1><b>${escape(role)}</b></div>${split ? '' : contact}</div>
    ${split ? `<div class="columns"><aside>${contact}${side.join('')}</aside><div>${main.join('')}</div></div>` : main.join('') + side.join('')}
  </div>`
}

export function renderSite(resumes: Resume[], css: string) {
  const first = resumes[0]
  const options = resumes.map((r) => `<option value="${r.lang}">${languages[r.lang]}</option>`).join('')
  const pages = resumes
    .map((r, i) => `<main id="${r.lang}"${i ? ' hidden' : ''}>${renderResume(r)}</main>`)
    .join('')
  return `<!doctype html><!-- Folio resume -->
<html lang="${first.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(first.identity.name)}</title>
<style>${css}
body{margin:0;background:#eff1f0}
main,.bar{max-width:794px;margin:auto}
.bar{display:flex;justify-content:end;gap:12px;padding:16px}
.bar>*{padding:7px 12px;background:white;border:1px solid #dde2df;border-radius:6px;cursor:pointer;color:#153931}
@media print{.bar,main[hidden]{display:none}body{background:white}}
</style></head><body>
<div class="bar">${resumes.length > 1 ? `<select aria-label="Language">${options}</select>` : ''}<button onclick="window.print()">↓ PDF</button></div>
${pages}
<script>
const picker=document.querySelector('select');
if(picker){
  function show(){
    document.querySelectorAll('main').forEach(page=>page.hidden=page.id!==picker.value);
    document.documentElement.lang=picker.value;
    document.title=document.querySelector('main:not([hidden]) h1').textContent;
  }
  function sync(){
    const match=Array.from(picker.options).find(o=>o.value===location.hash.slice(1));
    picker.value=(match || picker.options[0]).value;
    show();
  }
  window.addEventListener('hashchange',sync);
  picker.onchange=()=>{show();location.hash=picker.value};
  sync();
}
</script></body></html>`
}

const md = (s: string) => escape(s).replace(/[\\`*_[\]|#~]/g, '\\$&')
const mdLink = (text: string, url: string) =>
  url ? `[${md(text)}](<${url.replace(/[\s<>]/g, encodeURIComponent)}>)` : md(text)
export function markdown(r: Resume, github = false) {
  const sections = visible(r).map((s) => {
    if (github && s.kind === 'projects') {
      const rows = s.items.map((item) => {
        const name = mdLink(item.title || item.url, link(item.url))
        const detail = [md(item.subtitle), md(item.body)].filter(Boolean).join(' · ').replaceAll('\n', '<br>')
        return '| ' + [name, detail, md(item.period)].join(' | ') + ' |'
      })
      const headers = {
        zh: '项目 | 描述 | 时间',
        en: 'Project | Description | Date',
        ja: 'プロジェクト | 概要 | 日付',
        fr: 'Projet | Description | Date',
        de: 'Projekt | Beschreibung | Datum',
        es: 'Proyecto | Descripción | Fecha',
        ko: '프로젝트 | 설명 | 날짜',
      }
      return ['## ' + md(s.title), '', '| ' + headers[r.lang] + ' |', '| --- | --- | ---: |', ...rows].join(
        '\n',
      )
    }
    const items = s.items
      .map((item) => {
        const name = mdLink(item.title || item.url, link(item.url))
        const heading = [name && '**' + name + '**', md(item.subtitle), md(item.period)]
          .filter(Boolean)
          .join(' · ')
        const body = md(item.body)
          .split('\n')
          .map((line) => (s.kind === 'experience' ? '- ' + line : line))
          .join('  \n')
        return [heading, item.body && body].filter(Boolean).join('\n\n')
      })
      .join('\n\n')
    return [s.title && '## ' + md(s.title), items].filter(Boolean).join('\n\n')
  })
  const intro = [md(r.identity.name), md(r.identity.role)].filter(Boolean).join(' · ')
  const info = contacts(r)
    .map(([, value, url]) => mdLink(value, url))
    .join(' · ')
  return [intro && '# ' + intro, info, github && '---', ...sections].filter(Boolean).join('\n\n') + '\n'
}
