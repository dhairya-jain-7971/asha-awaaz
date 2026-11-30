# Asha-Awaaz demo video

Scripts that record a narrated demo video of the **real running app**:
`out/asha-awaaz-demo.mp4` plus `out/captions.srt`.

This folder is separate from the app. It has its own `package.json`, is listed
in `.dockerignore` (so it never touches the Docker build), and `demo/out/` and
`demo/node_modules/` are git-ignored, so the video is not pushed.

## Regenerate the video

Requirements: Node 18+, Python 3 with `pip install edge-tts`, Docker (for the app).
ffmpeg is used from PATH if present, otherwise from the `ffmpeg-static` npm package.

```bash
pip install edge-tts
cd demo && npm install && npm run record
```

`npm run record` runs these steps in order (each can also be run alone):

| Step | Command | What it does |
|---|---|---|
| app | (automatic) | If http://localhost:3000 is not up, runs `docker compose up --build -d` in the repo root and leaves it running. |
| voice | `npm run tts` | One clip per line of `narration.json` with edge-tts (`en-IN-NeerjaNeural`), trims edge silence, measures each clip. Unchanged lines are cached. |
| cards | `npm run cards` | Renders `cards/title.html` and `cards/end.html` to PNG through Playwright. |
| screen | `npm run screen` | Drives the app in Playwright Chromium and records it (see below). |
| merge | `npm run merge` | Title card + app footage + end card, voice clips placed at the recorded times, H.264/AAC MP4, `captions.srt`. |
| check | `npm run check` | Duration < 2:50, size < 50 MB, audio level, and one frame per narration line in `out/frames/` to look at. |

Intermediate files are in `out/build/`.

## Change the script text

Edit `narration.json`. Each line has an `id` and `text`, and the text is used
both for the voiceover and for the on-screen caption. Then run `npm run record`
again. Only changed lines are re-synthesised.

- The `id`s are referenced in `scripts/record.mjs` (`say('hi4', …)`), where each
  line is paired with the on-screen actions that start with it. To add a line,
  add it to `narration.json` **and** add a `say('<id>', async () => { … })` call
  in `record.mjs` at the right point.
- `title` and `end` are spoken over the title and end cards.
- Voice and speed are set by `voice` and `rate` at the top of `narration.json`.
- The section labels on the right (e.g. "1 · Voice visit") are the `section(…)`
  calls in `record.mjs`. The cards' text is in `cards/*.html`.
- If the total goes over 2:50, `npm run check` fails. Shorten lines or the
  `hold` pauses in `record.mjs`.

## How sync works

Each narration line starts its on-screen actions at the same moment, and the
recorder waits for both the clip's measured length and the actions before
moving on. The start time of every line is written to
`out/build/timeline.json`, and `merge.mjs` places each audio clip at exactly
that time. A short (0.4 s) magenta flash at the start of the take is found in the
footage to line up the recorder clock with the video clock (then trimmed off).
The burned-in captions and `captions.srt` use the same timings.

## Assumptions

- **Window and layout.** On a 1280×800 window the app shows its desktop
  view-mode popup, so the script picks **"Continue with mobile frame"**,
  dismisses the sticky note, and keeps 1280×800 (device scale factor 2) for the
  whole take. The phone frame is moved to the left by CSS injected only in the
  recording, so the captions and section labels on the right never cover the app.
- **Resolution.** Playwright's built-in `recordVideo` captures at CSS-pixel size
  (1280×800) only. To get a sharp 1080p-class video, frames come from Chrome's
  screencast (CDP) at device resolution, scaled to **1728×1080** (16:10, same
  shape as the window).
- **Clean state.** localStorage and the app's IndexedDB are cleared before the
  take, so the seeded sample village data is used. The setup (popup, language
  reset) is trimmed out.
- **Honesty.** The voice flow is shown in **Demo Mode**, which feeds sample
  sentences through the same pipeline as live speech. The video says so in the
  voiceover and in the on-screen note. It also says that live recognition uses
  Chrome's speech engine and needs internet, calls the app a prototype, and says
  the app only flags risk and a human ANM decides.
- **Correction step.** In the app, "नहीं, 130" corrects a field only while a
  visit is being read back; after saving it is not understood. So the
  correction step speaks the sample visit again, corrects the BP during the
  read-back, and then cancels ("रद्द करो") so the visit is not saved twice. The
  voiceover says this.
- **"Large tap buttons" step.** These appear after two failed tries. The script
  uses the Demo panel's 🤫 silence chip twice to cause them.
- **Reminder.** The Marathi reminder is confirmed with "हो" so its SMS preview
  shows. This adds one reminder to the sample data.
- **CSV download.** The real download happens (Playwright accepts it), and a
  small injected note shows the file name, because a headless browser has no
  download bar.
- **Offline.** `context.setOffline(true)` and a page reload. The app shell comes
  from its service worker and the records from IndexedDB.
- **Voice.** edge-tts with `en-IN-NeerjaNeural` at rate −6%. If edge-tts cannot
  connect, the script falls back to Windows System.Speech (picking an en-IN
  voice if one is installed) and prints a warning.
- **No background music.** There was no royalty-free track in the repo, so none
  was added (the brief marked it optional).
- **Repo link.** The end card shows the placeholder
  `github.com/YOUR-USERNAME/asha-awaaz`. Edit `cards/end.html` to change it.
- The dates on screen are the machine's real date, because the app computes
  "due today / late" from it.
