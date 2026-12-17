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

test('the clock shows turn and session time and ticks each second, on every surface', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', () => ({ text: 'hi' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(65_000)
  await $.prompt.submit({ text: 'hi', wait: true, origin: { kind: 'composer' } })
  await clock.advance(3_000)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(BAND(surface, true))
    expect((await ui.find({ in: 'clock', type: 'Text', text: /^turn / }))?.text).toBe('turn 00:00:03')
    expect((await ui.find({ in: 'clock', type: 'Text', text: /^session / }))?.text).toBe('session 00:01:08')
    await ui.advance(2_000)
    expect((await ui.find({ in: 'clock', type: 'Text', text: /^turn / }))?.text).toBe('turn 00:00:05')
    expect((await ui.find({ in: 'clock', type: 'Text', text: /^session / }))?.text).toBe('session 00:01:10')
    await ui.unmount()
  }
})

test('an idle band holds the last turn and keeps the session ticking', async ($, on) => {
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', () => ({ text: 'hi' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'hi', wait: true, origin: { kind: 'composer' } })
  await clock.advance(4_000)

  const ui = await $.ui.mount(BAND('desktop', false))
  await ui.advance(3_000)
  expect((await ui.find({ in: 'clock', type: 'Text', text: /Tickwyn/ }))?.text).toBe('◷ Tickwyn')
  expect((await ui.find({ in: 'clock', type: 'Text', text: /^session / }))?.text).toBe('session 00:00:07')
  await ui.unmount()
})
