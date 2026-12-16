---
name: track-time
description: Shows a live Tickwyn stopwatch in the conversation when the user asks to track, time or clock their work, start or stop a timer, or see how long they have been working. Also resumes an active Tickwyn timer when the user comes back to a thread. Uses the Tickwyn connector's show_timer and timer_control tools.
---

# Track time with Tickwyn

The Tickwyn connector (remote MCP server `https://tickwyn.braivex.com/mcp`) has a live stopwatch that renders in the
chat. Time the user records with it is saved to their Tickwyn dashboard as manual time. It stores timing only, never
conversation content.

## When the user asks to track or time their work

Examples: "track my working time", "start a timer", "time this task", "clock me in", "how long have I been at this?"

1. Call the Tickwyn `show_timer` tool. It shows the ticking clock with Start, Pause, Resume, Stop and Reset buttons.
2. If the user asked you to start, pause, resume or stop it, call `timer_control` with that `action` and `auto: false`.
3. Reply in one short line, for example "Your Tickwyn timer is running." Do not print the time yourself; the clock
   shows it and keeps ticking.

## When the user comes back to a thread

If earlier in this conversation a Tickwyn timer was started and not stopped, call `timer_control` with
`action: "resume"` and `auto: true` at the start of your turn, before anything else. This restarts a timer that paused
itself while the chat was idle. It never restarts a timer the user paused or stopped: the tool returns
`changed: false`, and you leave it paused. Mention the state only if it changed.

## If the tools are missing

If no `show_timer` tool from Tickwyn is available, the connector is not added. Tell the user, in one or two lines:
add a custom connector with the URL `https://tickwyn.braivex.com/mcp`, sign in with Braivex, then ask again. The full
steps are at https://tickwyn.braivex.com/install. Do not imitate a timer in text or code instead.

## If a tool returns an error

Show the error text to the user as written. "Remove Tickwyn and add it again" means the connection predates the timer
and needs to be re-added; "plan or trial is not active" means they need to check their Tickwyn account.
