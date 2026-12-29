/**
 * pnpm gen:voice — genera la voz de las explicaciones narradas (una vez, al construir; nunca en el
 * navegador) y la deja commiteable:
 *
 *   apps/playground/public/voice/<lección>/<paso>-<hash>.mp3   un audio por paso
 *   apps/playground/src/voice/manifest.json                  duración y tiempos de cada palabra
 *
 * Cada audio se identifica por un hash de (texto + proveedor + voz + modelo + formato): si nada de
 * eso cambió, no se vuelve a pedir. Si cambió la narración de un paso, solo ese paso se regenera.
 *
 * Uso:
 *   pnpm gen:voice                 M01 (lo aprobado), con la clave que haya en el entorno
 *   pnpm gen:voice --estimate      solo cuenta caracteres y estima el costo (no llama a nada)
 *   pnpm gen:voice --only m01.03   una lección (o un módulo: --only m01)
 *   pnpm gen:voice --force         regenera aunque esté en caché
 *   pnpm gen:voice --voices        lista voces en español de ElevenLabs (para ELEVENLABS_VOICE_ID)
 *
 * Entorno (o un archivo .env en la raíz, que está en .gitignore):
 *   ELEVENLABS_API_KEY   preferido (tiempos exactos por palabra)
 *   OPENAI_API_KEY       alternativa (tiempos estimados)
 *   VOICE_PROVIDER       elevenlabs | openai, para forzar uno si hay las dos claves
 *   ELEVENLABS_VOICE_ID  (default: George, una voz prediseñada; ver --voices)
 *   ELEVENLABS_MODEL     (default: eleven_multilingual_v2)
 *   ELEVENLABS_FORMAT    (default: mp3_44100_64)
 *   OPENAI_TTS_MODEL     (default: gpt-4o-mini-tts)   OPENAI_TTS_VOICE (default: marin)
 *
 * Las claves solo viajan en el header de cada pedido: no se imprimen ni se escriben en ningún lado.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  estimateDuration, validateWalkthrough, voiceHash, voiceKey,
  type VoiceInfo, type VoiceManifest, type VoiceStep, type WalkthroughScript,
} from '../apps/playground/src/lib/walkthrough.ts'
import { costLines, elevenlabsTTS, formatManifest, openaiTTS, type TTSRequest, type TTSResult } from './voice-lib.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const APP = join(ROOT, 'apps/playground')
const LESSONS_DIR = join(APP, 'src/lessons')
const MANIFEST = join(APP, 'src/voice/manifest.json')
const PUBLIC = join(APP, 'public')
/** Lecciones en total (51 en M01–M04): para extrapolar el costo. */
const TOTAL_LESSONS = 51
/** Lo aprobado para generar. Otros módulos, solo pidiéndolo con --only. */
const DEFAULT_SCOPE = 'm01'

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(`--${name}`)
const option = (name: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}

function loadDotEnv() {
  for (const f of ['.env.local', '.env']) {
    const p = join(ROOT, f)
    if (existsSync(p)) process.loadEnvFile(p)
  }
}

async function loadScripts(): Promise<WalkthroughScript[]> {
  const out: WalkthroughScript[] = []
  for (const mod of readdirSync(LESSONS_DIR).filter((d) => /^m\d\d$/.test(d)).sort())
    for (const f of readdirSync(join(LESSONS_DIR, mod)).filter((x) => x.endsWith('.walkthrough.ts')).sort()) {
      const m = (await import(pathToFileURL(join(LESSONS_DIR, mod, f)).href)) as { default: WalkthroughScript }
      const errs = validateWalkthrough(m.default)
      if (errs.length) throw new Error(`${mod}/${f}:\n  ${errs.join('\n  ')}`)
      out.push(m.default)
    }
  return out
}

const readManifest = (): VoiceManifest => JSON.parse(readFileSync(MANIFEST, 'utf8')) as VoiceManifest

function chooseProvider(): { voice: VoiceInfo; tts: (r: TTSRequest) => Promise<TTSResult> } | null {
  const eleven = process.env.ELEVENLABS_API_KEY?.trim()
  const openai = process.env.OPENAI_API_KEY?.trim()
  const forced = process.env.VOICE_PROVIDER?.trim()
  if (eleven && forced !== 'openai') {
    const o = {
      key: eleven,
      voice: process.env.ELEVENLABS_VOICE_ID?.trim() || 'JBFqnCBsd6RMkjVDRZzb',
      model: process.env.ELEVENLABS_MODEL?.trim() || 'eleven_multilingual_v2',
      format: process.env.ELEVENLABS_FORMAT?.trim() || 'mp3_44100_64',
    }
    return { voice: { provider: 'elevenlabs', voice: o.voice, model: o.model, format: o.format }, tts: (r) => elevenlabsTTS(o, r) }
  }
  if (openai && forced !== 'elevenlabs') {
    const o = { key: openai, voice: process.env.OPENAI_TTS_VOICE?.trim() || 'marin', model: process.env.OPENAI_TTS_MODEL?.trim() || 'gpt-4o-mini-tts' }
    return { voice: { provider: 'openai', voice: o.voice, model: o.model, format: 'mp3' }, tts: (r) => openaiTTS(o, r) }
  }
  return null
}

