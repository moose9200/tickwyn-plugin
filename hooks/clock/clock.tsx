import type { ClientModule } from 'claude-code'

// task and thread are AI working time at `now`; they count on only while the task is running.
type Props = { now: number; task: number; thread: number; running: boolean; paused: boolean }
type State = { base: number; ticks: number }

const CYAN = '#22d3ee'
const SPIN = ['◐', '◓', '◑', '◒']

export const hms = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

// Ticks once a second on the surface's own clock between the hooks module's redraws.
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
  const extra = props.running ? ticks * 1000 : 0
  const icon = props.paused ? '⏸' : props.running && !surface.isMotionReduced ? SPIN[ticks % 4] : '◷'
  return (
    <Box gap="sm">
      <Text color={CYAN} weight="bold">{`${icon} Tickwyn`}</Text>
      <Text>{`task ${hms(props.task + extra)}`}</Text>
      <Text dimColor>·</Text>
      <Text>{`thread ${hms(props.thread + extra)}`}</Text>
    </Box>
  )
}
export default Clock
