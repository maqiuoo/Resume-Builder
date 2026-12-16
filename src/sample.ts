import { emptyItem, blank, section, workspaceSchema, type Workspace } from './model'
import portrait from './portrait.jpg?inline'

export function sample(): Workspace {
  const draft = blank('en')
  const resume = draft.resumes[0]
  draft.title = '产品设计师简历'
  resume.photo = portrait
  resume.identity = {
    name: 'Alex Morgan',
    role: 'Senior Product Designer',
    location: 'San Francisco, CA',
    email: 'alex@morgan.design',
    phone: '',
    website: 'alexmorgan.design',
    github: 'alexmorgan',
  }
  resume.sections = [
    section('profile', 'en', [
      {
        ...emptyItem,
        body: 'Product designer with 7+ years of experience building intuitive digital experiences for developer tools and SaaS products. I turn complex workflows into simple, accessible interfaces.',
      },
    ]),
    section('experience', 'en', [
      {
        ...emptyItem,
        title: 'Senior Product Designer',
        subtitle: 'Linear',
        period: '2022 – Present',
        body: 'Led the redesign of project planning tools, reducing time to create a project by 32%.\nBuilt a design system with 80+ components in collaboration with engineering.',
      },
      {
        ...emptyItem,
        title: 'Product Designer',
        subtitle: 'Figma',
        period: '2019 – 2022',
        body: 'Designed onboarding for new teams, increasing activation by 24%.\nPartnered with researchers to improve real-time collaboration for distributed teams.',
      },
    ]),
    section('projects', 'en', [
      {
        ...emptyItem,
        title: 'Orbit Design System',
        url: 'https://github.com/alexmorgan/orbit',
        period: '2024',
        body: 'An open-source component library for building accessible, consistent web applications.',
      },
      {
        ...emptyItem,
        title: 'Layers',
        url: 'https://example.com',
        period: '2023',
        body: 'A Figma plugin that automates layer organization and naming for design teams.',
      },
    ]),
    section('education', 'en', [
      {
        ...emptyItem,
        title: 'BFA, Interaction Design',
        subtitle: 'California College of the Arts',
        period: '2015 – 2019',
      },
    ]),
    section('skills', 'en', [
      { ...emptyItem, body: 'Product strategy, Prototyping, Design systems, Figma, React, TypeScript' },
    ]),
  ]
  return workspaceSchema.parse(draft)
}
