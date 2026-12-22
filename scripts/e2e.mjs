// E2E de persistencia: lo que hacés en una lección sobrevive a recargar la página.
// Corre contra el build de producción (levanta `next start` en un puerto propio), o contra
// E2E_URL si está definida (por ejemplo, el dev server).
//   pnpm build && node scripts/e2e.mjs
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const PORT = 3123
const BASE = process.env.E2E_URL ?? `http://localhost:${PORT}`
const LESSON = '/m01/vectores'
const KEY = 'pg.store'

let server = null
if (!process.env.E2E_URL) {
  server = spawn('pnpm', ['--filter', '@pg/playground', 'exec', 'next', 'start', '-p', String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let log = ''
  server.stdout.on('data', (d) => (log += d))
  server.stderr.on('data', (d) => (log += d))
  const t0 = Date.now()
  for (;;) {
    try {
      if ((await fetch(BASE)).ok) break
    } catch {}
    if (Date.now() - t0 > 30000) {
      console.log(log)
      throw new Error('el servidor no arrancó')
    }
    await new Promise((r) => setTimeout(r, 250))
  }
}
const stop = () => {
  if (server) {
    try {
      process.kill(-server.pid)
    } catch {}
  }
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let failed = 0
const errors = []

async function newPage(ctx) {
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
  return page
}
async function open(page, path) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500) // hidratación + restaurar la sesión
}
/** Espera a que el debounce escriba. */
const settle = (page) => page.waitForTimeout(800)
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY)

