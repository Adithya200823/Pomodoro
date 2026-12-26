// DOM rendering, sound and notifications (classic script, no import/export).
const UI = (function () {
// DOM rendering. Text is written with textContent or createElement, never with
// innerHTML, so a task label typed by the user cannot inject markup.

const $ = (id) => document.getElementById(id);

const RING_RADIUS = 54;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const DEFAULT_TITLE = 'Pomodoro Focus Timer';
const STATUS_LABELS = { idle: 'Start', running: 'Pause', paused: 'Resume', preview: 'Start now' };

const PHASE_NAMES = { work: 'Focus', short: 'Short break', long: 'Long break' };

const PHASES_WORK = 'work';
const PHASES_SHORT = 'short';

const pad = (n) => String(n).padStart(2, '0');

function formatClock(ms) {
  const totalSeconds = Math.ceil(ms / 1000); // round up so 00:00 only shows at the very end
  return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}`;
}

function formatMinutes(total) {
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

function pluralize(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function initRing() {
  const ring = $('ring');
  ring.style.strokeDasharray = `${RING_LENGTH} ${RING_LENGTH}`;
  ring.style.strokeDashoffset = '0';
}

function cycleText(state) {
  const count = state.cycleCount;
  const total = state.untilLong;
  if (state.phase === PHASES_WORK) {
    return `Focus session ${count + 1} of ${total} before a long break`;
  }
  if (state.phase === PHASES_SHORT) {
    return `Short break after focus session ${count} of ${total}`;
  }
  return 'Long break. The next cycle starts after it.';
}

function renderTimer(state) {
  const clockText = formatClock(state.remainingMs);
  const fraction = state.totalMs > 0 ? state.remainingMs / state.totalMs : 0;

  $('clock').textContent = clockText;
  $('ring').style.strokeDashoffset = String(RING_LENGTH * (1 - fraction));
  document.body.dataset.phase = state.phase;
  $('phase-label').textContent = PHASE_NAMES[state.phase];
  $('cycle-info').textContent = cycleText(state);

  $('btn-start').textContent = STATUS_LABELS[state.status];
  $('btn-reset').disabled = state.status === 'idle' && state.remainingMs === state.totalMs;

  const preview = $('preview');
  preview.hidden = state.status !== 'preview';
  if (!preview.hidden) {
    const seconds = Math.ceil(state.previewRemainingMs / 1000);
    preview.textContent = `${PHASE_NAMES[state.phase]} starts in ${seconds} second${seconds === 1 ? '' : 's'}…`;
  }

  document.title =
    state.status === 'idle'
      ? DEFAULT_TITLE
      : `${clockText} · ${PHASE_NAMES[state.phase]} · Pomodoro`;
}

function renderStats(summary, sessions) {
  $('stat-today').textContent = formatMinutes(summary.today.minutes);
  $('stat-today-sub').textContent = pluralize(summary.today.count, 'session');
  $('stat-week').textContent = formatMinutes(summary.last7.minutes);
  $('stat-week-sub').textContent = `${pluralize(summary.last7.count, 'session')} in the last 7 days`;
  $('stat-streak').textContent = pluralize(summary.streak, 'day');
  renderChart(summary.days);
  renderLog(sessions);
}

function renderChart(days) {
  const list = $('bars');
  const peak = Math.max(1, ...days.map((day) => day.minutes));
  const items = days.map((day) => {
    const item = document.createElement('li');
    item.className = 'bar';

    const track = document.createElement('span');
    track.className = 'bar-track';
    const fill = document.createElement('span');
    fill.className = 'bar-fill';
    fill.style.setProperty('--h', `${Math.round((day.minutes / peak) * 100)}%`);
    track.append(fill);

    const name = document.createElement('span');
    name.className = 'bar-day';
    name.textContent = day.label;

    const value = document.createElement('span');
    value.className = 'bar-value';
    value.textContent = `${day.minutes} min`;

    item.append(track, name, value);
    return item;
  });
  list.replaceChildren(...items);
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function renderLog(sessions) {
  const rows = [...sessions]
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((session) => {
      const tr = document.createElement('tr');
      const when = formatDateTime(session.startedAt);

      const actions = document.createElement('td');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-small';
      remove.dataset.delete = session.id;
      remove.textContent = 'Delete';
      remove.setAttribute('aria-label', `Delete session from ${when}`);
      actions.append(remove);

      tr.append(cell(when), cell(session.label || '—'), cell(String(session.minutes)), actions);
      return tr;
    });

  $('log-body').replaceChildren(...rows);
  $('log-table').hidden = rows.length === 0;
  $('log-empty').hidden = rows.length > 0;
}

function renderNotificationStatus() {
  const state = notificationState();
  const messages = {
    granted: 'Notifications are on. You will be told when a session ends while this tab is in the background.',
    default: 'Notifications are off. Allow them to hear about session ends while you work in another tab.',
    denied: 'Notifications are blocked. Allow them in your browser’s site settings.',
    unsupported: 'This browser does not support notifications.',
  };
  $('notify-status').textContent = messages[state];
  $('btn-notify').disabled = state === 'granted' || state === 'unsupported' || state === 'denied';
}

function notificationState() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function notify(title, body) {
  if (notificationState() !== 'granted' || !document.hidden) return false;
  try {
    new Notification(title, { body, silent: true });
    return true;
  } catch (err) {
    console.warn('Notification could not be shown.', err);
    return false;
  }
}

let noticeTimer = null;

function notice(message, kind = 'ok', { sticky = false } = {}) {
  const el = $('notice');
  clearTimeout(noticeTimer);
  el.textContent = message;
  el.className = `notice notice-${kind}`;
  el.hidden = false;
  if (!sticky) {
    noticeTimer = setTimeout(() => {
      el.hidden = true;
    }, 5000);
  }
}

let announceTimer = null;

/** Text for screen readers. Cleared first so repeated messages are announced again. */
function announce(message) {
  const el = $('announce');
  el.textContent = '';
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    el.textContent = message;
  }, 60);
}

function showFieldErrors(errors) {
  for (const key of ['work', 'short', 'long', 'untilLong']) {
    const input = $(`set-${key}`);
    const message = errors[key] ?? '';
    $(`err-${key}`).textContent = message;
    input.setAttribute('aria-invalid', String(message !== ''));
  }
}

// ---- Sound -----------------------------------------------------------------
// Browsers only allow audio after a user gesture, so the context is created
// inside the Start click handler.

let audioCtx = null;

function unlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx ||= new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (err) {
    console.warn('Audio is unavailable in this browser.', err);
  }
}

function playChime() {
  if (!audioCtx || audioCtx.state !== 'running') return false;
  const t0 = audioCtx.currentTime;
  [660, 880, 990].forEach((frequency, i) => {
    const start = t0 + i * 0.25;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.55);
  });
  return true;
}

  return { RING_LENGTH, PHASE_NAMES, formatClock, initRing, renderTimer, renderStats, renderNotificationStatus, notificationState, notify, notice, announce, showFieldErrors, unlockAudio, playChime };
})();
