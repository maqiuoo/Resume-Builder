import { emptyItem, blank, section, workspaceSchema, type Workspace } from './model'
import portrait from './portrait.jpg?inline'

export function sample(): Workspace {
  const draft = blank('en')
  const resume = draft.resumes[0]
  draft.title = '软件工程师主页'
  resume.photo = portrait
  resume.identity = {
    name: 'Alex Morgan',
    role: 'Senior Software Engineer',
    location: 'San Francisco, CA',
    email: 'alex@example.com',
    phone: '',
    website: '',
    github: 'alexmorgan',
  }
  resume.sections = [
    section('profile', 'en', [
      {
        ...emptyItem,
        body: 'I build developer tools and distributed systems. Lately I’ve been working on faster local builds and making production traces easier to read.',
      },
    ]),
    section('experience', 'en', [
      {
        ...emptyItem,
        title: 'Senior Software Engineer',
        subtitle: 'Linear',
        period: '2022 – Present',
        body: 'Built a distributed build cache that cut median CI time from 12 to 5 minutes.\nIntroduced trace-based debugging across the sync service and its background workers.',
      },
      {
        ...emptyItem,
        title: 'Software Engineer',
        subtitle: 'Figma',
        period: '2019 – 2022',
        body: 'Built the event pipeline that kept collaborative editing sessions in sync.\nWrote a deterministic replay tool to reproduce hard-to-isolate network failures.',
      },
    ]),
    section('projects', 'en', [
      {
        ...emptyItem,
        title: 'Orbit',
        subtitle: 'Rust, WebAssembly',
        url: 'https://github.com/alexmorgan/orbit',
        period: '2024',
        body: 'A single-binary build cache that shares compiled artifacts across local machines and CI workers.',
      },
      {
        ...emptyItem,
        title: 'Tracekit',
        subtitle: 'TypeScript, OpenTelemetry',
        url: 'https://github.com/alexmorgan/tracekit',
        period: '2023',
        body: 'A trace explorer that turns raw spans into a timeline you can filter and share with your team.',
      },
    ]),
    section('education', 'en', [
      {
        ...emptyItem,
        title: 'BS, Computer Science',
        subtitle: 'University of California, Berkeley',
        period: '2015 – 2019',
      },
    ]),
    section('skills', 'en', [
      { ...emptyItem, body: 'Rust, Go, TypeScript, PostgreSQL, Kubernetes, OpenTelemetry' },
    ]),
  ]
  resume.sections[2].title = 'Selected projects'
  return workspaceSchema.parse(draft)
}
