// A deterministic pen-plot landscape, drawn locally even in an offline export.
function drawTerrain(canvas) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const style = getComputedStyle(canvas)
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#ef7441'
  ctx.beginPath()
  ctx.arc(678, 156, 99, 0, 2 * Math.PI)
  ctx.fill()

  // Each line occludes the previous ridges, like a stack of paper cutouts.
  ctx.fillStyle = style.backgroundColor
  ctx.strokeStyle = style.color
  const hill = (x, y) => Math.exp(-x * x - y * y)
  for (let row = 0; row < 80; row++) {
    const z = row / 79
    ctx.lineWidth = 1.2 + z
    ctx.beginPath()
    for (let x = 0; x <= width; x += 2) {
      const u = x / width
      const ridge =
        305 * hill((u - 0.43 + z * 0.22) * 6.2, (z - 0.23) * 4) +
        162 * hill((u - 0.71 - z * 0.15) * 6, (z - 0.22) * 5) +
        140 * hill((u - 0.65 + z * 0.17) * 5.3, (z - 0.63) * 5) +
        88 * hill((u - 0.12 - z * 0.18) * 6, (z - 0.61) * 6)
      const ripple =
        Math.sin(21 * u + z * 7) * 0.1 + Math.sin(52 * u - z * 8) * 0.04 + Math.sin(126 * u + z * 12) * 0.012
      const y = 292 + 245 * z + 18 * Math.cos(u * 12 + z * 6) - ridge * (1 + ripple)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(width, height + 20)
    ctx.lineTo(0, height + 20)
    ctx.fill()
    ctx.stroke()
  }
}

const pages = Array.from(document.querySelectorAll('main'))
// Share the embedded photo with the print layout to keep multilingual pages small.
for (const page of pages) {
  const photo = page.querySelector('.paper img')
  if (photo) page.querySelector('.brand').prepend(photo.cloneNode())
}

function showPage() {
  const fragment = location.hash.slice(1)
  const anchor = document.getElementById(fragment) || document.getElementById(fragment.split('-')[0])
  const current = anchor?.closest('main') || pages[0]
  for (const page of pages) page.hidden = page !== current
  document.documentElement.lang = current.id
  document.title = current.querySelector('.summary h1, .role')?.textContent || ''
  const picker = current.querySelector('select')
  if (picker) picker.value = current.id
  const canvas = current.querySelector('canvas')
  if (!canvas.dataset.drawn) {
    drawTerrain(canvas)
    canvas.dataset.drawn = 'true'
  }
  if (anchor) anchor.scrollIntoView()
}

for (const picker of document.querySelectorAll('select')) {
  picker.addEventListener('change', () => {
    location.hash = picker.value
  })
}
for (const button of document.querySelectorAll('.pdf')) {
  button.addEventListener('click', () => window.print())
}
const themes = document.querySelectorAll('.theme')
function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark)
  for (const control of themes) control.setAttribute('aria-pressed', String(dark))
  for (const canvas of document.querySelectorAll('main[hidden] canvas')) delete canvas.dataset.drawn
  drawTerrain(document.querySelector('main:not([hidden]) canvas'))
}
for (const button of themes) {
  button.addEventListener('click', () => setTheme(!document.documentElement.classList.contains('dark')))
}

// The editor replaces srcdoc on each edit. Preserve the reader's place in its sandbox.
if (location.href === 'about:srcdoc') {
  function remember() {
    parent.postMessage(
      { type: 'folio-preview', y: scrollY, dark: document.documentElement.classList.contains('dark') },
      '*',
    )
  }
  window.addEventListener('scroll', remember)
  for (const button of themes) button.addEventListener('click', remember)
  window.addEventListener('message', (event) => {
    if (event.source !== parent || typeof event.data?.y !== 'number') return
    if (event.data.dark) setTheme(true)
    window.scrollTo(0, event.data.y)
  })
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault()
      document.getElementById(link.hash.slice(1))?.scrollIntoView()
    })
  }
}
window.addEventListener('hashchange', showPage)
showPage()
