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

## Screens

| Awaaz (home) | Voice Session | Mareez (roster) | Teeka | ANM Report |
|---|---|---|---|---|
| ![Awaaz](docs/screenshots/1-awaaz.png) | ![Voice session](docs/screenshots/2-session-risk.png) | ![Mareez](docs/screenshots/3-mareez.png) | ![Teeka](docs/screenshots/4-teeka.png) | ![Report](docs/screenshots/5-report.png) |

- **Awaaz:** greeting, high-risk alert strip ("Dekho" opens the roster filtered to High Risk), big green mic with waveform rings, the "आपकी आवाज़ (Live Audio)" card with extracted chips, the **सही है ✓ / ठीक करें** buttons (same as saying "haan"/"nahi"), and the 4 most recent records.
- **Voice Session:** opens on its own while a visit is being logged. Shows the heard sentence, "Extracted from your voice" with a match %, patient, gestation, BP (HIGH badge at 140/90 or above), observed signs with "Red Flag", the high-risk question with two big buttons, the PHC/ANM link card, and **quick BP presets** for when noise stops voice from working.
- **Mareez:** stat tiles from real data, voice search (fuzzy name matching), filters (Sabhi / High Risk / 3rd trimester), patient cards with pregnancy progress, last visit, next ANC, a status badge, and "Boliye Visit" / "Profile Dekho". The profile shows **Ambulance 108** (tel: link) and a **Birth Kit Check** for 9th-month patients, and a simulated **Referral Form** for high-risk patients.
- **Teeka / Report:** a voice query card, urgent due children (DUE TODAY / N DAYS LATE / IN N DAYS), Call mother, two-tap **Mark given ✓**, SMS reminder, village coverage %. The Monthly ANM Report has 4 tiles, the visit table, **Download CSV** and **Send on WhatsApp** (opens a `wa.me` link; nothing is sent by the app).

Colours stay calm (white cards on mint/cyan, emerald and teal for actions and normal status, sky for information). **Red is used only for high-risk and overdue items, and amber only for time-critical ones** (due today, delivery near, offline).

### Typography

- **DM Sans** for English and Latin text, **Noto Sans Devanagari** for Hindi and Marathi. Both are bundled from npm (`@fontsource/dm-sans` latin subset and `@fontsource/noto-sans-devanagari` devanagari subset, imported in `src/main.jsx`). There are **no Google Fonts or CDN requests**, so fonts work offline and inside Docker.
- Only three weights: **700** for headings, names and key figures; **500** for buttons, bottom nav, tabs, chips, badges, the language switcher, and small uppercase labels; **400** for body text. `tailwind.config.js` defines only these three weights, so no other weight class can be used, and a test fails if one appears.
- Font stack: `"DM Sans", "Noto Sans Devanagari", system-ui, sans-serif`. Switching language sets `<html lang>`. For `hi` and `mr`, Noto Sans Devanagari comes first and line-height is 1.6 so matras aren't clipped, while Latin words such as names still render in DM Sans (Noto's devanagari subset has no Latin glyphs).
- `font-display: swap`. The build writes `precache-manifest.json`, so the service worker precaches all six `.woff2` files and the app looks the same offline.

## 2-minute demo script (no microphone needed)

Tap **Demo** in the top bar. Every chip goes through the **exact same** parsing and reply pipeline as real speech, and replies are spoken aloud. The chips also appear inside the Voice Session screen.

