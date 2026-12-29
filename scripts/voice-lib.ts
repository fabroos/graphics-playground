/**
 * Piezas de `gen-voice.ts` que se pueden probar sin red: duración de un MP3, clientes de TTS
 * (ElevenLabs y OpenAI) y la estimación de costos.
 *
 * Las claves se leen del entorno y solo viajan en el header de cada pedido: nunca se imprimen ni se
 * escriben en ningún archivo.
 */
import { estimateWords, wordsFromAlignment, type WordTiming } from '../apps/playground/src/lib/walkthrough.ts'

/* ---------------- MP3 ---------------- */

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
const RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }

/** Duración de un MP3 (MPEG 1, 2 o 2.5, layer III) contando frames. null si no parece un MP3. */
export function mp3Duration(buf: Uint8Array): number | null {
  let i = 0
  // ID3v2 al principio: 10 bytes de header + tamaño "syncsafe"
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) i = 10 + ((buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9])
  let samples = 0
  let rate = 0
  let frames = 0
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) {
      i++
      continue
    }
    const version = (buf[i + 1] >> 3) & 3 // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const layer = (buf[i + 1] >> 1) & 3 // 1 = layer III
    const bri = buf[i + 2] >> 4
    const sri = (buf[i + 2] >> 2) & 3
    const pad = (buf[i + 2] >> 1) & 1
    if (version === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) {
      i++
      continue
    }
    const br = (version === 3 ? BITRATES_V1 : BITRATES_V2)[bri] * 1000
    const sr = RATES[version][sri]
    const len = Math.floor(((version === 3 ? 144 : 72) * br) / sr) + pad
    if (len < 4) break
    samples += version === 3 ? 1152 : 576
    rate = sr
    frames++
    i += len
  }
  return frames ? samples / rate : null
}

/* ---------------- Proveedores ---------------- */

export interface TTSResult {
  audio: Uint8Array
  duration: number
  words: WordTiming[]
  timing: 'aligned' | 'estimated'
}

export interface TTSRequest {
  text: string
  previous?: string
  next?: string
}

async function withRetry<T>(what: string, fn: () => Promise<Response>, parse: (r: Response) => Promise<T>): Promise<T> {
  let wait = 2000
  for (let attempt = 1; ; attempt++) {
    const res = await fn()
    if (res.ok) return parse(res)
    const body = (await res.text()).slice(0, 400)
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      console.warn(`  ${what}: ${res.status}, reintento en ${wait / 1000} s`)
      await new Promise((r) => setTimeout(r, wait))
      wait *= 2
      continue
    }
    throw new Error(`${what}: HTTP ${res.status} ${body}`)
  }
}

export interface ElevenLabsOptions {
  key: string
  voice: string
  model: string
  format: string
}

/** ElevenLabs con tiempos por carácter (endpoint /with-timestamps). */
export async function elevenlabsTTS(o: ElevenLabsOptions, req: TTSRequest): Promise<TTSResult> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(o.voice)}/with-timestamps?output_format=${o.format}`
  const body = {
    text: req.text,
    model_id: o.model,
    // los pasos vecinos le dan continuidad a la entonación (no se leen)
    ...(req.previous ? { previous_text: req.previous } : {}),
    ...(req.next ? { next_text: req.next } : {}),
    voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.1, use_speaker_boost: true },
  }
  type Alignment = { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] }
  const json = await withRetry(
    'ElevenLabs',
    () => fetch(url, { method: 'POST', headers: { 'xi-api-key': o.key, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) }),
    (r) => r.json() as Promise<{ audio_base64: string; alignment?: Alignment | null; normalized_alignment?: Alignment | null }>,
  )
  const audio = new Uint8Array(Buffer.from(json.audio_base64, 'base64'))
  const al = json.alignment
  const aligned = al ? wordsFromAlignment(req.text, al.characters, al.character_start_times_seconds, al.character_end_times_seconds) : null
  const duration = mp3Duration(audio) ?? al?.character_end_times_seconds.at(-1) ?? 0
  return aligned ? { audio, duration, words: aligned, timing: 'aligned' } : { audio, duration, words: estimateWords(req.text, duration), timing: 'estimated' }
}

export interface OpenAIOptions {
  key: string
  voice: string
  model: string
}

export const OPENAI_INSTRUCTIONS =
  'Hablá en español latinoamericano neutro, con un tono cálido y claro de profesor que explica con calma. Frases cortas, ritmo tranquilo, sin exagerar la entonación.'

/** OpenAI TTS (no devuelve tiempos: las palabras se estiman sobre la duración real). */
export async function openaiTTS(o: OpenAIOptions, req: TTSRequest): Promise<TTSResult> {
  const body = { model: o.model, voice: o.voice, input: req.text, response_format: 'mp3', ...(o.model.startsWith('tts-1') ? {} : { instructions: OPENAI_INSTRUCTIONS }) }
  const audio = await withRetry(
    'OpenAI',
    () => fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { authorization: `Bearer ${o.key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    async (r) => new Uint8Array(await r.arrayBuffer()),
  )
  const duration = mp3Duration(audio)
  if (!duration) throw new Error('OpenAI devolvió un audio que no es MP3')
  return { audio, duration, words: estimateWords(req.text, duration), timing: 'estimated' }
}

/* ---------------- Costos ---------------- */

/**
 * Precios de referencia (diciembre de 2026; revisar antes de gastar):
 * - ElevenLabs API, Multilingual v2: USD 0.08–0.10 por 1000 caracteres. En un plan con créditos,
 *   1 carácter = 1 crédito.
 * - OpenAI gpt-4o-mini-tts: ~USD 0.015 por minuto de audio. tts-1: USD 15 por millón de caracteres.
 */
export const PRICES = {
  elevenlabsPer1k: [0.08, 0.1] as const,
  openaiMiniPerMinute: 0.015,
  openaiTts1PerMillion: 15,
}

export function costLines(label: string, chars: number, seconds: number): string[] {
  const usd = (x: number) => `USD ${x.toFixed(2)}`
  const [lo, hi] = PRICES.elevenlabsPer1k
  return [
    `${label}: ${chars.toLocaleString('es-AR')} caracteres, ~${(seconds / 60).toFixed(1)} min de audio`,
    `  ElevenLabs (Multilingual v2): ${usd((chars / 1000) * lo)}–${usd((chars / 1000) * hi)} por API, o ${chars.toLocaleString('es-AR')} créditos de un plan`,
    `  OpenAI gpt-4o-mini-tts: ~${usd((seconds / 60) * PRICES.openaiMiniPerMinute)} · tts-1: ${usd((chars / 1e6) * PRICES.openaiTts1PerMillion)}`,
  ]
}

/** JSON con 2 espacios, pero cada lista de números en una línea (el manifest queda legible). */
export function formatManifest(data: unknown): string {
  return JSON.stringify(data, null, 2).replace(/\[\s+((?:-?[\d.e+-]+,\s*)*-?[\d.e+-]+)\s+\]/g, (_, inner: string) => `[${inner.replace(/\s+/g, ' ')}]`) + '\n'
}
