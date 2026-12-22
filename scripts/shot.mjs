// Captura de pantalla de una página del playground (uso interno / smoke visual).
// node scripts/shot.mjs <url> <out.png> [--play=<segundos>] [--full] [--click=<texto>] [--width=1440] [--height=1000]
import { chromium } from 'playwright'

const [url, out, ...flags] = process.argv.slice(2)
const opt = Object.fromEntries(flags.map((f) => f.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]))
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: Number(opt.width ?? 1440), height: Number(opt.height ?? 1000) }, deviceScaleFactor: 2 })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
if (opt.click) {
  for (const label of String(opt.click).split('|')) {
    await page.getByRole('button', { name: label }).first().click()
    await page.waitForTimeout(300)
  }
}
if (opt.play) {
  await page.getByRole('button', { name: /Ver la explicación/ }).first().click()
  await page.waitForTimeout(Number(opt.play) * 1000)
  const pause = page.getByRole('button', { name: 'Pausa' })
  if (await pause.count()) await pause.click()
}
if (opt.scroll) await page.evaluate((y) => window.scrollTo(0, y), Number(opt.scroll))
await page.waitForTimeout(300)
await page.screenshot({ path: out, fullPage: Boolean(opt.full) })
if (errors.length) console.log('ERRORES:\n' + errors.join('\n'))
await browser.close()
