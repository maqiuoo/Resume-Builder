import { languages, label, type Resume } from './model.ts'
import { contacts, escape, icons, renderItem, renderResume, visible } from './render.ts'

export type SiteAssets = { css: string; script: string }

const themeLabels = {
  en: 'Dark mode',
  zh: '深色模式',
  ja: 'ダークモード',
  fr: 'Mode sombre',
  de: 'Dunkelmodus',
  es: 'Modo oscuro',
  ko: '다크 모드',
}

function icon(path: string) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
}

function portfolio(r: Resume, options: string) {
  const { name, role, github, location } = r.identity
  const account = github
    .trim()
    .replace(/^(?:https?:\/\/)?github\.com\/|^@/i, '')
    .replace(/\/$/, '')
  const brand = account ? '@' + account : name
  const sections = visible(r)
  const intro = sections.find((s) => s.kind === 'profile')
  const occurrences = new Map<string, number>()
  const outline = sections
    .filter((s) => s !== intro)
    .sort((a, b) => Number(b.kind === 'projects') - Number(a.kind === 'projects'))
    .map((s) => {
      const occurrence = occurrences.get(s.kind) ?? 0
      occurrences.set(s.kind, occurrence + 1)
      return {
        ...s,
        id: r.lang + '-' + s.kind + '-' + occurrence,
        heading: escape(s.title.trim() || label(s.kind, r.lang)),
      }
    })
  const nav = outline
    .slice(0, 3)
    .map((s) => `<a href="#${s.id}">${s.heading}</a>`)
    .join('')
  const details = contacts(r)
    .filter(([key]) => key !== 'location')
    .map(([key, value, href]) => {
      const text = key === 'github' ? 'GitHub' : value
      const content = icon(icons[key]) + escape(text)
      return href
        ? `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${content}</a>`
        : `<span>${content}</span>`
    })
    .reverse()
    .join('')
  const content = outline
    .map((s) => {
      const items = s.items.map((item) => renderItem(item, s.kind)).join('')
      return `<section class="${s.kind}" id="${s.id}"><h2>${s.heading}</h2><div class="entries">${items}</div></section>`
    })
    .join('')
  const { color, size, spacing } = r.style
  const hasIntro = name || role || intro || details || location
  return `<div class="portfolio" style="--ink:${color};--gap:${spacing};font-size:${size + 2}px">
    <header class="mast">
      <a class="brand" href="#${r.lang}">${escape(brand)}</a>
      <nav>${nav}</nav>
      <div class="tools">
        ${options ? `<select aria-label="Language">${options}</select>` : ''}
        <button class="theme" type="button" aria-label="${themeLabels[r.lang]}" aria-pressed="false" title="${themeLabels[r.lang]}">
          ${icon('M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z')}
          ${icon('M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 19l-1.5-1.5M5 19l1.5-1.5M19 5l-1.5 1.5')}
        </button>
        <button type="button" class="pdf">${icon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')} PDF</button>
      </div>
    </header>
    <div class="hero"${hasIntro ? '' : ' hidden'}>
      <div class="summary">
        ${name ? `<h1>${escape(name)}</h1>` : ''}
        ${role ? `<div class="role">${escape(role)}</div>` : ''}
        ${intro ? intro.items.map((i) => renderItem(i, 'profile')).join('') : ''}
        ${details ? `<address>${details}</address>` : ''}
      </div>
      <figure>
        <canvas width="1000" height="560" aria-hidden="true"></canvas>
        ${location ? `<figcaption>${icon(icons.location)}${escape(location)}</figcaption>` : ''}
      </figure>
    </div>
    ${content}
    <footer><span>${escape(name || brand)}</span><a href="#${r.lang}" aria-label="↑">${icon('M12 21V4M5 11l7-7 7 7')}</a></footer>
  </div>`
}

export function renderSite(resumes: Resume[], assets: SiteAssets) {
  const first = resumes[0]
  const description =
    visible(first)
      .find((s) => s.kind === 'profile')
      ?.items[0]?.body.trim() || first.identity.role
  const options =
    resumes.length > 1
      ? resumes.map((r) => `<option value="${r.lang}">${languages[r.lang]}</option>`).join('')
      : ''
  const pages = resumes
    .map(
      (r, i) => `<main id="${r.lang}"${i ? ' hidden' : ''}>${portfolio(r, options)}${renderResume(r)}</main>`,
    )
    .join('')
  return `<!doctype html><!-- Folio resume -->
<html lang="${first.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(first.identity.name || first.identity.role)}</title>
${description ? `<meta name="description" content="${escape(description.slice(0, 200))}">` : ''}
<style>${assets.css}</style></head><body>
${pages}
<script>${assets.script}</script></body></html>`
}
