# Pomodoro Focus Timer

> Web Development Project | JavaScript Capstone | B.Sc. Computer Science | KG College of Arts and Science

## Live Demo
- Netlify: `<add your Netlify URL after deploying>`
- Vercel: `<add your Vercel URL after deploying>`

## Team
| Name | Roll no. | Role |
|---|---|---|
| Adithya T | 25BCS003 | Solo: design, development, testing, deployment, documentation |

## Problem Statement
Students lose focus during long study sessions and forget to take breaks. Phone clocks and plain stopwatches give no structure for alternating focus and rest, and no record of completed work. This app runs the Pomodoro Technique (focus, then a break) and keeps a log of finished sessions so progress is visible over time.

## Features
- [x] Start, pause, resume, reset and skip
- [x] Focus, short-break and long-break cycle, with a long break after N focus sessions
- [x] Configurable durations, saved in the browser
- [x] Countdown from timestamps, so it stays accurate in background tabs and during sleep
- [x] Five-second preview before the next session (can be turned off)
- [x] Optional task label per focus session, saved with the record
- [x] Session log with date, time, task and minutes; delete a wrong entry
- [x] Statistics: focus today, last 7 days, 7-day bar chart and streak
- [x] Chime (Web Audio) and optional desktop notifications
- [x] Keyboard shortcuts: Space = start or pause, R = reset, S = skip
- [x] Inline validation, empty and error states; no `alert()`
- [x] Responsive layout for 375, 768, 1024 and 1440 px
- [x] Works when opened directly from disk, on a local server and on Netlify or Vercel (checked in Chromium)
- [ ] Browser and device testing results (to be completed)
- [ ] Lighthouse scores (to be recorded after deployment)

## Tech Stack
HTML5, CSS3 (custom properties, Flexbox, Grid, media queries), vanilla JavaScript (ES6 classes and functions, timestamps, localStorage, Web Audio, Notifications API). No framework, CSS framework or jQuery.

## Screenshots
`<add screenshots of the Timer, Statistics and Settings screens to assets/images/ and link them here>`

## Folder Structure
```
pomodoro-focus-timer/
├── index.html
├── pages/                  (not needed: the three screens are sections of index.html)
├── css/
│   ├── style.css           (main styles and design tokens)
│   └── responsive.css      (media queries only)
├── js/
│   ├── app.js              (entry point, timer engine, statistics, page controller)
│   ├── storage.js          (localStorage helpers and validation)
│   └── ui.js               (DOM rendering, sound, notifications)
├── assets/
│   ├── images/
│   ├── icons/favicon.svg
│   └── fonts/
├── docs/
│   └── proposal.md
├── README.md
├── .gitignore
├── netlify.toml
└── vercel.json
```

## How to Run Locally
1. Extract the zip (or `git clone <repo-url>`).
2. Double-click `index.html`. It opens in your browser and works without a server.
3. Optional: in VS Code, right-click `index.html` → **Open with Live Server**. Open the `pomodoro-focus-timer` folder itself (the one that contains `index.html`).

The scripts are loaded as normal (classic) scripts in the order `storage.js`, `ui.js`, `app.js`, so the page works from a file, on Live Server, and on Netlify or Vercel.

## Testing
Logic tests for the timer engine, statistics and settings validation were run with a simulated clock (16 tests, all passing). They cover the focus to break cycle, the long break, skip and reset not recording sessions, pause and resume, a tab that was asleep, the auto-advance preview, streaks, local-date keys and settings validation.

Manual checks before submission: a full 25-minute session with a tab switch, a reload mid-session, denied notification permission, storage disabled, and every breakpoint.

## API Used
None. The app makes no network requests.

## Known Limitations
- Data is stored in one browser's localStorage. It is not shared across devices, and clearing site data erases it.
- The countdown is not restored after a page reload; the phase restarts from its full length. The cycle count is kept.
- Background tabs can delay timers, so a chime or notification may be a few seconds late.
- Sound needs the first Start click (browser autoplay rule). Notifications need permission and show only while the tab is in the background.
- Changes to durations during a running session apply from the next session.
- Statistics cover today and the last seven days.

## Future Scope
Cloud sync with accounts, subject-wise focus totals, longer charts, and a service worker for offline use.

## AI Tool Usage Declaration
Claude (Anthropic) was used to draft the first version of the code and documentation from the project brief. The team reviewed the code, ran the logic tests above and changed the work where needed. `<edit this section to describe exactly what you changed and wrote yourself>`

## Acknowledgements
- MDN Web Docs (Date, localStorage, Web Audio API, Notifications API): https://developer.mozilla.org
- JavaScript.info: https://javascript.info
- The Pomodoro Technique by Francesco Cirillo.
- Favicon: original SVG created for this project; no external assets.
