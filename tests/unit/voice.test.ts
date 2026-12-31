/**
 * El generador de voz (`scripts/gen-voice.ts`) sin red: duración de MP3, los pedidos a ElevenLabs y
 * OpenAI (con fetch de mentira) y que la clave no aparezca en nada de lo que se guarda.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { costLines, elevenlabsTTS, formatManifest, mp3Duration, openaiTTS } from '../../scripts/voice-lib.ts'

/** Un MP3 sintético: n frames vacíos con el header pedido (MPEG1 o MPEG2, layer III). */
function fakeMp3(n: number, { mpeg1 = true, id3 = false } = {}) {
  // MPEG1 128 kbps 44.1 kHz: 417 bytes por frame. MPEG2 48 kbps 24 kHz: 144 bytes.
  const header = mpeg1 ? [0xff, 0xfb, 0x90, 0x00] : [0xff, 0xf3, 0x64, 0x00]
  const len = mpeg1 ? 417 : 144
  const frames = new Uint8Array(n * len)
  for (let i = 0; i < n; i++) frames.set(header, i * len)
  if (!id3) return frames
  const tag = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 20, ...new Array(20).fill(0xff)])
  const out = new Uint8Array(tag.length + frames.length)
  out.set(tag)
  out.set(frames, tag.length)
  return out
}

afterEach(() => vi.unstubAllGlobals())

describe('duración de un MP3', () => {
  it('cuenta frames de MPEG1 y MPEG2', () => {
    expect(mp3Duration(fakeMp3(100))).toBeCloseTo((100 * 1152) / 44100, 6)
    expect(mp3Duration(fakeMp3(50, { mpeg1: false }))).toBeCloseTo((50 * 576) / 24000, 6)
  })
  it('saltea un tag ID3 (aunque tenga bytes 0xff adentro)', () => {
    expect(mp3Duration(fakeMp3(10, { id3: true }))).toBeCloseTo((10 * 1152) / 44100, 6)
  })
  it('null si no es un MP3', () => expect(mp3Duration(new TextEncoder().encode('{"error":"nope"}'))).toBeNull())
})

describe('ElevenLabs', () => {
  const text = 'Hola mundo.'
  it('pide /with-timestamps con la voz, el modelo y el formato, y usa la alineación por carácter', async () => {
    const audio = fakeMp3(40)
    const chars = [...text]
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({
        audio_base64: Buffer.from(audio).toString('base64'),
        alignment: { characters: chars, character_start_times_seconds: chars.map((_, i) => i * 0.1), character_end_times_seconds: chars.map((_, i) => i * 0.1 + 0.05) },
      })),
    )
    vi.stubGlobal('fetch', fetchMock)
    const r = await elevenlabsTTS({ key: 'sk-secreta', voice: 'VOZ', model: 'eleven_multilingual_v2', format: 'mp3_44100_64' }, { text, previous: 'Antes.', next: 'Después.' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.elevenlabs.io/v1/text-to-speech/VOZ/with-timestamps?output_format=mp3_44100_64')
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe('sk-secreta')
    const body = JSON.parse(String(init.body))
    expect(body).toMatchObject({ text, model_id: 'eleven_multilingual_v2', previous_text: 'Antes.', next_text: 'Después.' })
    expect(r.timing).toBe('aligned')
    expect(r.words).toEqual([[0, 4, 0, 0.35], [5, 11, 0.5, 1.05]])
    expect(r.duration).toBeCloseTo((40 * 1152) / 44100, 6)
    // lo que se guarda (audio + tiempos) no contiene la clave
    expect(JSON.stringify({ ...r, audio: undefined })).not.toContain('sk-secreta')
  })
  it('reintenta con 429 y falla con un error claro en 4xx', async () => {
    vi.useFakeTimers()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('lento', { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ audio_base64: Buffer.from(fakeMp3(5)).toString('base64'), alignment: null })))
    vi.stubGlobal('fetch', fetchMock)
    const p = elevenlabsTTS({ key: 'k', voice: 'v', model: 'm', format: 'f' }, { text })
    await vi.runAllTimersAsync()
    const r = await p
    vi.useRealTimers()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(r.timing).toBe('estimated')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"detail":"voice_not_found"}', { status: 404 })))
    await expect(elevenlabsTTS({ key: 'k', voice: 'v', model: 'm', format: 'f' }, { text })).rejects.toThrow(/HTTP 404 .*voice_not_found/)
  })
})

describe('OpenAI', () => {
  it('pide /audio/speech en MP3 con instrucciones de tono, y estima las palabras sobre la duración real', async () => {
    const fetchMock = vi.fn(async () => new Response(fakeMp3(80)))
    vi.stubGlobal('fetch', fetchMock)
    const r = await openaiTTS({ key: 'sk-x', voice: 'marin', model: 'gpt-4o-mini-tts' }, { text: 'Uno dos tres.' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.openai.com/v1/audio/speech')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer sk-x')
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'gpt-4o-mini-tts', voice: 'marin', input: 'Uno dos tres.', response_format: 'mp3' })
    expect(JSON.parse(String(init.body)).instructions).toMatch(/español/)
    expect(r.timing).toBe('estimated')
    expect(r.words).toHaveLength(3)
    expect(r.words.at(-1)![3]).toBeLessThanOrEqual(r.duration)
  })
})

describe('costos y manifest', () => {
  it('estima el costo por proveedor', () => {
    const lines = costLines('M01', 10000, 600).join('\n')
    expect(lines).toMatch(/USD 0\.80–USD 1\.00/)
    expect(lines).toMatch(/gpt-4o-mini-tts: ~USD 0\.15/)
  })
  it('el manifest guarda cada lista de números en una línea', () => {
    const s = formatManifest({ words: [[0, 4, 0.1, 0.5]] })
    expect(s).toContain('[0, 4, 0.1, 0.5]')
    expect(JSON.parse(s)).toEqual({ words: [[0, 4, 0.1, 0.5]] })
  })
})
