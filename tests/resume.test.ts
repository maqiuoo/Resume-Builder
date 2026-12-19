import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, emptyItem, section, workspaceSchema, type Resume } from '../src/model.ts'
import { renderResume, markdown } from '../src/render.ts'
import { renderSite } from '../src/site.ts'
import { readFileSync } from 'node:fs'
import { generate } from '../server/ai.ts'
import { evidence, publish, sourceSchema } from '../server/github.ts'

const assets = {
  css: readFileSync('src/paper.css', 'utf8') + readFileSync('src/site.css', 'utf8'),
  script: readFileSync('src/site-runtime.js', 'utf8'),
}

function example(): Resume {
  const r = blank('en').resumes[0]
  return {
    ...r,
    identity: { ...r.identity, name: 'Ada', email: 'ada@example.org' },
    sections: [
      section('projects', 'en', [
        { ...emptyItem, title: 'Project | A', url: 'https://example.com', body: 'Design\nEngineering' },
      ]),
      { ...section('awards', 'en', [{ ...emptyItem, title: 'PRIVATE' }]), hidden: true },
      section('links', 'en'),
    ],
  }
}

test('empty and hidden sections never reach public formats', () => {
  const resume = example()
  for (const output of [
    renderResume(resume),
    renderSite([resume], assets),
    markdown(resume),
    markdown(resume, true),
  ]) {
    assert.doesNotMatch(output, /PRIVATE|Links|Awards/)
    assert.match(output, /Engineering/)
  }
  assert.match(markdown(resume, true), /Project \| Description \| Date/)
  assert.match(markdown(resume, true), /Project \\\| A/)
  assert.doesNotMatch(markdown(resume), /<br>/)
})

test('site switches languages and escapes user content', () => {
  const r = example()
  r.identity.name = '<Ada & Co>'
  const site = renderSite([r, blank('ja').resumes[0]], assets)
  assert.match(site, /&lt;Ada &amp; Co&gt;/)
  assert.match(site, /<main id="ja" hidden>/)
  assert.match(site, /日本語/)
  assert.match(site, /lang="en"/)
  assert.doesNotMatch(renderSite([r], assets), /<select/)
})

test('portfolio promotes projects and preserves the original order in the printable resume', () => {
  const r = example()
  r.photo = 'data:image/jpeg;base64,AAAA'
  r.sections.unshift(section('experience', 'en', [{ ...emptyItem, title: 'Engineer' }]))
  r.sections.push(section('profile', 'en', [{ ...emptyItem, body: 'I build A & B.' }]))
  r.sections.push(section('projects', 'en', [{ ...emptyItem, title: 'Second project' }]))
  const html = renderSite([r], assets)
  const [portfolio, paper] = html.split('<div class="paper ')
  assert.match(portfolio, /name="description" content="I build A &amp; B\."/)
  assert.match(portfolio, /href="#en-projects-0"/)
  assert.match(portfolio, /id="en-projects-1"/)
  assert.match(portfolio, /I build A &amp; B\.<\/p>.*Project \| A.*Second project.*Engineer/s)
  assert.match(paper, /Engineer.*Project \| A.*I build A &amp; B/s)
  assert.equal(html.match(/data:image\/jpeg/g)?.length, 1)
})

test('a writing-only homepage omits empty project navigation and private metadata', () => {
  const r = blank('zh').resumes[0]
  r.sections.push(section('posts', 'zh', [{ ...emptyItem, title: '编译器笔记' }]))
  r.sections.push({ ...section('profile', 'zh', [{ ...emptyItem, body: 'PRIVATE' }]), hidden: true })
  const site = renderSite([r], assets)
  assert.match(site, /href="#zh-posts-0">文章与推文/)
  assert.doesNotMatch(site, /PRIVATE|href="#zh-projects|name="description"/)
})

test('a shared experience link survives inserting a project above it', () => {
  const r = blank('zh').resumes[0]
  r.sections = [section('experience', 'zh', [{ ...emptyItem, title: '软件工程师' }])]
  const en = example()
  const link = 'href="#zh-experience-0"'
  assert.ok(renderSite([en, r], assets).includes(link))
  r.sections.push(section('projects', 'zh', [{ ...emptyItem, title: 'Orbit' }]))
  const site = renderSite([en, r], assets)
  assert.ok(site.includes(link))
  assert.match(site, /id="zh-experience-0"/)
})

test('invalid drafts and file selections fail at the boundary', () => {
  const w = blank('zh')
  assert.throws(() => workspaceSchema.parse({ ...w, visible: ['ja'] }))
  assert.throws(() => workspaceSchema.parse({ ...w, resumes: [...w.resumes, ...w.resumes] }))
  assert.throws(() => sourceSchema.parse({ repo: 'owner/project', paths: [] }))
  assert.throws(() => sourceSchema.parse({ repo: 'owner/project', paths: ['.env'] }))
})

const input = {
  apiKey: 'placeholder',
  lang: 'zh',
  notes: '',
  model: '',
  mode: 'projects',
  sources: [{ repo: 'demo/library', paths: ['docs/guide.md'] }],
} as const
const file = (text: string) => ({
  encoding: 'base64',
  path: 'docs/guide.md',
  size: text.length,
  content: Buffer.from(text).toString('base64'),
})
function completion(answer: unknown) {
  return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] })
}

