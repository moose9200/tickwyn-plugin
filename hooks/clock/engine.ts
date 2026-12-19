// The hook timer's own maths (summarize in timer.cjs, active time of one thread file), so the
// band shows exactly the numbers of the "AI working time" line and the Tickwyn dashboard.
export type Row = { at: number; state: string; seq?: number; confidence?: string }
export type Times = { task: number; thread: number; running: boolean; paused: boolean }

const TERMINAL = new Set(['COMPLETED', 'FAILED', 'CANCELLED'])
const CLOSED = new Set(['COMPLETED', 'CANCELLED', 'FAILED', 'DISCONNECTED'])
const OPEN_GAP = 30 * 60_000
const CLOSED_GAP = 6 * 3_600_000
const gapLimit = (state: string, closed: boolean) => (closed || state === 'TOOL_RUNNING' ? CLOSED_GAP : OPEN_GAP)

export function activeMs(input: Row[], now: number): number {
  const rows = [...input].sort(
    (a, b) => a.at - b.at || (a.seq ?? 0) - (b.seq ?? 0) || Number(TERMINAL.has(a.state)) - Number(TERMINAL.has(b.state)),
  )
  let active = 0
  let seq = -1
  for (const [i, e] of rows.entries()) {
    if (e.at > now || TERMINAL.has(e.state)) break
    const next = rows[i + 1]
    if (e.state === 'DISCONNECTED' && !next) break
    const end = Math.min(now, next?.at ?? now)
    const dt = end - e.at
    const skew = e.seq !== undefined && e.seq < seq
    seq = Math.max(seq, e.seq ?? -1)
    if (dt <= 0 || e.state === 'IDLE') continue
    const unknown =
      skew ||
      (next?.seq !== undefined && next.seq < seq) ||
      (next?.at ?? end) - e.at > gapLimit(e.state, !!next) ||
      ['UNKNOWN', 'DISCONNECTED', 'SUBMITTED'].includes(e.state) ||
      next?.state === 'DISCONNECTED'
    if (unknown || e.state === 'QUEUED' || e.state === 'PAUSED' || e.state.startsWith('WAITING')) continue
    if (e.confidence === 'unknown') continue
    active += dt
  }
  return active
}

// Reads the hook's per-thread state file ({ rows, past }) as timer.cjs's status line does.
export function fromHook(text: string, now: number): Times | null {
  const data = JSON.parse(text) as { rows?: Row[]; past?: number }
  if (!Array.isArray(data.rows)) return null
  const task = activeMs(data.rows, now)
  const last = data.rows.at(-1)
  const open = !!last && !CLOSED.has(last.state) && now >= last.at && now - last.at <= gapLimit(last.state, false)
  const paused = open && last.state.startsWith('WAITING')
  return { task, thread: (data.past ?? 0) + task, running: open && !paused, paused }
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const sha256 = (data: Uint8Array) => crypto.subtle.digest('SHA-256', data)

// HMAC-SHA256 (RFC 2104) from digest alone, the only crypto.subtle call a hooks module has; the hook timer keys files with it.
export async function hmac(key: string, message: string): Promise<string> {
  const enc = new TextEncoder()
  let k = enc.encode(key)
  if (k.length > 64) k = new Uint8Array(await sha256(k))
  const pad = (x: number) => Uint8Array.from({ length: 64 }, (_, i) => (k[i] ?? 0) ^ x)
  const msg = enc.encode(message)
  const inner = new Uint8Array(await sha256(new Uint8Array([...pad(0x36), ...msg])))
  return hex(await sha256(new Uint8Array([...pad(0x5c), ...inner])))
}
