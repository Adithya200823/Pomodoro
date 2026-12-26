// Application logic: timer engine, statistics and page controller (classic script).
(function () {
const { DEFAULT_SETTINGS, LIMITS, clearAll, isPersistent, loadCycle, loadSessions, loadSettings,
  saveCycle, saveSessions, saveSettings, uid, validateSettings } = Storage;
const ui = UI;
// This file holds three parts: the timer engine, the statistics helpers and the page controller.

// ===================== Timer engine =====================
// Timer engine for the Pomodoro cycle.
//
// The countdown is always derived from an end timestamp (Date.now()), never by
// subtracting 1 from a counter every second. That keeps the clock correct when
// the tab is in the background (browsers throttle timers there) or the laptop
// sleeps: the next tick simply reads the real time left.

const PHASES = Object.freeze({ WORK: 'work', SHORT: 'short', LONG: 'long' });

const TICK_MS = 250;
const PREVIEW_MS = 5000;

class PomodoroTimer {
  /**
   * @param {{work:number, short:number, long:number, untilLong:number, autoAdvance:boolean}} config
   *        Durations are in minutes.
   * @param {number} cycleCount Focus sessions already completed in the current cycle.
   */
  constructor(config, cycleCount = 0) {
    this.config = { ...config };
    this.cycleCount = cycleCount;
    this.phase = PHASES.WORK;
    this.status = 'idle'; // 'idle' | 'running' | 'paused' | 'preview'
    this.remainingMs = this.durationOf(PHASES.WORK);
    this.endAt = 0;
    this.previewEndAt = 0;
    this.startedAt = null; // when the current focus session first started
    this.listeners = new Set();
    this.intervalId = setInterval(() => this.tick(), TICK_MS);
  }

  durationOf(phase) {
    return this.config[phase] * 60 * 1000;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(type, extra = {}) {
    const state = this.snapshot();
    this.listeners.forEach((listener) => listener(type, state, extra));
  }

  snapshot() {
    return {
      phase: this.phase,
      status: this.status,
      cycleCount: this.cycleCount,
      untilLong: this.config.untilLong,
      totalMs: this.durationOf(this.phase),
      remainingMs: this.currentRemaining(),
      previewRemainingMs: Math.max(0, this.previewEndAt - Date.now()),
    };
  }

  currentRemaining() {
    if (this.status === 'running') return Math.max(0, this.endAt - Date.now());
    return this.remainingMs;
  }

  start() {
    if (this.status === 'running') return;
    if (this.phase === PHASES.WORK && this.startedAt === null) this.startedAt = Date.now();
    this.status = 'running';
    this.endAt = Date.now() + this.remainingMs;
    this.emit('start');
  }

  pause() {
    if (this.status !== 'running') return;
    this.remainingMs = this.currentRemaining();
    this.status = 'paused';
    this.emit('pause');
  }

  /** Start or pause. During the 5-second preview it starts the next phase at once. */
  toggle() {
    if (this.status === 'running') this.pause();
    else this.start();
  }

  reset() {
    this.status = 'idle';
    this.startedAt = null;
    this.remainingMs = this.durationOf(this.phase);
    this.emit('reset');
  }

  /** Move on without logging the current session. */
  skip() {
    this.advance({ record: false });
    this.emit('skip');
  }

  /**
   * Apply new durations. A running or paused phase keeps its remaining time;
   * an idle or previewing phase picks up the new length straight away.
   */
  setConfig(config) {
    this.config = { ...this.config, ...config };
    if (this.cycleCount >= this.config.untilLong) this.cycleCount = 0;
    if (this.status === 'idle' || this.status === 'preview') {
      this.remainingMs = this.durationOf(this.phase);
    }
    this.emit('config');
  }

  resetCycle() {
    this.cycleCount = 0;
    this.emit('config');
  }

  /**
   * Finish the current phase and queue the next one.
   * Returns the completed focus session, or null when nothing was recorded.
   */
  advance({ record }) {
    const finished = this.phase;
    let completed = null;
    let next;

    if (finished === PHASES.WORK) {
      if (record) {
        completed = {
          minutes: this.config.work,
          startedAt: this.startedAt ?? Date.now(),
          endedAt: Date.now(),
        };
        this.cycleCount += 1;
      }
      if (this.cycleCount >= this.config.untilLong) {
        next = PHASES.LONG;
        this.cycleCount = 0;
      } else {
        next = PHASES.SHORT;
      }
    } else {
      next = PHASES.WORK;
    }

    this.startedAt = null;
    this.phase = next;
    this.remainingMs = this.durationOf(next);

    if (this.config.autoAdvance) {
      this.status = 'preview';
      this.previewEndAt = Date.now() + PREVIEW_MS;
    } else {
      this.status = 'idle';
    }
    return completed;
  }

  tick() {
    const now = Date.now();

    if (this.status === 'running' && now >= this.endAt) {
      const completed = this.advance({ record: true });
      this.emit('complete', { completed });
      return;
    }

    if (this.status === 'preview' && now >= this.previewEndAt) {
      this.start();
      return;
    }

    this.emit('tick');
  }

  destroy() {
    clearInterval(this.intervalId);
    this.listeners.clear();
  }
}

// ===================== Statistics =====================
// Pure statistics helpers. No DOM access, so they are easy to test by hand.

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD. Avoids toISOString(), which uses UTC and shifts evenings in India. */
function dayKey(timestamp) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysBefore(timestamp, n) {
  const d = new Date(timestamp);
  d.setDate(d.getDate() - n);
  return d;
}

/**
 * Totals for today, the last seven days (including today), a per-day list for
 * the chart, and the current streak of consecutive days with at least one session.
 * A streak that has not yet had a session today still counts from yesterday.
 */
function summarise(sessions, now = Date.now()) {
  const byDay = new Map();

  for (const session of sessions) {
    const key = dayKey(session.startedAt);
    const entry = byDay.get(key) ?? { minutes: 0, count: 0 };
    entry.minutes += session.minutes;
    entry.count += 1;
    byDay.set(key, entry);
  }

  const days = [];
  for (let n = 6; n >= 0; n -= 1) {
    const d = daysBefore(now, n);
    const key = dayKey(d);
    const entry = byDay.get(key) ?? { minutes: 0, count: 0 };
    days.push({ key, label: WEEKDAYS[d.getDay()], minutes: entry.minutes, count: entry.count });
  }

  const last7 = days.reduce(
    (acc, day) => ({ minutes: acc.minutes + day.minutes, count: acc.count + day.count }),
    { minutes: 0, count: 0 },
  );

  let cursor = byDay.has(dayKey(now)) ? now : daysBefore(now, 1);
  let streak = 0;
  while (byDay.has(dayKey(cursor))) {
    streak += 1;
    cursor = daysBefore(cursor, 1);
  }

  const today = days[days.length - 1];
  return {
    today: { minutes: today.minutes, count: today.count },
    last7,
    days,
    streak,
  };
}

// ===================== Controller =====================
// Entry point. Connects the timer engine, storage and the page.

const $ = (id) => document.getElementById(id);
const CLEAR_CONFIRM_MS = 4000;

let settings = { ...DEFAULT_SETTINGS };
let sessions = [];
let timer = null;
let pendingLabel = null; // task label captured when the current focus session starts
let clearArmedAt = 0;

function timerConfig(s) {
  return {
    work: s.work,
    short: s.short,
    long: s.long,
    untilLong: s.untilLong,
    autoAdvance: s.autoAdvance,
  };
}

function init() {
  settings = loadSettings();
  sessions = loadSessions();
  timer = new PomodoroTimer(timerConfig(settings), loadCycle(settings.untilLong));
  timer.subscribe(onTimerEvent);

  if (!isPersistent()) {
    ui.notice(
      'Browser storage is turned off, so sessions and settings will not be kept after you leave this page.',
      'warn',
      { sticky: true },
    );
  }

  ui.initRing();
  fillSettingsForm(settings);
  bindEvents();
  ui.renderTimer(timer.snapshot());
  ui.renderStats(summarise(sessions), sessions);
  ui.renderNotificationStatus();
}

function onTimerEvent(type, state, extra = {}) {
  if (type === 'tick') {
    ui.renderTimer(state);
    return;
  }

  if (type === 'start' && state.phase === PHASES.WORK && pendingLabel === null) {
    pendingLabel = $('task-label').value.trim().slice(0, 60);
  }

  if (type === 'complete') {
    if (extra.completed) {
      recordSession(extra.completed);
      const next = state.phase === PHASES.LONG ? 'Time for a long break.' : 'Time for a short break.';
      ui.notify('Focus session complete', next);
      ui.announce(`Focus session complete. ${next}`);
    } else {
      ui.notify('Break is over', 'Time to focus.');
      ui.announce('Break is over. Focus session next.');
    }
    if (settings.sound) ui.playChime();
    pendingLabel = null;
  }

  if (type === 'start') {
    ui.announce(state.phase === PHASES.WORK ? 'Focus session started.' : 'Break started.');
  } else if (type === 'pause') {
    ui.announce('Timer paused.');
  } else if (type === 'reset') {
    ui.announce('Timer reset.');
    pendingLabel = null;
  } else if (type === 'skip') {
    ui.announce(`Skipped. Next up: ${ui.PHASE_NAMES[state.phase].toLowerCase()}.`);
    pendingLabel = null;
  }

  saveCycle(state.cycleCount);
  ui.renderTimer(state);
}

function recordSession(completed) {
  sessions = [
    ...sessions,
    {
      id: uid(),
      label: pendingLabel ?? '',
      minutes: completed.minutes,
      startedAt: completed.startedAt,
      endedAt: completed.endedAt,
    },
  ];
  saveSessions(sessions);
  ui.renderStats(summarise(sessions), sessions);
}

function fillSettingsForm(s) {
  for (const key of Object.keys(LIMITS)) {
    $(`set-${key}`).value = String(s[key]);
  }
  $('set-sound').checked = s.sound;
  $('set-auto').checked = s.autoAdvance;
  ui.showFieldErrors({});
}

function readSettingsForm() {
  return {
    work: $('set-work').value,
    short: $('set-short').value,
    long: $('set-long').value,
    untilLong: $('set-untilLong').value,
    sound: $('set-sound').checked,
    autoAdvance: $('set-auto').checked,
  };
}

function onSaveSettings(event) {
  event.preventDefault();
  const { valid, value, errors } = validateSettings(readSettingsForm());
  ui.showFieldErrors(errors);

  if (!valid) {
    const firstKey = Object.keys(errors)[0];
    $(`set-${firstKey}`).focus();
    ui.notice('Fix the highlighted fields to save.', 'error');
    return;
  }

  settings = { ...settings, ...value };
  saveSettings(settings);
  timer.setConfig(timerConfig(settings));

  const running = timer.status === 'running' || timer.status === 'paused';
  ui.notice(
    running
      ? 'Settings saved. The new lengths apply from the next session.'
      : 'Settings saved.',
    'ok',
  );
}

function onClearData(event) {
  const button = event.currentTarget;
  const now = Date.now();

  if (now - clearArmedAt > CLEAR_CONFIRM_MS) {
    clearArmedAt = now;
    button.textContent = 'Click again to erase everything';
    setTimeout(() => {
      button.textContent = 'Erase all data';
    }, CLEAR_CONFIRM_MS);
    return;
  }

  clearAll();
  sessions = [];
  settings = { ...DEFAULT_SETTINGS };
  timer.setConfig(timerConfig(settings));
  timer.resetCycle();
  saveCycle(0);
  fillSettingsForm(settings);
  ui.renderStats(summarise(sessions), sessions);
  button.textContent = 'Erase all data';
  clearArmedAt = 0;
  ui.notice('All sessions and settings were erased.', 'ok');
}

function onLogClick(event) {
  const button = event.target.closest('button[data-delete]');
  if (!button) return;
  sessions = sessions.filter((session) => session.id !== button.dataset.delete);
  saveSessions(sessions);
  ui.renderStats(summarise(sessions), sessions);
  $('log-heading').focus();
  ui.announce('Session deleted.');
}

async function onEnableNotifications() {
  const state = ui.notificationState();
  if (state === 'default') {
    await Notification.requestPermission();
  }
  ui.renderNotificationStatus();
}

function setView(name) {
  document.querySelectorAll('.tab').forEach((tab) => {
    if (tab.dataset.view === name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  document.querySelectorAll('.view').forEach((view) => {
    view.hidden = view.id !== `view-${name}`;
  });
  if (name === 'stats') ui.renderStats(summarise(sessions), sessions);
}

function onKeydown(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest?.('input, textarea, select, button, a, [contenteditable="true"]')) return;
  if ($('view-timer').hidden) return;

  if (event.code === 'Space') {
    event.preventDefault();
    ui.unlockAudio();
    timer.toggle();
  } else if (event.key.toLowerCase() === 'r') {
    timer.reset();
  } else if (event.key.toLowerCase() === 's') {
    timer.skip();
  }
}

function bindEvents() {
  $('btn-start').addEventListener('click', () => {
    ui.unlockAudio();
    timer.toggle();
  });
  $('task-label').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    }
  });
  $('btn-reset').addEventListener('click', () => timer.reset());
  $('btn-skip').addEventListener('click', () => timer.skip());

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => setView(tab.dataset.view));
  });

  $('settings-form').addEventListener('submit', onSaveSettings);
  $('btn-defaults').addEventListener('click', () => {
    fillSettingsForm(DEFAULT_SETTINGS);
    ui.notice('Defaults restored. Press Save settings to keep them.', 'ok');
  });
  $('btn-notify').addEventListener('click', onEnableNotifications);
  $('btn-clear').addEventListener('click', onClearData);
  $('log-body').addEventListener('click', onLogClick);
  document.addEventListener('keydown', onKeydown);
}

init();

})();