test('public generation and translation never fall back to a deployment key', async (t) => {
  const previous = process.env.AI_API_KEY
  process.env.AI_API_KEY = 'unused-placeholder'
  t.after(() => {
    if (previous === undefined) delete process.env.AI_API_KEY
    else process.env.AI_API_KEY = previous
  })
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}))
  for (const mode of ['generate', 'projects', 'translate'] as const) {
    const request = { ...input, mode, apiKey: ' ', notes: 'Example', sources: [], original: example() }
    await assert.rejects(generate(request, ''), /API Key/)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('AI gets only selected bodies and metadata, appending only projects', async (t) => {
  const urls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    urls.push(path)
    if (path === '/repos/demo/library') return Response.json({ description: 'A library' })
    if (path === '/repos/demo/library/contents/docs/guide.md') return Response.json(file('chosen text'))
    assert.ok(path.endsWith('/chat/completions'))
    const payload = JSON.parse(String(init.body))
    assert.match(payload.messages[1].content, /chosen text/)
    assert.doesNotMatch(payload.messages[1].content, /placeholder/)
    return completion({
      sections: [
        { kind: 'projects', items: [{ title: '示例' }] },
        { kind: 'profile', items: [{ body: 'extra' }] },
      ],
    })
  })
  const result = await generate(
    { ...input, sources: [{ repo: 'demo/library', paths: ['docs/guide.md'], analyze: true }] },
    '',
  )
  assert.equal(urls.length, 3)
  assert.deepEqual(result.sections, [section('projects', 'zh', [{ ...emptyItem, title: '示例' }])])
})

test('automatic analysis adds only docs and manifest to the default README', async (t) => {
  const fetched: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const path = new URL(url).pathname
    if (path.endsWith('/HEAD'))
      return Response.json({
        tree: ['docs/intro.md', 'src/unused.ts', 'package.json'].map((path) => ({
          path,
          size: 3,
          type: 'blob',
        })),
      })
    if (path.endsWith('/library')) return Response.json({})
    fetched.push(path)
    return Response.json(file('abc'))
  })
  await evidence({ repo: 'demo/library', analyze: true }, '')
  assert.deepEqual(fetched, [
    '/repos/demo/library/readme',
    '/repos/demo/library/contents/docs/intro.md',
    '/repos/demo/library/contents/package.json',
  ])
})

test('translation preserves contacts, links, order and hidden flags', async (t) => {
  const original = example()
  t.mock.method(globalThis, 'fetch', async () =>
    completion({
      identity: { role: '工程师' },
      sections: original.sections.map((s) => ({ ...s, hidden: false, items: [{ title: '译文' }] })),
    }),
  )
  const output = await generate({ ...input, sources: [], mode: 'translate', original }, '')
  assert.equal(output.identity.email, original.identity.email)
  assert.equal(output.sections[0].items[0].url, 'https://example.com')
  assert.equal(output.sections[1].hidden, true)
  assert.equal(output.sections[0].items[0].body, original.sections[0].items[0].body)
})

test('incomplete translation is rejected before replacing a draft', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    completion({ sections: [{ kind: 'projects', items: [{}] }] }),
  )
  await assert.rejects(
    generate({ ...input, sources: [], mode: 'translate', original: example() }, ''),
    /遗漏/,
  )
})

test('Pages retry after a failed activation creates no duplicate commit, later sync uses SHA', async (t) => {
  let repo = false
  let pages = false
  let saved = ''
  let attempts = 0
  let writes = 0
  const site = { html_url: 'https://demo.github.io/cv/', source: { branch: 'trunk', path: '/' } }
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    const method = init.method
    const body = init.body && JSON.parse(String(init.body))
    const metadata = {
      default_branch: 'trunk',
      owner: { login: 'demo' },
      has_pages: pages,
      html_url: 'https://github.com/demo/cv',
    }
    if (path === '/user') return Response.json({ login: 'demo' })
    if (path === '/repos/demo/cv') return repo ? Response.json(metadata) : new Response(null, { status: 404 })
    if (path === '/user/repos') {
      assert.equal(method, 'POST')
      assert.equal(body.name, 'cv')
      repo = true
      return Response.json(metadata)
    }
    if (path.endsWith('/contents/index.html')) {
      if (method === 'GET') return Response.json({ sha: 'prev', content: saved })
      assert.equal(body.sha, writes ? 'prev' : undefined)
      saved = body.content
      writes++
      return Response.json({})
    }
    assert.ok(path.endsWith('/pages'))
    if (method === 'POST') {
      assert.deepEqual(body.source, site.source)
      if (!attempts++) return new Response(null, { status: 403 })
      pages = true
    }
    return Response.json(site)
  })
  const r = example()
  await assert.rejects(publish('', 'cv', [r], assets), /已提交/)
  assert.equal((await publish('', 'cv', [r], assets)).changed, false)
  r.identity.name = 'Grace'
  const updated = await publish('', 'cv', [r], assets)
  assert.equal(updated.url, site.html_url)
  assert.equal(updated.changed, true)
  assert.equal(writes, 2)
  assert.doesNotMatch(Buffer.from(saved, 'base64').toString(), /PRIVATE/)
})

test('a pre-existing homepage cannot be overwritten', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.method, 'GET')
    if (url.endsWith('/user')) return Response.json({ login: 'demo' })
    if (url.endsWith('/index.html')) return Response.json(file('<html>Portfolio</html>'))
    return Response.json({ owner: { login: 'demo' }, default_branch: 'main' })
  })
  await assert.rejects(publish('', 'cv', [example()], assets), /已有其他首页/)
})

test('translation accepts an empty module after the last item has been deleted', async (t) => {
  const original = example()
  original.sections[0].items = []
  t.mock.method(globalThis, 'fetch', async () => completion(original))
  const output = await generate({ ...input, sources: [], mode: 'translate', original }, '')
  assert.deepEqual(output.sections[0].items, [])
})
