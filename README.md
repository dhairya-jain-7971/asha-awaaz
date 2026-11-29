# Asha-Awaaz 🎙️

**Bolo, likh jayega.** A voice-first record-keeping assistant for ASHA (Accredited Social Health Activist) workers in rural India.

An ASHA didi speaks in everyday Hindi, Marathi or English (mixed freely, e.g. *"Sunita Devi, 7th month, BP 140/90, pair mein soojan hai"*). Asha-Awaaz pulls out the name, pregnancy month, BP and symptoms, reads them back in short simple words, and saves only after she says **"haan"**. It flags possible high-risk cases for the ANM, answers questions ("Aaj kiska teeka baaki hai?"), creates reminders with an SMS preview, and builds the monthly report for the ANM supervisor.

- No typing, no long reading: one huge mic button, a large live transcript, the reply in big text with a replay button.
- Works offline (PWA + IndexedDB) with a "sync pending" counter.
- No backend, no accounts, **no API keys**. Everything runs in the browser.
- Never diagnoses or prescribes. It only flags cases for the ANM.

---

## Run with Docker

```bash
docker compose up --build
```

Then open **http://localhost:3000**.

No `.env` file is needed. (`.env.example` exists only to say that nothing is required.)

## Local development

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest unit tests
npm run build      # production build in dist/
npm run preview    # serve the build (service worker active)
```

Voice input works best in **Chrome** (desktop or Android). In browsers without the Web Speech API (e.g. Firefox), the app says *"Voice not supported in this browser, use Demo Mode"* and switches to Demo Mode on its own.

---

## 2-minute demo script (no microphone needed)

Tap **Demo** in the top-right corner. Every chip goes through the **exact same** parsing and reply pipeline as real speech. Replies are spoken aloud if your device has a speaker.

| # | Tap chip | What you'll see/hear |
|---|----------|----------------------|
| 1 | **Sunita Devi, 7th month, BP 140/90, pair mein soojan hai** | Readback: *"Sunita Devi, saatwaan mahina, BP 140 by 90, pair mein soojan. Sahi hai?"* Nothing is saved yet. Big Haan/Nahi buttons appear. |
| 2 | **nahi, 130** | Only the BP changes: *"… BP 130 by 90 …. Sahi hai?"* |
| 3 | **haan** | Green **Save hua** tick, then *"BP zyada hai. Isko high-risk mein daalun?"* |
| 4 | **haan** | Red **HIGH-RISK** badge: *"High-risk mein daal diya. ANM ko batana zaroori hai."* The entry shows at the top of "Pichhli 5 entries" with a sync cloud that turns into a ✓. |
| 5 | **🔊 Noise test** | A garbled, low-confidence phrase. The app doesn't guess. It asks *"Naam Sunita Devi? Sahi hai?"*, then confirms the BP and month one field at a time. Tap **cancel** to finish. |
| 6 | **🔀 Mixed-language** | *"Rekha ka checkup kiya, BP one twenty by eighty, paanchwa mahina, sir dard hai"* is parsed correctly. Try **देवनागरी** too (Devanagari script plus Hindi number words). Tap **cancel**. |
| 7 | **Aaj kiska teeka baaki hai?** | Reads 5 children's names, then *"Aur sunoge?"*. Tap **haan** for the rest. A list card shows overdue items in red. |
| 8 | **Sunita Devi ki last visit kab thi?** | *"Sunita Devi ki last visit aaj hui thi."* |
| 9 | **Kal Rekha ko yaad dila dena, ANC checkup hai** → **haan** | Confirms name and date, then shows a simulated SMS preview card. |
| 10 | **🤫 Silence** twice | *"Sunai nahi diya, dobara bolo."* After two failures, big tap-buttons appear (Visit likho / Teeka baaki / Report). In the visit flow you get a **BP number pad**, **month buttons** or the **patient name list** instead. |
| 11 | **Is mahine ki report bana do** | Spoken summary plus a report table with **Download CSV**. (The ANM can also open it with the **ANM Report** button.) |
| 12 | Tick **Offline test**, log another visit, untick it | The sync badge counts pending entries offline and syncs them when you go back online. |

Switch language (हिंदी / मराठी / English) at the top. All replies are in `src/lib/i18n.js`. **Reset demo data** restores the seeded village.

---

## How it works

```
speech / demo chip / tap button
        │  (text + confidence)
        ▼
 normalize.js  Devanagari→Roman, Devanagari digits, number words ("ek sau chalis",
               "one forty"), "BP 140/90" kept as one unit, custom vocabulary
        ▼
 intents.js    log_visit · confirm_yes · confirm_no · correct_field · ask_due_vaccinations
               ask_last_visit · create_reminder · generate_report · cancel · repeat
        ▼
 parse.js      name (fuzzy.js: Levenshtein + phonetic map), month, BP, symptoms,
               corrections, reminder date/purpose
        ▼
 conversation.js  state machine: idle → awaiting_missing_field → awaiting_field_confirmation
                  → awaiting_confirmation → awaiting_risk_confirmation  (+ awaiting_more,
                  awaiting_reminder_field, awaiting_reminder_confirmation)
        ▼
 { reply, effects }  → UI speaks the reply and applies effects (save to IndexedDB, queue sync)