async function listVoices() {
  const key = process.env.ELEVENLABS_API_KEY?.trim()
  if (!key) {
    console.error('Para listar voces hace falta ELEVENLABS_API_KEY en el entorno.')
    process.exit(2)
  }
  const get = async (url: string) => {
    const r = await fetch(url, { headers: { 'xi-api-key': key } })
    if (!r.ok) throw new Error(`HTTP ${r.status} en ${new URL(url).pathname}`)
    return r.json() as Promise<{ voices: Array<Record<string, unknown>> }>
  }
  const mine = await get('https://api.elevenlabs.io/v2/voices?page_size=100')
  console.log('Tus voces (usables tal cual):')
  for (const v of mine.voices) console.log(`  ${v.voice_id}  ${v.name}  ${JSON.stringify(v.labels ?? {})}`)
  const shared = await get('https://api.elevenlabs.io/v1/shared-voices?language=es&page_size=30&sort=usage_character_count_1y')
  console.log('\nVoces en español de la Voice Library (agregalas a "My Voices" y usá su voice_id):')
  for (const v of shared.voices) console.log(`  ${v.voice_id}  ${v.name}  acento: ${v.accent ?? '?'}  ${v.gender ?? ''} ${v.age ?? ''}  ${v.description ? String(v.description).slice(0, 70) : ''}`)
}

async function main() {
  loadDotEnv()
  if (flag('voices')) return listVoices()

  const scope = option('only') ?? DEFAULT_SCOPE
  const all = await loadScripts()
  const selected = all.filter((w) => w.lesson === scope || w.lesson.startsWith(`${scope}.`))
  if (!selected.length) throw new Error(`No hay guiones para "${scope}"`)

  // ---- conteo y costo (siempre, antes de gastar nada) ----
  const chars = selected.reduce((n, w) => n + w.steps.reduce((m, s) => m + s.say.length, 0), 0)
  const seconds = selected.reduce((n, w) => n + w.steps.reduce((m, s) => m + estimateDuration(s.say), 0), 0)
  const perLesson = chars / selected.length
  console.log(`Guiones: ${selected.length} (${scope}) · ${selected.reduce((n, w) => n + w.steps.length, 0)} pasos`)
  for (const l of costLines(`${scope.toUpperCase()}`, chars, seconds)) console.log(l)
  for (const l of costLines(`Las ${TOTAL_LESSONS} lecciones (extrapolado, ~${Math.round(perLesson)} caracteres por lección)`, Math.round(perLesson * TOTAL_LESSONS), (seconds / selected.length) * TOTAL_LESSONS))
    console.log(l)
  if (flag('estimate')) return

  const provider = chooseProvider()
  if (!provider) {
    console.log(`
No hay clave de TTS en el entorno, así que no se generó nada. La app usa la voz del navegador
(Web Speech) hasta que haya audio generado.

Para generar la voz de ${scope.toUpperCase()}:
  export ELEVENLABS_API_KEY=...      # preferido (o OPENAI_API_KEY=... como alternativa)
  pnpm gen:voice

(o poné la clave en un archivo .env en la raíz del repo; está en .gitignore)`)
    process.exit(2)
  }

  const { voice, tts } = provider
  const key = voiceKey(voice)
  console.log(`\nVoz: ${voice.provider} · ${voice.voice} · ${voice.model} · ${voice.format}`)
  const manifest = readManifest()
  // si cambia la voz, todo lo anterior deja de servir
  if (manifest.voice && voiceKey(manifest.voice) !== key) {
    console.log('La voz cambió respecto del manifest: se regenera todo lo seleccionado.')
    for (const w of selected) delete manifest.lessons[w.lesson]
    for (const id of Object.keys(manifest.lessons)) console.warn(`  ojo: ${id} queda con la voz anterior (no se usará hasta regenerarla)`)
  }
  manifest.voice = voice

  // índice de lo ya generado, por hash
  const cached = new Map<string, VoiceStep>()
  for (const steps of Object.values(manifest.lessons)) for (const s of steps) if (existsSync(join(PUBLIC, s.file))) cached.set(s.hash, s)

  let generated = 0, reused = 0, spent = 0
  for (const w of selected) {
    const dir = join(PUBLIC, 'voice', w.lesson)
    mkdirSync(dir, { recursive: true })
    const out: VoiceStep[] = []
    for (const [i, step] of w.steps.entries()) {
      const hash = voiceHash(step.say, key)
      const prev = cached.get(hash)
      const file = `/voice/${w.lesson}/${i}-${hash}.mp3`
      if (prev && !flag('force')) {
        if (prev.file !== file) writeFileSync(join(PUBLIC, file), readFileSync(join(PUBLIC, prev.file)))
        out.push({ ...prev, file })
        reused++
        continue
      }
      process.stdout.write(`  ${w.lesson} paso ${i + 1}/${w.steps.length} (${step.say.length} car.)… `)
      const r = await tts({ text: step.say, previous: w.steps[i - 1]?.say, next: w.steps[i + 1]?.say })
      writeFileSync(join(PUBLIC, file), r.audio)
      out.push({ hash, file, duration: Math.round(r.duration * 1000) / 1000, words: r.words, timing: r.timing })
      console.log(`${r.duration.toFixed(1)} s, ${(r.audio.length / 1024).toFixed(0)} KB, tiempos ${r.timing === 'aligned' ? 'exactos' : 'estimados'}`)
      generated++
      spent += step.say.length
    }
    manifest.lessons[w.lesson] = out
    // borrar audios viejos de esta lección
    const keep = new Set(out.map((s) => s.file.split('/').pop()))
    for (const f of readdirSync(dir)) if (!keep.has(f)) rmSync(join(dir, f))
    writeFileSync(MANIFEST, formatManifest(manifest))
  }
  writeFileSync(MANIFEST, formatManifest(manifest))
  console.log(`\nListo: ${generated} pasos generados (${spent.toLocaleString('es-AR')} caracteres facturados), ${reused} reusados del caché.`)
  console.log(`Manifest: ${relative(ROOT, MANIFEST)} · audio: ${relative(ROOT, join(PUBLIC, 'voice'))}/`)
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
