/* ============================================================
   LeetCode Smart Timer — content.js
   Manifest V3 Content Script
   ============================================================
   Responsibilities:
   - Wait for the problem description to load
   - Inject a floating timer widget
   - Persist elapsed time via chrome.storage.local (key = slug)
   - Auto-start, pause on tab hide, resume on tab focus
   - Detect successful submission and lock the timer
   ============================================================ */

'use strict';

// ─── Constants ──────────────────────────────────────────────

const TIMER_ID              = 'custom-lc-timer';
const DESC_SELECTOR         = '[data-track-load="description_content"]';
const ACCEPTED_TEXT         = 'Accepted';
const ACCEPTED_COLOR        = 'rgb(44, 187, 93)';
const ALREADY_SOLVED_CLASS  = '.text-sd-green-s';
const POLL_INTERVAL_MS      = 500;   // how often to poll for the description
const SUBMIT_CHECK_MS       = 1000;  // how often to check for Accepted verdict
const MAX_POLL_ATTEMPTS     = 120;   // give up after ~60s
const POSITION_KEY          = 'lc-timer-position'; // storage key for widget position

// ─── Utility helpers ────────────────────────────────────────

/**
 * Extract the problem slug from the URL.
 * e.g. https://leetcode.com/problems/two-sum/description/ → "two-sum"
 */
function getProblemSlug() {
  const match = window.location.pathname.match(/\/problems\/([^/]+)/);
  return match ? match[1] : null;
}

/**
 * Format raw seconds as  HH:MM:SS  (hours only shown when >= 1h).
 */
