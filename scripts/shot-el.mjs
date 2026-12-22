// Captura de un elemento: node scripts/shot-el.mjs <url> <selector> <out> [width]
import { chromium } from 'playwright'
const [url, sel, out, w = '1440'] = process.argv.slice(2)
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await b.newPage({ viewport: { width: Number(w), height: 1000 }, deviceScaleFactor: 2 })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const el = page.locator(sel).first()
await el.scrollIntoViewIfNeeded()
await page.waitForTimeout(400)
await el.screenshot({ path: out })
if (errors.length) console.log('ERRORES:\n' + errors.join('\n'))
await b.close()
