import type { ClientModule } from 'claude-code'

type Props = { now: number; sessionStart: number; turnStart: number | null; turnEnd: number | null; isWorking: boolean }
type State = { base: number; ticks: number }

const CYAN = '#22d3ee'
const SPIN = ['◐', '◓', '◑', '◒']

export const hms = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

// Ticks once a second on the surface's own clock; the hooks module only hands in the start times.
const Clock: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  if (surface.state === undefined) {
    surface.every(1000, () => {
      const cur = surface.state
      if (cur) surface.setState({ ...cur, ticks: cur.ticks + 1 })
    })
    surface.setState({ base: props.now, ticks: 0 })
  } else if (surface.state.base !== props.now) {
    // A redraw from the hooks module brings a fresh clock reading: count on from it.
    surface.setState({ base: props.now, ticks: 0 })
  }
  const ticks = surface.state?.base === props.now ? surface.state.ticks : 0
  const now = props.now + ticks * 1000
  const start = props.turnStart
  const running = props.isWorking && start !== null && props.turnEnd === null
  const turnMs = start === null ? 0 : (props.turnEnd ?? (running ? now : start)) - start
  const icon = running && !surface.isMotionReduced ? SPIN[ticks % 4] : '◷'
  return (
    <Box gap="sm">
      <Text color={CYAN} weight="bold">{`${icon} Tickwyn`}</Text>
      <Text>{`turn ${hms(turnMs)}`}</Text>
      <Text dimColor>·</Text>
      <Text>{`session ${hms(now - props.sessionStart)}`}</Text>
    </Box>
  )
}
export default Clock