async function check(name, fn) {
  const before = errors.length
  try {
    await fn()
    if (errors.length > before) throw new Error(errors.slice(before).join('\n'))
    console.log(`  ✓ ${name}`)
  } catch (e) {
    failed++
    console.log(`  ✗ ${name}\n    ${String(e.message ?? e).split('\n').join('\n    ')}`)
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg)
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await newPage(ctx)
  const kSlider = () => page.getByLabel(/k \(un escalar/)
  const isActive = async (label) => (await page.getByRole('button', { name: label, exact: true }).getAttribute('class')).includes('bg-white')

  await check('slider y comparación sobreviven a recargar', async () => {
    await open(page, LESSON)
    expect((await kSlider().inputValue()) === '1', 'k empieza en 1')
    await page.getByRole('button', { name: 'x e y', exact: true }).click()
    await page.waitForTimeout(900) // la comparación anima 0.7 s
    await kSlider().fill('1.5')
    await settle(page)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    expect((await kSlider().inputValue()) === '1.5', `k después de recargar: ${await kSlider().inputValue()}`)
    expect(await isActive('x e y'), 'la comparación "x e y" sigue activa')
  })

  await check('desafío en curso y pista revelada sobreviven a recargar', async () => {
    await page.getByRole('button', { name: 'Empezar' }).nth(1).click()
    await page.getByRole('button', { name: 'Pista' }).click()
    const hint = page.getByText('El marcador está del lado contrario de a')
    await hint.waitFor()
    await settle(page)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    expect(await hint.isVisible(), 'la pista sigue a la vista')
    expect(await page.getByText('Desafío 2', { exact: true }).isVisible(), 'el desafío 2 sigue activo')
    expect(await page.getByRole('button', { name: 'Otra pista' }).isVisible(), 'sigue la opción de otra pista')
    expect((await kSlider().inputValue()) === '1', 'el estado es el del desafío')
  })

  let caption = ''
  let nSteps = 0
  await check('el paso del modo explicación sobrevive a recargar (en pausa)', async () => {
    await page.getByRole('button', { name: /la explicación/ }).click()
    await page.getByRole('button', { name: 'Paso 3', exact: true }).click()
    await page.waitForTimeout(800)
    caption = (await page.locator('.pg-caption').textContent()) ?? ''
    nSteps = await page.getByRole('button', { name: /^Paso \d+$/ }).count()
    expect(caption.length > 10 && nSteps > 3, 'hay caption y pasos')
    await settle(page)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    expect((await page.locator('.pg-caption').textContent()) === caption, 'sigue en el paso 3')
    expect(await page.getByRole('button', { name: 'Reproducir' }).isVisible(), 'queda en pausa')
  })

  await check('la home ofrece "Continuar donde quedaste"', async () => {
    await open(page, '/')
    const link = page.getByRole('link', { name: /Continuar donde quedaste/ })
    expect(await link.isVisible(), 'falta el link')
    expect((await link.getAttribute('href')) === LESSON, 'apunta a la lección')
    expect(await page.getByText(`Explicación, paso 3 de ${nSteps}`).isVisible(), 'dice en qué paso quedó')
    await link.click()
    await page.waitForURL(BASE + LESSON)
    await page.waitForTimeout(500)
    expect((await page.locator('.pg-caption').textContent()) === caption, 'abre la lección donde quedó')
  })

  await check('"Reiniciar lección" pide confirmación (en la app) y deja la lección de cero', async () => {
    await page.getByRole('button', { name: 'Reiniciar lección' }).click()
    const dialog = page.getByRole('dialog', { name: '¿Reiniciar esta lección?' })
    await dialog.waitFor()
    await page.keyboard.press('Escape') // cancelar no borra nada
    await page.waitForTimeout(200)
    expect(!(await dialog.isVisible()), 'Escape cierra el diálogo')
    expect((await stored(page)).sessions['m01.01'], 'cancelar no borra la sesión')
    await page.getByRole('button', { name: 'Reiniciar lección' }).click()
    await dialog.getByRole('button', { name: 'Reiniciar lección' }).click()
    await page.waitForTimeout(300)
    expect(await page.getByRole('button', { name: 'Ver la explicación' }).isVisible(), 'vuelve al modo libre, desde el principio')
    expect((await kSlider().inputValue()) === '1', 'k vuelve a 1')
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    expect((await kSlider().inputValue()) === '1', 'y sigue en 1 después de recargar')
    expect(!(await stored(page)).sessions['m01.01'], 'no queda sesión guardada')
  })

  await check('"Borrar progreso" en la home borra todo, con confirmación', async () => {
    await kSlider().fill('2')
    await settle(page)
    await open(page, '/')
    await page.getByRole('button', { name: 'Borrar progreso' }).click()
    const dialog = page.getByRole('dialog', { name: '¿Borrar todo tu progreso?' })
    await dialog.getByRole('button', { name: 'Borrar progreso' }).click()
    await page.waitForTimeout(300)
    expect(!(await page.getByText('Continuar donde quedaste').isVisible()), 'ya no hay "Continuar"')
    const s = await stored(page)
    expect(Object.keys(s.sessions).length === 0 && Object.keys(s.progress).length === 0 && s.last === null, 'el storage quedó vacío')
  })

  await check('progreso de la versión vieja se migra', async () => {
    await page.evaluate(() => {
      localStorage.clear()
      localStorage.setItem('pg.progress.v1', JSON.stringify({ 'm01.01': { q: {}, c: { 'sum-target': true } } }))
    })
    await open(page, LESSON)
    expect(await page.getByText('1/', { exact: false }).first().isVisible(), 'se ve el progreso')
    const s = await stored(page)
    expect(s.v === 2 && s.progress['m01.01'].c['sum-target'] === true, 'quedó en el formato nuevo')
    expect((await page.evaluate(() => localStorage.getItem('pg.progress.v1'))) === null, 'la clave vieja se borró')
  })

  await check('datos rotos no rompen la página', async () => {
    await page.evaluate((k) => localStorage.setItem(k, '{"v":2,"progress":{'), KEY)
    await open(page, LESSON)
    expect(await page.getByRole('heading', { level: 1 }).isVisible(), 'la lección se ve')
    expect((await page.evaluate(() => localStorage.getItem('pg.store.backup'))) === '{"v":2,"progress":{', 'se guardó un respaldo')
    await kSlider().fill('0.5')
    await settle(page)
    expect((await stored(page)).sessions['m01.01'].state.k === 0.5, 'y vuelve a guardar normalmente')
  })
  await ctx.close()

  await check('sin localStorage: funciona en memoria y avisa', async () => {
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    await ctx2.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('bloqueado', 'SecurityError')
        },
      })
    })
    const p2 = await newPage(ctx2)
    await open(p2, LESSON)
    expect(await p2.getByText('Este navegador no deja guardar datos').isVisible(), 'muestra el aviso')
    await p2.getByLabel(/k \(un escalar/).fill('2')
    expect((await p2.getByLabel(/k \(un escalar/).inputValue()) === '2', 'la demo sigue andando')
    await ctx2.close()
  })
} finally {
  await browser.close()
  stop()
}

if (failed) {
  console.log(`E2E: ${failed} fallaron`)
  process.exit(1)
}
console.log('e2e ok')
