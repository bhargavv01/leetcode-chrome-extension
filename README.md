# ⏱️ LeetCode Smart Timer — Chrome Extension

A polished, Manifest V3 floating timer that lives on every LeetCode problem page. It tracks your solving time, auto-pauses when you switch tabs, allows custom positioning via drag-and-drop, and celebrates your **Accepted** submissions!

---

## 📁 Project Structure

```
Leetcode-extension/
├── manifest.json   ← Extension configuration (Manifest V3)
├── content.js      ← Core extension logic (timer, storage, drag-and-drop, verification)
├── styles.css      ← Styling for floating widget states (running, paused, finished, dragging)
└── icons/          ← (Optional) Extension icons
```

---

## ✨ Features

- **Auto-Start & Save**: Starts tracking as soon as the problem description is loaded. Saves elapsed time per-problem using `chrome.storage.local`.
- **Tab Visibility Detection**: Automatically pauses the timer when you switch tabs or minimize the window, and resumes when you return.
- **Click to Play/Pause**: Click the timer widget at any time to manually pause or resume.
- **Interactive Drag-and-Drop**: 
  - Drag the timer anywhere on the screen if it blocks problem details or code.
  - Automatically clamps to viewport edges so it never goes off-screen.
  - Remembers its last position across all LeetCode problems and browser sessions.
  - Distinguishes between dragging and clicking (clicking toggles play/pause, dragging moves the widget).
- **Automated Verdict Detection**: Scans the page dynamically for the green (`rgb(44, 187, 93)`) `Accepted` submission status. Once solved, it freezes, saves the solved state, and changes styles.
- **Pre-Solved Check**: If you open a problem you already solved, the timer automatically locks into the finished state.

---

## 🎨 Widget States

| State | Color | Emoji | Description |
| :--- | :--- | :---: | :--- |
| **Running** | LeetCode Green (`#2cbb5d`) | ⏱️ | Actively counting up. Emoji pulses gently. |
| **Paused** | LeetCode Orange (`#ffa116`) | ⏸️ | Frozen. Slightly transparent. Click to resume. |
| **Finished** | Success Blue (`#0a84ff`) | 🎉 | Locked state. Click events disabled. |
| **Dragging** | LeetCode Green/Orange | ⏱️/⏸️ | Active drag state. Scale is increased slightly for feedback. |

---

## 🚀 Installation (Developer Mode)

1. Download or clone this repository to your local machine (e.g., to `C:\Dev\Projects\Leetcode-extension`).
2. Open Google Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** using the toggle switch in the top-right corner.
4. Click the **Load unpacked** button in the top-left corner.
5. Select the `Leetcode-extension` directory.
6. Open any problem on [LeetCode](https://leetcode.com/problems/) to start timing!

---

## 🔑 Local Storage Scheme

State is stored in `chrome.storage.local` with the following key-value pairs:

| Key | Type | Description |
| :--- | :--- | :--- |
| `[problem-slug]` | `number` | The elapsed time in seconds for the problem. |
| `[problem-slug]_finished` | `boolean` | Flag set to `true` if the problem has been solved. |
| `lc-timer-position` | `object` | `{ x, y }` coordinates of the widget's last dragged position. |