function formatTime(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');

  if (h > 0) {
    return `${h}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

// ─── Storage helpers ────────────────────────────────────────

/**
 * Read a key from chrome.storage.local.
 * Returns a Promise that resolves with the stored value (or undefined).
 */
function storageGet(key) {
  return new Promise((resolve) => {
    chrome.storage.local.get([key], (result) => {
      resolve(result[key]);
    });
  });
}

/**
 * Write one or more key/value pairs to chrome.storage.local.
 */
function storageSet(obj) {
  return new Promise((resolve) => {
    chrome.storage.local.set(obj, resolve);
  });
}

// ─── DOM polling helpers ─────────────────────────────────────

/**
 * Poll the DOM every `intervalMs` until `selector` is found
 * or `maxAttempts` is reached.
 * Returns a Promise that resolves with the element (or null on timeout).
 */
function waitForElement(selector, intervalMs = POLL_INTERVAL_MS, maxAttempts = MAX_POLL_ATTEMPTS) {
  return new Promise((resolve) => {
    let attempts = 0;

    const id = setInterval(() => {
      const el = document.querySelector(selector);

      if (el) {
        clearInterval(id);
        resolve(el);
        return;
      }

      attempts++;
      if (attempts >= maxAttempts) {
        clearInterval(id);
        resolve(null); // timed out
      }
    }, intervalMs);
  });
}

// ─── Timer Widget ────────────────────────────────────────────

class LeetCodeTimer {
  constructor(slug) {
    this.slug         = slug;
    this.finishedKey  = slug + '_finished';

    this.secondsElapsed = 0;
    this.isRunning      = false;
    this.isFinished     = false;
    this.tickInterval   = null;   // setInterval handle for the clock
    this.submitInterval = null;   // setInterval handle for submission polling

    this.widget = null; // the DOM element
    this.savedPosition = null; // { x, y } in pixels from top-left
  }

  // ── Widget lifecycle ──────────────────────────────────────

  /**
   * Create and inject the floating timer DOM element.
   */
  createWidget() {
    // Guard: don't double-inject
    if (document.getElementById(TIMER_ID)) return;

    const div = document.createElement('div');
    div.id = TIMER_ID;
    div.textContent = formatTime(this.secondsElapsed);
    document.body.appendChild(div);

    this.widget = div;

    // Restore saved position (if any), otherwise default bottom-right
    if (this.savedPosition) {
      this.applyPosition(this.savedPosition.x, this.savedPosition.y);
    }

    // Make draggable (also handles click vs drag distinction)
    this.makeDraggable(div);
  }

  /**
   * Apply an absolute position to the widget (switches from fixed-corner
   * CSS defaults to explicit left/top coordinates).
   */
  applyPosition(x, y) {
    const el = this.widget;
    // Clamp to viewport so it never goes off-screen
    const maxX = window.innerWidth  - el.offsetWidth;
    const maxY = window.innerHeight - el.offsetHeight;
    const cx = Math.max(0, Math.min(x, maxX));
    const cy = Math.max(0, Math.min(y, maxY));

    el.style.left   = cx + 'px';
    el.style.top    = cy + 'px';
    el.style.right  = 'unset';
    el.style.bottom = 'unset';
  }

  /**
   * Wire up drag-and-drop on the widget.
   * A movement of >4px is treated as a drag; anything less is a click.
   */
  makeDraggable(el) {
    let startX, startY;       // pointer coords at mousedown
    let startLeft, startTop;  // widget coords at mousedown
    let isDragging = false;
    let hasMoved   = false;
    const DRAG_THRESHOLD = 4; // pixels

    const onMouseDown = (e) => {
      // Only primary button
      if (e.button !== 0) return;

      isDragging = true;
      hasMoved   = false;

      startX = e.clientX;
      startY = e.clientY;

      // Capture current rendered position (works even before first drag)
      const rect = el.getBoundingClientRect();
      startLeft = rect.left;
      startTop  = rect.top;

      el.classList.add('dragging');
      e.preventDefault(); // prevent text selection while dragging
    };

    const onMouseMove = (e) => {
      if (!isDragging) return;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!hasMoved && Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) {
        return; // haven't crossed threshold yet
      }
      hasMoved = true;

      this.applyPosition(startLeft + dx, startTop + dy);
    };

    const onMouseUp = (e) => {
      if (!isDragging) return;
      isDragging = false;
      el.classList.remove('dragging');

      if (hasMoved) {
        // Save new position to storage
        const rect = el.getBoundingClientRect();
        const pos = { x: rect.left, y: rect.top };
        this.savedPosition = pos;
        storageSet({ [POSITION_KEY]: pos });
      } else {
        // No movement → treat as a click (toggle pause/resume)
        if (!this.isFinished) {
          if (this.isRunning) {
            this.pause(/* saveNow */ true);
          } else {
            this.resume();
          }
        }
      }
    };

    el.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup',   onMouseUp);
  }

  /**
   * Update the widget's displayed time and CSS classes.
   */
  updateWidget() {
    if (!this.widget) return;
    this.widget.textContent = formatTime(this.secondsElapsed);

    this.widget.classList.toggle('paused',   !this.isRunning && !this.isFinished);
    this.widget.classList.toggle('finished', this.isFinished);
  }

  // ── Timer control ─────────────────────────────────────────

  /**
   * Start the 1-second tick interval.
   */
  startTick() {
    if (this.tickInterval) return; // already ticking
    this.tickInterval = setInterval(() => {
      this.secondsElapsed++;
      this.updateWidget();
      // Persist every 5 seconds to avoid hammering storage on every tick
      if (this.secondsElapsed % 5 === 0) {
        this.save();
      }
    }, 1000);
  }

  /**
   * Stop the tick interval without changing the running state.
   */
  stopTick() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  /**
   * Resume (or start) the timer.
   */
  resume() {
    if (this.isFinished) return;
    this.isRunning = true;
    this.startTick();
    this.updateWidget();
  }

  /**
   * Pause the timer and optionally persist the current time.
   * @param {boolean} saveNow – whether to write to storage immediately
   */
  pause(saveNow = false) {
    this.isRunning = false;
    this.stopTick();
    this.updateWidget();
    if (saveNow) {
      this.save();
    }
  }

  /**
   * Permanently lock the timer (Accepted / already solved).
   */
  lock() {
    this.isFinished = true;
    this.isRunning  = false;
    this.stopTick();
    this.stopSubmitPoller();
    this.updateWidget();
    this.saveFinished();
  }

  // ── Storage ───────────────────────────────────────────────

  async save() {
    await storageSet({ [this.slug]: this.secondsElapsed });
  }

  async saveFinished() {
    await storageSet({
      [this.slug]:          this.secondsElapsed,
      [this.finishedKey]:   true,
    });
  }

  // ── Submission detection ──────────────────────────────────

  /**
   * Poll the DOM every SUBMIT_CHECK_MS to see if an "Accepted"
   * verdict has appeared.
   *
   * Conditions:
   *   1. A <span> whose innerText is exactly 'Accepted'
   *   2. Its computed color is exactly rgb(44, 187, 93)
   */
  startSubmitPoller() {
    if (this.submitInterval) return;

    this.submitInterval = setInterval(() => {
      this.checkForAccepted();
    }, SUBMIT_CHECK_MS);
  }

  stopSubmitPoller() {
    if (this.submitInterval) {
      clearInterval(this.submitInterval);
      this.submitInterval = null;
    }
  }

  checkForAccepted() {
    // Already locked — nothing to do
    if (this.isFinished) {
      this.stopSubmitPoller();
      return;
    }

    const spans = document.querySelectorAll('span');
    for (const span of spans) {
      if (span.innerText.trim() !== ACCEPTED_TEXT) continue;

      const computedColor = window.getComputedStyle(span).color;
      if (computedColor === ACCEPTED_COLOR) {
        // Found it — lock the timer!
        this.lock();
        return;
      }
    }
  }

  // ── Initialisation ────────────────────────────────────────

  /**
   * Load persisted state from storage, build the widget, and begin.
   */
  async init() {
    // Read persisted values in parallel (including saved position)
    const [savedSeconds, isFinished, savedPosition] = await Promise.all([
      storageGet(this.slug),
      storageGet(this.finishedKey),
      storageGet(POSITION_KEY),
    ]);

    // Restore elapsed time (default to 0)
    this.secondsElapsed = (typeof savedSeconds === 'number') ? savedSeconds : 0;

    // Restore saved position (if any)
    if (savedPosition && typeof savedPosition.x === 'number') {
      this.savedPosition = savedPosition;
    }

    // Inject the widget into the page
    this.createWidget();

    // ── Check if already solved ──────────────────────────────
    // 1. Persisted finished flag
    if (isFinished === true) {
      this.isFinished = true;
      this.updateWidget();
      return; // don't start anything
    }

    // 2. Green check visible in the problem header (already submitted before)
    if (document.querySelector(ALREADY_SOLVED_CLASS)) {
      this.lock();
      return;
    }

    // ── Not finished: start running ──────────────────────────
    this.resume();
    this.startSubmitPoller();

    // ── Visibility / tab-focus handling ──────────────────────
    document.addEventListener('visibilitychange', () => {
      if (this.isFinished) return;

      if (document.hidden) {
        // Tab went background: pause and save immediately
        this.pause(/* saveNow */ true);
      } else {
        // Tab came back to foreground: resume
        this.resume();
      }
    });
  }
}

// ─── Entry point ─────────────────────────────────────────────

(async function main() {
  // 1. Extract problem slug from URL
  const slug = getProblemSlug();
  if (!slug) return; // not a problem page — bail out

  // 2. Wait for the problem description to load so the page is ready
  const descEl = await waitForElement(DESC_SELECTOR);
  if (!descEl) {
    // Description never appeared (e.g. network error) — still try to init
    console.warn('[LCTimer] Description element never found, proceeding anyway.');
  }

  // 3. Small extra delay to let React fully hydrate before we inspect the DOM
  await new Promise((r) => setTimeout(r, 300));

  // 4. Create timer and initialise
  const timer = new LeetCodeTimer(slug);
  await timer.init();
})();
