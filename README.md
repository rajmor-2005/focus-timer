# Focus — Pomodoro Timer

A calm, minimal Pomodoro timer that keeps exact time, remembers your progress and works offline. Built with plain HTML, CSS and JavaScript.

**Live demo:** [rajmor-2005.github.io/focus-timer](https://rajmor-2005.github.io/focus-timer/)

[![Focus timer mid-session: a coral progress ring around the countdown, the task "Write the project report" above it, and two of four session dots filled](docs/screenshot.png)](https://rajmor-2005.github.io/focus-timer/)

---

## Features

- **Three modes:** Focus (25 min), Short break (5 min) and Long break (15 min). A long break comes automatically after every 4 focus sessions.
- **Accurate timing:** time left is calculated from timestamps, so the timer stays exact in background tabs and after a page refresh.
- **Progress ring:** an animated SVG ring around the countdown, and the remaining time in the browser tab title (`12:34 · Focus`).
- **Task label:** an optional "What are you working on?" note above the timer.
- **Session tracking:** dots show progress toward the long break; today's sessions and focus minutes appear under the timer.
- **Weekly stats:** a 7-day bar chart of focus minutes, drawn with plain HTML and CSS (no chart library).
- **Sounds:** a soft chime and an optional tick, generated with the Web Audio API (no audio files), with volume control and mute.
- **Notifications:** a desktop or phone notification when a session ends. Permission is only requested after you first press Start.
- **Settings:** custom durations, long-break interval, auto-start breaks and focus, sound, volume, notifications and theme.
- **Themes:** dark (default), light, or follow the system setting. Each mode has its own color mood with smooth transitions.
- **Keyboard shortcuts** for every main action (see below).
- **Accessible:** semantic HTML, labelled controls, visible focus rings, screen-reader announcements and WCAG AA contrast in both themes. Respects reduced motion.
- **Installable PWA:** add it to your home screen or desktop. It works fully offline after the first visit.
- **Resilient:** survives refreshes, midnight rollover, corrupted data and blocked storage.

## Tech stack

| Area | Choice |
| --- | --- |
| Markup and styles | HTML5, modern CSS (custom properties, `@property`, container queries, `color-mix`) |
| Logic | Vanilla JavaScript, ES modules, no framework, no build step |
| Sound | Web Audio API |
| Offline / install | Service worker, Web App Manifest |
| Storage | `localStorage` (every access wrapped in `try/catch`) |
| Fonts | Space Grotesk (UI) and JetBrains Mono (digits) via Google Fonts |
| Tests | Node's built-in test runner (`node:test`) |
| Hosting | GitHub Pages |

## Run it locally

ES modules and service workers need a real web server (browsers block them on `file://` pages), so you need one command:

```bash
# 1. Get the code
git clone https://github.com/rajmor-2005/focus-timer.git
cd focus-timer

# 2. Serve it (needs Node.js)
npx serve .
```

Then open **http://localhost:3000**. Prefer VS Code? The **Live Server** extension works too.

### Run the tests

```bash
npm test
```

This runs 36 tests covering the timer engine, stats, settings validation and storage fallbacks.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Start / pause |
| `R` | Reset |
| `S` | Skip to the next session |
| `1` `2` `3` | Focus / Short break / Long break |
| `?` | Show shortcuts |
| `Esc` | Close a panel |

## Project structure

```
focus-timer/
├── index.html            # Page structure, dialogs, meta tags
├── manifest.json         # PWA name, colors and icons
├── sw.js                 # Service worker: offline cache
├── css/
│   └── styles.css        # Design tokens, themes, layout, components
├── js/
│   ├── app.js            # Entry point: state, events, wiring
│   ├── timer.js          # Pure timer logic (timestamps, modes, cycle)
│   ├── stats.js          # Pure stats logic (daily totals, 7-day history)
│   ├── settings.js       # Defaults, validation, settings form
│   ├── storage.js        # Safe localStorage helpers
│   ├── ui.js             # Rendering: ring, title, dots, chart, theme
│   ├── audio.js          # Web Audio chime and tick
│   └── notifications.js  # Browser notifications
├── icons/                # App icons and favicon
├── scripts/
│   └── make-icons.mjs    # Generates the PNG icons with code
└── tests/                # node:test unit tests
```

## How it works (in short)

- **Time comes from the clock.** Pressing Start stores `endsAt = now + remaining`. The display shows `endsAt - Date.now()`, so throttled background tabs can't make the timer drift.
- **Logic is separate from the page.** `timer.js` and `stats.js` are pure functions: they take state and a time and return new state. That keeps them easy to test and to reason about.
- **Never trust stored data.** Everything read from `localStorage` is validated. Broken or missing values fall back to safe defaults.
- **Offline first.** The service worker caches the app shell and serves it with a *stale-while-revalidate* strategy: instant from the cache, refreshed in the background.

## What I learned

- Why timestamp-based timers beat "subtract one every second" timers, and how browsers throttle background tabs.
- Structuring an app into small ES modules, and keeping logic pure so it can be unit-tested with `node:test`.
- Designing with tokens: CSS custom properties, themes, and animating variables with `@property`.
- Accessibility in practice: semantic HTML, `aria-live`, focus management with `<dialog>`, contrast checks and reduced motion.
- Web Audio basics: oscillators, gain envelopes and browser autoplay rules.
- How service workers, caching strategies and the Web App Manifest make a site installable and offline-ready.
- Measuring performance with Lighthouse and fixing the actual cause instead of guessing.

## Future ideas

- Keep multiple open tabs in sync (the `storage` event).
- Longer history with CSV export.
- A small task list with focus time per task.
- More sound choices and a "focus music" option.
- GitHub Actions to run the tests on every push.
- Translations (i18n).

## License

[MIT](LICENSE)
