// Local storage helpers and settings validation (classic script, no import/export).
const Storage = (function () {
// Local storage helpers. Everything stays in this browser.
// If storage is blocked (private browsing, strict settings) the app keeps
// working from memory for the current page visit and shows a warning.

const DEFAULT_SETTINGS = Object.freeze({
  work: 25,
  short: 5,
  long: 15,
  untilLong: 4,
  sound: true,
  autoAdvance: true,
});

// Allowed whole-number ranges, in minutes (untilLong is a count).
const LIMITS = Object.freeze({
  work: [1, 180],
  short: [1, 60],
  long: [1, 120],
  untilLong: [1, 10],
});

const KEYS = Object.freeze({
  settings: 'pomo:settings',
  sessions: 'pomo:sessions',
  cycle: 'pomo:cycle',
});

const memory = new Map();
let persistent = true;

try {
  const probe = 'pomo:probe';
  window.localStorage.setItem(probe, '1');
  window.localStorage.removeItem(probe);
} catch (err) {
  persistent = false;
}

function isPersistent() {
  return persistent;
}

function readRaw(key) {
  if (!persistent) return memory.has(key) ? memory.get(key) : null;
  try {
    return window.localStorage.getItem(key);
  } catch (err) {
    return memory.get(key) ?? null;
  }
}

function writeRaw(key, text) {
  memory.set(key, text);
  if (!persistent) return true;
  try {
    window.localStorage.setItem(key, text);
    return true;
  } catch (err) {
    console.warn('Could not save to localStorage; keeping data for this visit only.', err);
    return false;
  }
}

function readJSON(key, fallback) {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`Ignoring unreadable data stored under ${key}.`, err);
    return fallback;
  }
}

function writeJSON(key, value) {
  return writeRaw(key, JSON.stringify(value));
}

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Check user-entered settings. Values arrive as strings from the form.
 * Returns the cleaned values and a message per invalid field.
 */
function validateSettings(raw) {
  const value = {};
  const errors = {};

  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    const text = String(raw[key] ?? '').trim();
    const number = Number(text);

    if (text === '') {
      errors[key] = 'Enter a number.';
    } else if (!Number.isInteger(number)) {
      errors[key] = 'Use a whole number.';
    } else if (number < min || number > max) {
      errors[key] = `Choose a value from ${min} to ${max}.`;
    } else {
      value[key] = number;
    }
  }

  value.sound = Boolean(raw.sound);
  value.autoAdvance = Boolean(raw.autoAdvance);

  return { valid: Object.keys(errors).length === 0, value, errors };
}

function loadSettings() {
  const stored = readJSON(KEYS.settings, {});
  const source = stored && typeof stored === 'object' ? stored : {};
  const { value } = validateSettings({ ...DEFAULT_SETTINGS, ...source });
  return { ...DEFAULT_SETTINGS, ...value };
}

function saveSettings(settings) {
  return writeJSON(KEYS.settings, settings);
}

function isValidSession(s) {
  return (
    s !== null &&
    typeof s === 'object' &&
    typeof s.id === 'string' &&
    Number.isFinite(s.minutes) &&
    s.minutes > 0 &&
    Number.isFinite(s.startedAt)
  );
}

function loadSessions() {
  const list = readJSON(KEYS.sessions, []);
  if (!Array.isArray(list)) return [];
  return list.filter(isValidSession).map((s) => ({
    id: s.id,
    label: typeof s.label === 'string' ? s.label.slice(0, 60) : '',
    minutes: s.minutes,
    startedAt: s.startedAt,
    endedAt: Number.isFinite(s.endedAt) ? s.endedAt : s.startedAt + s.minutes * 60000,
  }));
}

function saveSessions(sessions) {
  return writeJSON(KEYS.sessions, sessions);
}

/** Focus sessions completed in the current cycle. Ignored if it no longer fits the settings. */
function loadCycle(untilLong) {
  const count = readJSON(KEYS.cycle, 0);
  return Number.isInteger(count) && count >= 0 && count < untilLong ? count : 0;
}

function saveCycle(count) {
  return writeJSON(KEYS.cycle, count);
}

function clearAll() {
  for (const key of Object.values(KEYS)) {
    memory.delete(key);
    if (persistent) {
      try {
        window.localStorage.removeItem(key);
      } catch (err) {
        console.warn(`Could not remove ${key}.`, err);
      }
    }
  }
}

  return { DEFAULT_SETTINGS, LIMITS, isPersistent, uid, validateSettings, loadSettings, saveSettings, loadSessions, saveSessions, loadCycle, saveCycle, clearAll };
})();
