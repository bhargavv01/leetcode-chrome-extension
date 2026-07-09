# ⏱️ LeetCode Smart Timer — Chrome Extension

A polished, floating timer that lives on every LeetCode problem page, tracks your solving time, auto-pauses when you switch tabs, and celebrates your **Accepted** submissions.

---

## 📁 Project Structure

```
leetcode-smart-timer/
├── manifest.json   ← Extension manifest (Manifest V3)
├── content.js      ← All timer logic injected into LeetCode pages
├── styles.css      ← Floating widget styles (running / paused / finished)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 🚀 Installing the Extension (Developer Mode)

1. Open Chrome and navigate to `chrome://extensions/`
2. Toggle **Developer mode** ON (top-right corner)
3. Click **Load unpacked**
4. Select the `leetcode-smart-timer/` folder
5. Open any LeetCode problem — the timer appears in the bottom-right corner!

---

## ✨ Features

| Feature | Details |
|---|---|
| **Auto-start** | Timer begins as soon as the problem loads |
| **Persisted state** | Time is saved per-problem via `chrome.storage.local` |
| **Tab visibility** | Auto-pauses when you switch tabs, resumes on return |
| **Click to pause** | Click the widget to manually pause / resume |
| **Accepted detection** | Polls DOM every 1s; detects `Accepted` span with exact green color |
| **Already-solved guard** | Locks immediately if the problem was solved in a prior session |
| **Locked on success** | Turns blue 🎉 and freezes the final time |

---

## 🎨 Widget States

| State | Color | Emoji | Behavior |
|---|---|---|---|
| **Running** | `#2cbb5d` LeetCode Green | ⏱️ | Counting up |
| **Paused** | `#ffa116` LeetCode Orange | ⏸️ | Frozen, click to resume |
| **Finished** | `#0a84ff` Success Blue | 🎉 | Locked, no interaction |

---

## 🔑 Storage Keys

Each problem uses the URL slug as the key:

| Key | Value | Purpose |
|---|---|---|
| `two-sum` | `number` (seconds) | Elapsed time |
| `two-sum_finished` | `true` | Problem solved flag |
