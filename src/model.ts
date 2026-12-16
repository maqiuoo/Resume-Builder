import { z } from 'zod'

export const languages = {
  en: 'English',
  zh: '简体中文',
  ja: '日本語',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  ko: '한국어',
}
export type Lang = keyof typeof languages
export const langSchema = z.enum(Object.keys(languages) as Lang[])

const labels = {
  en: [
    'Profile',
    'Experience',
    'Projects',
    'Education',
    'Skills',
    'Publications',
    'Awards',
    'Affiliations',
    'Posts',
    'Links',
    'Other',
  ],
  zh: [
    '个人简介',
    '工作经历',
    '项目经历',
    '教育背景',
    '专业技能',
    '论文发表',
    '荣誉奖项',
    '学会与协会',
    '文章与推文',
    '相关链接',
    '其他',
  ],
  ja: [
    '自己紹介',
    '職歴',
    'プロジェクト',
    '学歴',
    'スキル',
    '論文',
    '受賞歴',
    '所属学会',
    '投稿',
    'リンク',
    'その他',
  ],
  fr: [
    'Profil',
    'Expérience',
    'Projets',
    'Formation',
    'Compétences',
    'Publications',
    'Prix',
    'Associations',
    'Articles',
    'Liens',
    'Autres',
  ],
  de: [
    'Profil',
    'Berufserfahrung',
    'Projekte',
    'Ausbildung',
    'Kenntnisse',
    'Publikationen',
    'Auszeichnungen',
    'Mitgliedschaften',
    'Beiträge',
    'Links',
    'Sonstiges',
  ],
  es: [
    'Perfil',
    'Experiencia',
    'Proyectos',
    'Educación',
    'Habilidades',
    'Publicaciones',
    'Premios',
    'Asociaciones',
    'Artículos',
    'Enlaces',
    'Otros',
  ],
  ko: ['소개', '경력', '프로젝트', '학력', '기술', '논문', '수상', '학회', '게시물', '링크', '기타'],
}
export const kinds = [
  'profile',
  'experience',
  'projects',
  'education',
  'skills',
  'publications',
  'awards',
  'affiliations',
  'posts',
  'links',
  'custom',
] as const
export type Kind = (typeof kinds)[number]
export function label(kind: Kind, language: Lang) {
  return labels[language][kinds.indexOf(kind)]
}

const short = z.string().max(250)
export const itemSchema = z.object({
  title: short,
  subtitle: short,
  period: short,
  url: z.string().max(1500),
  body: z.string().max(12000),
})
export const sectionSchema = z.object({
  title: short,
  kind: z.enum(kinds),
  hidden: z.boolean(),
  items: z.array(itemSchema).max(60),
})
export const identitySchema = z.object({
  name: short,
  role: short,
  email: short,
  phone: short,
  location: short,
  website: short,
  github: short,
})
export const themes = {
  editorial: ['典雅', '衬线标题 · 通用履历'],
  column: ['侧栏', '双栏 · 技能与链接'],
  academic: ['学术', '紧凑单栏 · 论文与学会'],
  modern: ['现代', '醒目色块 · 精选作品'],
}
export const styleSchema = z.object({
  theme: z.enum(['editorial', 'column', 'academic', 'modern']),
  color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
  size: z.number().min(12).max(18),
  spacing: z.number().min(0.65).max(1.5),
})
export const resumeSchema = z.object({
  lang: langSchema,
  identity: identitySchema,
  photo: z
    .string()
    .max(100000)
    .regex(/^(?:data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)?$/),
  sections: z.array(sectionSchema).max(30),
  style: styleSchema,
})
export type Resume = z.infer<typeof resumeSchema>
export type Identity = Resume['identity']
export type Section = z.infer<typeof sectionSchema>
export type Item = z.infer<typeof itemSchema>
export type Theme = keyof typeof themes
export const workspaceSchema = z
  .object({
    title: short,
    current: langSchema,
    visible: z.array(langSchema).min(1),
    resumes: z.array(resumeSchema).min(1).max(Object.keys(languages).length),
  })
  .refine((w) => {
    const codes = new Set(w.resumes.map((r) => r.lang))
    return (
      codes.size === w.resumes.length && codes.has(w.current) && w.visible.every((code) => codes.has(code))
    )
  })
export type Workspace = z.infer<typeof workspaceSchema>
export const emptyItem: Item = { title: '', subtitle: '', period: '', url: '', body: '' }
export const emptyIdentity: Identity = {
  name: '',
  role: '',
  email: '',
  phone: '',
  location: '',
  website: '',
  github: '',
}
export const defaultStyle: Resume['style'] = { theme: 'editorial', color: '#146451', size: 14, spacing: 1 }

export function section(kind: Kind, lang: Lang, items: Item[] = [emptyItem]): Section {
  return { kind, title: label(kind, lang), items, hidden: false }
}

export function blank(lang: Lang): Workspace {
  return {
    title: '我的简历',
    current: lang,
    visible: [lang],
    resumes: [
      {
        lang,
        identity: emptyIdentity,
        photo: '',
        style: defaultStyle,
        sections: kinds.slice(0, 5).map((kind) => section(kind, lang)),
      },
    ],
  }
}

export function suggestTheme(resume: Resume): Theme {
  const content = resume.sections.filter(
    (s) => !s.hidden && s.items.some((i) => Object.values(i).some(Boolean)),
  )
  if (
    content.some((s) => ['publications', 'affiliations'].includes(s.kind)) ||
    JSON.stringify(content).length > 4200
  )
    return 'academic'
  if (content.filter((s) => ['skills', 'links', 'awards'].includes(s.kind)).length >= 2) return 'column'
  return content.length <= 3 ? 'modern' : 'editorial'
}
