// Run: node --experimental-strip-types --test scripts/check-hook-parity.ts
// Simulation: drives the real hook timer (timer.cjs) through turns with tool calls, approvals,
// subagents and a resume, and checks the band's maths gives the hook's own numbers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { activeMs, fromHook, hmac } from '../hooks/clock/engine.ts'

const TIMER = join(import.meta.dirname, '..', 'timer.cjs')
const src = readFileSync(TIMER, 'utf8')
// The hook's own summarize, lifted out of the bundle.
const summarize = new Function(src.slice(src.indexOf('// engine.ts'), src.lastIndexOf('// connectors/hook.ts')) + 'return summarize')()

test('activeMs equals the hook summarize().active on 3,000 random threads', () => {
  const states = ['SUBMITTED','AGENT_WORKING','TOOL_RUNNING','WAITING_FOR_APPROVAL','QUEUED','COMPLETED','CANCELLED','FAILED','DISCONNECTED','PAUSED','IDLE']
  const hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2,'0')).join('')
  for (let n = 0; n < 3000; n++) {
    const session = hex(), task = hex()
    let at = 1_700_000_000_000
    const rows = Array.from({ length: 1 + (n % 12) }, (_, seq) => {
      at += Math.floor(Math.random() * (n % 5 === 0 ? 3_000_000 : 120_000))
      return { v: 1, id: hex(), connector: 'claude-code', session, task, at, seq, confidence: 'estimated', state: states[Math.floor(Math.random() * states.length)] }
    })
    const now = at + Math.floor(Math.random() * 2_400_000)
    assert.equal(activeMs(rows, now), summarize(rows, now).active, JSON.stringify({ rows, now }))
  }
})

const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

test('the band shows the hook line on a real run: tools, approval wait, subagent, stop, resume, second task', async () => {
  const home = mkdtempSync(join(tmpdir(), 'tw-'))
  const env = { ...process.env, HOME: home, USERPROFILE: home }
  const sid = 'c0ffee00-1111-2222-3333-444455556666'
  const hook = (hook_event_name: string, extra = {}) =>
    execFileSync('node', [TIMER], { env, input: JSON.stringify({ session_id: sid, hook_event_name, ...extra }) }).toString().trim()
  const status = () => execFileSync('node', [TIMER, 'status'], { env, input: JSON.stringify({ session_id: sid }) }).toString().trim()
  const dir = join(home, '.ai-timetrack')
  const band = () => {
    const salt = readFileSync(join(dir, 'salt'), 'utf8')
    return hmac(salt, 'claude-code:' + sid).then(h => fromHook(readFileSync(join(dir, h.slice(0, 32) + '.json'), 'utf8'), Date.now())!)
  }
  const secs = (ms: number) => Math.floor(ms / 1000)
  // status line: "AI <label> ~mm:ss · session ~mm:ss"
  const parse = (line: string) => { const m = [...line.matchAll(/~(\d+):(\d+)/g)].map(x => +x[1] * 60 + +x[2]); return { task: m[0], thread: m[1] } }
  const same = async (what: string) => {
    const b = await band(), s = parse(status())
    assert.ok(Math.abs(secs(b.task) - s.task) <= 1 && Math.abs(secs(b.thread) - s.thread) <= 1, `${what}: band ${secs(b.task)}/${secs(b.thread)} vs hook ${s.task}/${s.thread}`)
    return b
  }

  hook('SessionStart', { source: 'startup' })
  hook('UserPromptSubmit')
  assert.equal(readdirSync(dir).filter(f => f.endsWith('.json')).length, 1)
  sleep(1200); hook('PreToolUse'); sleep(1100); hook('PostToolUse')
  let b = await same('working'); assert.equal(b.running, true); assert.ok(b.task >= 2200)
  hook('PermissionRequest'); sleep(2000)
  b = await same('waiting on approval'); assert.equal(b.paused, true); assert.equal(b.running, false)
  const beforeWait = b.task
  hook('PostToolUse'); hook('SubagentStart'); sleep(1000); hook('SubagentStop'); sleep(500)
  b = await same('after approval + subagent'); assert.ok(b.task - beforeWait >= 1400 && b.task - beforeWait < 2200, 'approval wait not counted')
  const line = hook('Stop')
  assert.match(line, /AI working time ✓ this task/)
  b = await same('after stop'); assert.equal(b.running, false); const done = b.task
  sleep(1500)
  b = await same('idle holds'); assert.equal(b.task, done)
  hook('SessionStart', { source: 'resume' }) // app reopened / thread resumed
  hook('UserPromptSubmit'); sleep(1300)
  b = await same('second task after resume'); assert.ok(b.thread >= done + 1200 && b.task < 2000, 'thread carries on, task restarts')
  hook('Interrupt')
  await same('interrupted')
})
