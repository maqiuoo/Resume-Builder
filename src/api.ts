import type { Lang, Resume } from './model'

export type Config = { oauth: boolean; login?: string; ai: boolean; provider: string; model: string }
export type Credentials = { apiKey: string; model: string }
export type Data = Pick<Resume, 'identity' | 'sections'>
export type Source = { repo: string; paths?: string[]; analyze?: boolean }
export type Generation = {
  mode: 'generate' | 'translate' | 'projects'
  notes: string
  sources: Source[]
  lang: Lang
  original?: Data
}
export type Publication = { changed: boolean; url: string; repository: string }

export async function api<T>(endpoint: string, body?: unknown): Promise<T> {
  const res = await fetch(
    '/api/' + endpoint,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Folio': '1' },
          body: JSON.stringify(body),
        },
  )
  if (!res.ok) {
    const data = await res.json<{ error?: string }>()
    throw new Error(data.error || '操作失败，请重试。')
  }
  return res.json<T>()
}
export function download(name: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function resize(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 300
  const side = Math.min(bitmap.width, bitmap.height)
  canvas
    .getContext('2d')!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 300, 300)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.84)
}
