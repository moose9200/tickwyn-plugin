import { expect, mock, test } from 'claude-code/testing'

const BAND = (surface: 'terminal' | 'desktop', isWorking: boolean) =>
  ({
    plugin: 'tickwyn-clock',
    component: 'AbovePrompt',
    surface,
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking,
      maxRows: 10,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 10 },
      view: {},
    },
  }) as const

const text = async (ui: { find: (q: object) => Promise<{ text?: string } | undefined> }, re: RegExp) =>
  (await ui.find({ in: 'clock', type: 'Text', text: re }))?.text

const start = async ($: any, on: any) => {
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('prompt.submit', () => ({ text: 'hi' }))
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
}
let turns = 0
const done = (agentId?: string) => ({ turnId: 't' + ++turns, reason: 'answer' as const, isAborted: false, answer: '', durationMs: 0, ...(agentId ? { agentId } : {}) })

test('without the hook timer: the task ticks each second on every surface', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, {})
  await start($, on)
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  await clock.advance(3_000)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(BAND(surface, true))
    expect(await text(ui, /^task /)).toBe('task 00:00:03')
    await ui.advance(2_000)
    expect(await text(ui, /^task /)).toBe('task 00:00:05')
    expect(await text(ui, /^thread /)).toBe('thread 00:00:05')
    await ui.unmount()
  }
})

test('a pause mid-turn (approval prompt) no longer drops the task to zero', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, {})
  await start($, on)
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  await clock.advance(4_000)
  const ui = await $.ui.mount(BAND('desktop', false))
  expect(await text(ui, /^task /)).toBe('task 00:00:04')
  expect(await text(ui, /Tickwyn/)).toBe('⏸ Tickwyn')
  await ui.unmount()
})

test('a subagent finishing does not stop the task; the turn end does, and the thread adds turns up', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, {})
  await start($, on)
  await $.prompt.submit({ text: 'one', wait: false, origin: { kind: 'composer' } })
  await clock.advance(2_000)
  await $.turn.complete(done('agent-1'))
  await clock.advance(3_000)
  await $.turn.complete(done())
  await clock.advance(10_000) // idle time is not AI time
  let ui = await $.ui.mount(BAND('desktop', false))
  expect(await text(ui, /^task /)).toBe('task 00:00:05')
  expect(await text(ui, /^thread /)).toBe('thread 00:00:05')
  expect(await text(ui, /Tickwyn/)).toBe('◷ Tickwyn')
  await ui.unmount()
  await $.prompt.submit({ text: 'two', wait: false, origin: { kind: 'composer' } })
  await clock.advance(2_000)
  await $.prompt.submit({ text: 'queued', wait: false, origin: { kind: 'composer' } }) // joins the running turn
  await clock.advance(1_000)
  await $.turn.complete(done())
  ui = await $.ui.mount(BAND('desktop', false))
  expect(await text(ui, /^task /)).toBe('task 00:00:03')
  expect(await text(ui, /^thread /)).toBe('thread 00:00:08')
  await ui.unmount()
})

test('with the hook timer: the band shows its file, approval waits excluded', async ($, on) => {
  const T = 1_700_000_000_000
  const clock = mock.clock(on, { now: T + 9_000 })
  mock.env(on, { HOME: '/home/u' })
  on('classic.UserPromptSubmit', () => ({}))
  const reads: string[] = []
  on('fs.read', (_: unknown, e: { path: string }) => {
    reads.push(e.path)
    if (e.path.endsWith('/.ai-timetrack/salt')) return { value: '0123456789abcdef0123456789abcdef' }
    if (e.path.endsWith('.json'))
      return {
        value: JSON.stringify({
          past: 60_000,
          rows: [
            { at: T, state: 'SUBMITTED', seq: 0, confidence: 'estimated' },
            { at: T, state: 'AGENT_WORKING', seq: 1, confidence: 'estimated' },
            { at: T + 3_000, state: 'WAITING_FOR_APPROVAL', seq: 2, confidence: 'estimated' },
            { at: T + 7_000, state: 'AGENT_WORKING', seq: 3, confidence: 'estimated' },
          ],
        }),
      }
    throw Error('no file')
  })
  await start($, on)
  await $.classic.UserPromptSubmit({ session_id: 'sess-1', prompt: 'hi' })
  const ui = await $.ui.mount(BAND('desktop', true))
  // 3 s working + 4 s approval wait (not counted) + 2 s working
  expect(await text(ui, /^task /)).toBe('task 00:00:05')
  expect(await text(ui, /^thread /)).toBe('thread 00:01:05')
  expect(reads.some(p => /\/home\/u\/\.ai-timetrack\/[a-f0-9]{32}\.json$/.test(p))).toBe(true)
  await ui.advance(2_000)
  expect(await text(ui, /^task /)).toBe('task 00:00:07')
  await ui.unmount()
})
