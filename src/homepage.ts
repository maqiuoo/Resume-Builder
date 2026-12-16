import type { Resume } from './model'
import { renderSite } from './site'
import paper from './paper.css?raw'
import site from './site.css?raw'
import script from './site-runtime.js?raw'

export function homepage(resumes: Resume[]) {
  return renderSite(resumes, { css: paper + site, script })
}