```

| Path | Purpose |
|------|---------|
| `src/lib/normalize.js` | Transliteration, number words, BP extraction, digit-by-digit speech |
| `src/lib/fuzzy.js` | Levenshtein + phonetic key name matching against the village list |
| `src/lib/intents.js` | Intent detection for code-mixed speech |
| `src/lib/parse.js` | Field extraction, correction handling, reminder dates |
| `src/lib/conversation.js` | Pure state machine `(state, input, ctx) → { state, reply, effects }` |
| `src/lib/risk.js` + `src/config/risk.json` | Risk thresholds (BP ≥ 140/90) and danger-symptom keywords |
| `src/config/vocabulary.json` | Local pronunciations ("debi"→"devi", "bipi"→"bp", "riport"→"report") and phonetic rules |
| `src/lib/i18n.js` | Every reply and label in Hindi, Marathi, English |
| `src/lib/records.js` | Vaccines due, last visit, monthly report, CSV |
| `src/lib/db.js` | IndexedDB storage plus offline sync queue (simulated sync) |
| `src/hooks/useSpeech.js` | Web Speech API recognition and speechSynthesis |
| `src/data/seed.js` | 1 village, 15 pregnant women, 10 children, past visits |
| `tests/` | Vitest unit tests |

### Handling noise, accents and mishearing

- The mic is requested with `noiseSuppression`, `echoCancellation` and `autoGainControl`. Listening stops after a **1.5 s pause**.
- If a name is a fuzzy match below 0.85 similarity, or recognition confidence is below 0.6, the app reads back **only that field** and asks to confirm. It never silently guesses a name or BP.
- Unknown names are confirmed as a new patient (*"Naya naam … Sahi hai?"*) before they are added.
- "nahi" / "dobara bolo" / "cancel" work at any point. After 2 failed attempts the app shows tap-buttons so she is never stuck.

## Tests

```bash
npm test
```

102 tests cover BP normalisation (digits, English and Hindi number words, Devanagari), name fuzzy matching, intent detection, risk thresholds, correction handling ("nahi, 130" changes only the BP), low-confidence confirmation, missing-field questions, fallbacks, vaccinations, reminders and reports.

---

## Assumptions

- The prototype covers one ASHA worker and one village (*Rampur Kalan*). Seed data is generated relative to today, so some vaccinations are always due this week.
- "kal" in a reminder means **tomorrow**. Weekday names mean the next occurrence. "5 tarikh" means the next 5th.
- A visit needs a **name** and **BP**. The pregnancy month is taken from the patient's record if she doesn't say it, and asked for only if it's unknown.
- "Vaccinations due" in voice answers means overdue plus the next 7 days. In the monthly report it means overdue plus the next 30 days.
- The report covers visits in the current calendar month and the patients currently marked high-risk.
- High-risk is a **flag for the ANM**, never a diagnosis. Headache, fever and vomiting are recorded but don't trigger the flag. Only BP ≥ 140/90, swelling, bleeding and reduced baby movement do (configurable in `risk.json`).
- Numbers are spoken digit by digit ("1 4 0 by 9 0") for clarity. On screen they show normally.
- Marathi replies address her as "tai" (the natural Marathi equivalent). Hindi and English use "didi".
- Sync is simulated: when the browser is online, queued records are marked synced after a short delay. The SMS is a preview only; nothing is sent.
- Phone numbers in seed data are masked placeholders. All names are fictional.

## Known limitations

- **The Web Speech API works best in Chrome and needs internet for recognition** (Chrome sends audio to Google's speech service). Offline, the app still loads, and Demo Mode and the tap-buttons still work, but live voice recognition doesn't.
- Accuracy varies with dialect, background noise and microphone quality. Chrome on Android often reports confidence 0 ("unknown"), which is treated as medium confidence.
- **Bhojpuri is recognised as Hindi** (`hi-IN`). Only a few Bhojpuri words ("hau", "naikhe") are handled.
- Marathi speech output uses a Hindi voice if the device has no Marathi voice.
- The browser's speech recogniser does its own audio capture, so the noise-suppression constraints mainly apply on browsers that share the mic stream. The stream is also used for the live mic level ring.
- Transliteration and keyword matching are rule-based and lossy. Unusual names may need the name-list fallback.
- There is no login and no encryption at rest. Real deployments need both.

## Next steps

- On-device speech recognition (e.g. a quantised Whisper / IndicConformer model) for fully offline voice.
- Proper Bhojpuri, Maithili and Awadhi support, plus training data from real ASHA conversations.
- Integration with government health portals (RCH portal, ANMOL, U-WIN for vaccinations, ABHA IDs).
- Real two-way sync with conflict handling, and real SMS/IVR reminders.
- An ANM dashboard across villages, plus field testing with ASHA workers.

## License

MIT