| # | Do this | What you'll see/hear |
|---|---------|----------------------|
| 1 | Chip **Sunita Devi, 7th month, BP 140/90, pair mein soojan hai** | The **Voice Session** opens: heard sentence, extracted fields (97% match), BP **140/90 HIGH**, "pair mein soojan · Red Flag". Spoken readback: *"…Sahi hai?"* Nothing is saved yet. |
| 2 | Chip **nahi, 130** (or tap the **130/85** preset) | Only the BP changes. Everything else stays. |
| 3 | **सही है ✓** (or chip **haan**) | "Save हुआ" tick, then the red **HIGH-RISK ALERT** card: *"BP 130/90 और soojan, तीसरी तिमाही में"* and *"BP zyada hai. Isko high-risk mein daalun?"* |
| 4 | **हाँ, High-Risk मार्क करो** | *"High-risk mein daal diya. ANM ko batana zaroori hai."* Back on home, the record has a red left border and a HIGH-RISK chip, and the sync pill counts pending entries until they sync. |
| 5 | Chip **🔊 Noise test** | A garbled, low-confidence phrase gets a **41% match** in amber. The app asks *"Naam Sunita Devi? Sahi hai?"* and confirms BP and month one field at a time. Tap **cancel**. |
| 6 | Chips **🔀 Mixed-language** and **देवनागरी** | Code-mixed English/Hindi numbers and Devanagari script are parsed. Tap **cancel**. |
| 7 | Chip **🤫 Silence** twice | *"Sunai nahi diya, dobara bolo."* Then big tap-buttons appear (Visit लिखो / टीका बाकी / रिपोर्ट). |
| 8 | Bottom nav **मरीज़** | Roster: 15 / 3 High Risk / 7 ANC this week. Try the demo search chips (e.g. "Suneeta ki jankari"), the filters, and **Profile देखो** on Nirmala Jadhav (Ambulance 108, Birth Kit Check, Referral Form). |
| 9 | Bottom nav **टीका**, then tap the voice query card | Reads 5 names, then *"Aur sunoge?"* Use the **सही है ✓** button. On a child card: **दे दिया ✓** → **पक्का? हाँ ✓** updates the data and the coverage %. |
| 10 | **मासिक रिपोर्ट** tab | Tiles, table, **Download CSV**, **WhatsApp पर भेजो**. The dark voice bar ("Report WhatsApp par bhejo") does the same by voice. |
| 11 | Chip **Kal Rekha ko yaad dila dena…**, then **haan** | Reminder confirmed, with an SMS preview card. |
| 12 | Tick **Offline test**, log a visit, untick it | The pill turns amber ("Offline · N बाकी"), then syncs when you go back online. |

Switch language (हिं / MR / EN) in the top bar. Every label and reply is in `src/lib/i18n.js`. **Reset demo data** restores the seeded village.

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
| `src/lib/records.js` | Vaccines due, last visit, monthly report, CSV, WhatsApp link |
| `src/lib/roster.js` | Roster stats, filters, fuzzy voice search, pregnancy progress / weeks / trimester |
| `src/lib/immunization.js` | Due badges, mark-as-given, SMS-sent flag, village coverage % |
| `src/lib/session.js` | Voice Session helpers: BP quick presets turned into correction text, extraction match %, risk summary |
| `src/screens/` | Awaaz, Voice Session, Mareez (+ patient profile), Teeka & Report screens |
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

130 tests cover BP normalisation (digits, English and Hindi number words, Devanagari), name fuzzy matching, intent detection, risk thresholds, correction handling ("nahi, 130" changes only the BP), low-confidence confirmation, missing-field questions, fallbacks, vaccinations, reminders and reports. The redesign added tests for roster filters and voice search, mark-as-given, coverage %, due badges, BP preset chips (which go through the correction path), the extraction match score, the WhatsApp intent, i18n completeness, and a check that labels contain no diagnostic wording.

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

- The ASHA worker is called **Kamla** (greeting "नमस्ते, कमला दीदी!"). The example "सुनीता दीदी" from the brief would clash with the patient Sunita Devi. The ANM is **Sangeeta Mishra** at PHC Rampur, used for both the PHC link card and roster notes.
- Village header: **Rampur Sector 4**. Phone numbers are `+91000000xxxx` placeholders, so tel: links open the dialler but call no one. **Dial 108** uses the real national ambulance number.
- The "130/85" preset is labelled **"थोड़ा ज़्यादा / Borderline"**, not "Pre-HTN", because the app flags and never names a condition. "Stage ..." labels and "AI analysis" wording are deliberately not used. The extraction card is called "Extracted from your voice".
- **Match %** on the extraction card = 40% recognition confidence + 40% fuzzy name score + 20% fields filled, minus 10 per field still awaiting confirmation. It indicates how sure the parser is, not a clinical score.
- Gestational weeks are approximately month x 4.33, and pregnancy progress = weeks / 40. "Near delivery" = 9th month. "3rd trimester" = month 7-9. "ANC this week" = next ANC within 7 days.
- A child is **up to date** if no vaccine due today or earlier is pending. Coverage % = up-to-date children / all children.
- **Mark given** needs two taps (**दे दिया ✓**, then **पक्का? हाँ ✓**), so nothing is saved without confirmation. **SMS Reminder** and **Referral Form** are simulated, and **Send on WhatsApp** only opens a `wa.me` share link.
- No mockup image was attached to the first redesign request, so the layout followed the written spec, then a reference image (`image.png`, not committed). The mockup's defects were fixed: clipped and truncated text, the floating mic covering buttons (the page now has extra bottom padding), photo avatars (replaced by initials), and saturated red/orange everywhere.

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
