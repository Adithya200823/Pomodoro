# Project Proposal: Pomodoro Focus Timer

**Student:** Adithya T (25BCS003) · **Course:** JavaScript Capstone · **Status:** draft for faculty approval

## Problem statement
Students lose focus during long study sessions and forget to take breaks. Phone clocks and plain stopwatches give no structure for alternating focus and rest, and no record of completed work.

## Target user
A student studying alone on a phone, tablet or laptop, who wants a simple timer with no account or installation.

## Features
**Must-have**
- Start, pause, resume, reset and skip
- Focus, short-break and long-break cycle, with a long break after N focus sessions
- Configurable durations, saved in the browser
- Timestamp-based countdown that stays accurate in background tabs
- Five-second preview before the next session (can be turned off)
- Session log with task label; delete a wrong entry
- Statistics: focus today, last 7 days, 7-day bar chart, streak
- Keyboard shortcuts: Space, R, S
- Validation with inline errors (no `alert()`), empty and error states

**Good-to-have**
- Chime (Web Audio) and desktop notifications
- Dark mode via system preference

**Out of scope**
- Accounts, cloud sync, backend, databases, paid APIs

## Pages and screens
1. Timer (default view)
2. Statistics
3. Settings

## Data model (localStorage)
- `pomo:settings`: `{ work, short, long, untilLong, sound, autoAdvance }`
- `pomo:sessions`: `[{ id, label, minutes, startedAt, endedAt }]`
- `pomo:cycle`: number of focus sessions completed in the current cycle

## API used
None. The app makes no network requests.

## Task split
Solo project: Adithya T (design, development, testing, deployment, documentation).

## Risks and mitigations
- **Timer drift in background tabs:** countdown computed from timestamps.
- **Browser autoplay blocks sound:** sound is unlocked by the first Start click.
- **Lost data if storage is cleared:** stated as a known limitation; JSON not synced.
- **Layout breakage on small screens:** mobile-first CSS tested at 375, 768, 1024 and 1440 px before submission.
