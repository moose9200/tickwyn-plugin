# Tickwyn for Claude Code

<img src=".claude-plugin/icon.png" width="96" alt="Tickwyn">


Tickwyn times each AI turn and thread in Claude Code. When a turn finishes it
shows `AI working time ✓ this task mm:ss · thread mm:ss`. There is nothing to
start or stop. Times are estimates of active AI working time, not evidence for
payroll or performance ratings. Tickwyn is a Braivex product, independent of
and not affiliated with Anthropic. More at https://tickwyn.braivex.com.

## Install

```
/plugin marketplace add moose9200/tickwyn-plugin
/plugin install tickwyn@tickwyn
```

Local checkout instead: `claude plugin marketplace add ./tickwyn-plugin`, then
`claude plugin install tickwyn@tickwyn`. To try it for one session only:
`claude --plugin-dir ./tickwyn-plugin`. Needs Node on PATH (24.13 or newer
targeted, POSIX hosts). Check it with `/hooks` inside a session.

Optional status line (replace the path with where the plugin lives):

```json
{ "statusLine": { "type": "command", "command": "node \"/absolute/path/timer.cjs\" status", "refreshInterval": 1 } }
```

## Live clock above the prompt

In the Claude desktop app's Code tab, VS Code and the terminal, a Tickwyn row
sits above the prompt: `Tickwyn  task 00:00:12 · thread 00:14:03`. Both are AI
working time, the same numbers as the `AI working time` line under each answer
and the Tickwyn dashboard: it reads the hook timer's own file for this thread,
so approval waits and idle time are left out and the thread total carries on
after a resume. It ticks every second while Claude works, shows `⏸` while a
permission prompt waits, and holds when the task ends. Nothing to type. It
writes nothing and makes no network calls.
Collapse it with the band's `[-]`. Plain claude.ai chat has no place for it.

## Chat timer skill

The `track-time` skill makes Claude open the Tickwyn chat timer (a live stopwatch
that renders in the conversation) when you ask to track or time your work, and
resume it when you come back to a thread. It needs the Tickwyn connector: add a
custom connector with the URL `https://tickwyn.braivex.com/mcp` and sign in with
Braivex. Without the connector, Claude tells you to add it. Steps:
https://tickwyn.braivex.com/install.

## Data handling

- **Reads personal data?** Transiently. Claude Code passes each hook a payload
  that can include the session ID, working directory and model. The plugin reads
  it in memory and never reads transcripts.
- **Stores?** Only timestamps, a random task ID, an HMAC-keyed session ID, state,
  confidence and a simple model ID, in owner-only files (0600) under
  `~/.ai-timetrack` on your machine. It never stores prompts, responses, file
  contents or tool arguments. The project folder is saved only as a keyed hash,
  and only if you set `AIT_PROJECT=1`.
- **Sends data anywhere?** No. The plugin makes no network calls and keeps
  nothing on Braivex servers.
- **Retention:** local only, until you delete `~/.ai-timetrack`. Uninstalling the
  plugin stops collection.
- Not directed at children; for developers aged 18 and over.

## Limits

Estimates run from prompt submit to stop. Approval waits, missed stops,
interrupted sessions, clock changes and concurrent tools can skew results.
Unobserved gaps over 15 minutes expire. Hooks fail open and may drop data on
lock contention or malformed input.

## Licence and credit

See `LICENSE` (draft, all rights reserved) and `NOTICE.md` (inspired by
RemoteCTO/claude-code-timelog, Apache 2.0).

## Cursor

This repository is also a Cursor plugin (`.cursor-plugin/plugin.json`). It adds
`beforeSubmitPrompt`, `stop` and `sessionEnd` hooks from `cursor/hooks.json`,
which run `cursor/timer.cjs`. The Cursor Marketplace listing is pending review;
until it is live, install it from any folder with
`git clone --depth 1 https://github.com/moose9200/tickwyn-plugin ~/.cursor/plugins/local/tickwyn`
and reload Cursor (Developer: Reload Window). Cursor has no documented way for a hook to print a line, so times show in
the Tickwyn VS Code extension status bar. Check it in Customize > Hooks.

## Gemini CLI

Gemini CLI uses its own extension repository:
`gemini extensions install https://github.com/moose9200/tickwyn-gemini`
