import { useEffect, useRef, useState } from 'react'
import { local } from '../lib/store'

type Msg = { from: 'you' | 'hayden'; text: string }
type Props = { onAsk: (text: string) => Promise<string>; demo: boolean }

// Speech recognition is built into Chrome, Edge, Android and iPhone Safari under different names.
type Recognition = {
  lang: string
  interimResults: boolean
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onend: () => void
  onerror: () => void
  start: () => void
  stop: () => void
}
const SpeechRec: (new () => Recognition) | undefined =
  (window as unknown as Record<string, new () => Recognition>).SpeechRecognition ??
  (window as unknown as Record<string, new () => Recognition>).webkitSpeechRecognition

const EXAMPLES = ['Turn on the kitchen', 'How much power are we using?', 'Change your voice to British man', 'Open Netflix on the TV']

export function Assistant({ onAsk, demo }: Props) {
  const [log, setLog] = useState<Msg[]>([
    { from: 'hayden', text: demo ? "Hi, I'm Hayden. Try asking me something below." : "Hi, I'm Hayden. What can I do?" },
  ])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [speak, setSpeak] = useState(() => local.get('hayden.speak') !== '0')
  const rec = useRef<Recognition | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Newer Chrome returns a Promise here, which React must not see as a cleanup function.
    void end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [log])

  async function send(q: string) {
    q = q.trim()
    if (!q || busy) return
    setText('')
    setLog((l) => [...l, { from: 'you', text: q }])
    setBusy(true)
    let reply: string
    try {
      reply = await onAsk(q)
    } catch {
      reply = "Sorry, I couldn't reach the home box."
    }
    setBusy(false)
    setLog((l) => [...l, { from: 'hayden', text: reply }])
    if (speak && 'speechSynthesis' in window) {
      speechSynthesis.cancel()
      speechSynthesis.speak(new SpeechSynthesisUtterance(reply))
    }
  }

  function listen() {
    if (!SpeechRec) return
    if (listening) return rec.current?.stop()
    const r = new SpeechRec()
    r.lang = navigator.language || 'en-US'
    r.interimResults = false
    r.onresult = (e) => void send(e.results[0][0].transcript)
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    rec.current = r
    setListening(true)
    r.start()
  }

  function toggleSpeak() {
    const v = !speak
    setSpeak(v)
    local.set('hayden.speak', v ? '1' : '0')
    if (!v) speechSynthesis?.cancel()
  }

  return (
    <section className="assistant">
      <div className="chat" aria-live="polite">
        {log.map((m, i) => (
          <div key={i} className={`bubble ${m.from}`}>
            {m.text}
          </div>
        ))}
        {busy && <div className="bubble hayden thinking">…</div>}
        <div ref={end} />
      </div>

      <div className="chips">
        {EXAMPLES.map((x) => (
          <button key={x} className="ghost chip" onClick={() => void send(x)}>
            {x}
          </button>
        ))}
      </div>

      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault()
          void send(text)
        }}
      >
        {SpeechRec && (
          <button type="button" className={`mic ${listening ? 'live' : ''}`} onClick={listen} aria-label={listening ? 'Stop listening' : 'Talk'}>
            {listening ? 'Listening…' : 'Talk'}
          </button>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Hayden…" aria-label="Message" />
        <button type="submit" disabled={busy || !text.trim()}>
          Send
        </button>
      </form>
      <label className="speak">
        <input type="checkbox" checked={speak} onChange={toggleSpeak} /> Read replies out loud
      </label>
    </section>
  )
}
