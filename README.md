# Asha-Awaaz 🎙️

**Bolo, likh jayega.** A voice-first record-keeping assistant for ASHA (Accredited Social Health Activist) workers in rural India.

An ASHA worker speaks in Hindi, Marathi or English, including the usual mix of English words in Hindi or Marathi (e.g. *"सुनीता देवी, सातवां महीना, BP 140/90, पैर में सूजन है"*). Asha-Awaaz pulls out the name, pregnancy month, BP and symptoms, reads them back in short simple words in her language, and saves only after she says **"हाँ" / "हो" / "yes"**. It flags possible high-risk cases for the ANM, answers questions ("आज किसका टीका बाकी है?"), creates reminders with an SMS preview, and builds the monthly report for the ANM supervisor.

- No typing, no long reading: one huge mic button, a large live transcript, the reply in big text with a replay button.
- Works offline (PWA + IndexedDB) with a "sync pending" counter. Signing in with a phone number and PIN is compulsory; after the first sign-in it works offline.
- With an account (phone number + PIN), records sync to a Node + MongoDB server, a lost phone can be restored, and the ANM gets a web dashboard and can send notes back to the ASHA.
- No API keys needed.
- Never diagnoses or prescribes. It only flags cases for the ANM.

---

## Run with Docker

First create a file named `.env` in the project folder (it is git-ignored, so your secrets stay private) with one line, a long random string of your own:

```
SESSION_SECRET=paste-a-long-random-string-here
```

You can make one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Optional lines in the same file: `GNANI_API_KEY` (Gnani speech-to-text; without it the app uses the browser's own recogniser) and `SHOW_DEMO_LOGIN=0` (hide the demo logins). Then:

```bash
docker compose up --build
docker compose exec api node server/seedUsers.js   # demo accounts (first run only)
```

Then open **http://localhost:3000** (ASHA app) and **http://localhost:3000/anm/** (ANM dashboard). Compose starts three containers: the web app (nginx), the API (Node) and MongoDB.

## Accounts and PINs

`npm run server:seed` (or the Docker command above) creates two demo accounts. Change the PINs with `DEMO_ASHA_PIN` and `DEMO_ANM_PIN` before seeding anything other than a demo.

| Role | Phone | PIN |
| --- | --- | --- |
| ASHA (Kamla, Rampur) | +910000000101 | 1234 |
| ANM (Sangeeta Mishra) | +910000000108 | 4321 |

Both login pages list these demo accounts, with a button to fill them in. The server supplies the list, so the PINs are not in the app bundle. **Set `SHOW_DEMO_LOGIN=0` (in `.env` for Docker) for any real deployment**, and change or remove the demo accounts.

PINs are hashed (scrypt) and never stored in plain text. Five wrong PINs lock a phone number for 15 minutes. Sessions are signed tokens that last 30 days. Signing in is compulsory: the app shows a PIN screen first and no patient data until someone is signed in. The first sign-in needs internet; the session then lasts 30 days, so the app keeps working offline. Signing in as a different person on a phone that still has unsynced records is refused until the first person has synced. The ANM signs in at `/anm/`. An ANM sees only the ASHAs assigned to them (`anmId` on the ASHA's user record).

## Local development

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest unit tests
npm run build      # production build in dist/
npm run preview    # serve the build (service worker active)
```

### With the server (sync, ANM dashboard)

No MongoDB install needed for development. This downloads a local MongoDB once, keeps its data in `.data/mongo`, creates the demo accounts and starts the API on port 4000:

```bash
npm run dev:server   # terminal 1: API + MongoDB + demo accounts
npm run dev          # terminal 2: the app on :3000 (it proxies /api and /anm to :4000)
```

ANM dashboard: http://localhost:4000/anm/. To run against your own MongoDB instead: set `SESSION_SECRET` and `MONGODB_URI` (and optionally `MONGODB_DB`, `PORT`, `GNANI_API_KEY`, `SHOW_DEMO_LOGIN`) in `.env`, then `npm run server:seed` and `npm run server`.

### How sync works

- Every save goes to the phone first and into a queue, stamped with `updatedAt`. Nothing is removed from the queue until the server confirms it, so a dropped connection loses nothing.
- On first sign-in the whole village is uploaded once. After that only changes go up, and changes from the server (for example after restoring onto a new phone) come down.
- If the same record changed in two places, the newer `updatedAt` wins; a tie keeps the existing copy.
- Records are stored per ASHA, taken from the login token and never from the request, so two ASHAs can both have a patient "p01".
- The app syncs when it comes online, when a record changes, and every 90 seconds. That is also how ANM notes arrive. They show at the top of the app until the ASHA taps **ठीक है / Got it**, and the ANM sees *Seen*.

Voice input works best in **Chrome** (desktop or Android). In browsers without the Web Speech API (e.g. Firefox), the app says *"Voice not supported in this browser, use Demo Mode"* and switches to Demo Mode on its own.

---

## Screens

| Awaaz (home) | Voice Session | Mareez (roster) | Teeka | ANM Report |
|---|---|---|---|---|
| ![Awaaz](docs/screenshots/1-awaaz.png) | ![Voice session](docs/screenshots/2-session-risk.png) | ![Mareez](docs/screenshots/3-mareez.png) | ![Teeka](docs/screenshots/4-teeka.png) | ![Report](docs/screenshots/5-report.png) |

- **Awaaz:** greeting, high-risk alert strip ("देखो" / "पहा" / "View" opens the roster filtered to high-risk), big green mic with waveform rings, the "आपकी आवाज़ (Live Audio)" card with extracted chips, the **सही है ✓ / ठीक करें** buttons (same as saying "haan"/"nahi"), **today's plan** (see below), and the 4 most recent records.
- **Voice Session:** opens on its own while a visit is being logged. Shows the heard sentence, "Extracted from your voice" with a match %, patient, gestation, BP (HIGH badge at 140/90 or above), observed signs with "Red Flag", **the previous BP ("पिछली बार: 118/76") with a "BP बढ़ रहा है" badge when it has gone up**, the high-risk question with two big buttons, the PHC/ANM link card, and **quick BP presets** for when noise stops voice from working.
- **Mareez:** stat tiles from real data, voice search (fuzzy name matching), filters (all / high-risk / 3rd trimester), patient cards with pregnancy progress, last visit (with a **BP rising** badge), next ANC, a status badge (including **delivered**), and "Boliye Visit" / "Profile Dekho". The profile shows **Ambulance 108** (tel: link) and a **Birth Kit Check** for 9th-month patients, and a simulated **Referral Form** for high-risk patients. Every profile with two or more visits has a **BP trend chart** (systolic and diastolic lines, the 140/90 limits dashed, tap a visit to read it).
- **Teeka / Report:** a voice query card, urgent due children (DUE TODAY / N DAYS LATE / IN N DAYS), Call mother, two-tap **Mark given ✓**, SMS reminder, village coverage %. The Monthly ANM Report has 4 tiles, the visit table, **Download CSV** and **Send on WhatsApp** (opens a `wa.me` link; nothing is sent by the app).

### Today's plan, births and BP trends

- **Today's plan ("आज किसके घर जाना है?" / "आज कोणाच्या घरी जायचे आहे?" / "Whom should I visit today?").** One entry per person, most urgent first: high-risk women and low-birth-weight babies, then 9th-month women and newborn home visits, then overdue ANC, overdue vaccines, ANC due today, vaccines due today, and reminders set for today. Asked by voice (or with the card's **सुनाओ** button), it reads 5 names with the total and offers the rest. The card on the home screen shows why each person is on it, a mic button to log her visit, and a vaccine button for children. Logic: `src/lib/plan.js`.
- **Births ("सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो").** The app finds the mother, boy or girl and the birth weight (2.3 किलो, ढाई / अडीच किलो, दो किलो तीन सौ ग्राम, 2300 ग्राम, सवा दो…), asks for anything missing (with tap-buttons after two misses), reads it back and saves only after "हाँ". Saving adds the baby ("सावित्री बाई का बच्चा") with the vaccine schedule from today and the 7 **HBNC newborn home visits** (days 1, 3, 7, 14, 21, 28, 42), and marks the mother delivered. **A birth weight under 2.5 kg is flagged for the ANM.** Due newborn visits appear in today's plan with a two-tap **विज़िट हो गई ✓**. The monthly report and CSV count births and low birth weight. Logic: `src/lib/newborn.js`.
- **BP rising.** When a BP is still under 140/90 but is up by at least 15 systolic or 10 diastolic since her previous visit (`bpRise` in `risk.json`), the visit is saved and she hears *"पिछली बार BP 118 बटा 76 था, अब BP 134 बटा 86। BP बढ़ रहा है, ANM को बताइए।"*. She is not asked to mark high-risk for a rise alone. Decimal numbers are spoken with दशमलव / दशांश / point.

Colours stay calm (white cards on mint/cyan, emerald and teal for actions and normal status, sky for information). **Red is used only for high-risk and overdue items, and amber only for time-critical ones** (due today, delivery near, offline).

### Languages

Hindi (हिं), Marathi (MR) and English (EN) are three separate languages, end to end:

| | Screen text and spoken replies | Speech recognition / voice | Example reply |
|---|---|---|---|
| **हिं** | Devanagari Hindi | `hi-IN` | सुनीता देवी, सातवां महीना, BP 140 बटा 90, पैर में सूजन। सही है? |
| **MR** | Devanagari Marathi (its own wording, not Hindi copied over) | `mr-IN` | सुनीता देवी, सातवा महिना, BP 140 बाय 90, पायाला सूज. बरोबर आहे का? |
| **EN** | Plain English with no Hindi words (nav: Voice, Patients, Vaccines, Report) | `en-IN` | Sunita Devi, seventh month, BP 140 over 90, swelling in feet. Is that correct? |

- No Roman-script Hindi or Marathi ("Hinglish") appears anywhere on screen or in speech. Only technical terms stay in Latin script inside Hindi and Marathi: BP, ANC, ANM, PHC, SMS, WhatsApp, CSV, Hb, MCP, and vaccine names. The product name **Asha-Awaaz** and the language switcher labels (हिं / MR / EN) stay the same in every language.
- In Hindi and Marathi, names, months and dates are shown in Devanagari (सुनीता देवी, 17 नवंबर / 17 नोव्हेंबर). Spellings live in `src/config/names.json`. In English, personal names stay as they are.
- Numbers are **spoken digit by digit in the reply's language**: "एक चार शून्य बटा नौ शून्य", "एक चार शून्य बाय नऊ शून्य", "one four zero over nine zero".
- Switching language re-renders the current reply (and the one "say again" repeats) in the new language.
- **The parser understands all three.** It reads Devanagari script and digits (१४०), Hindi/Marathi/English number words (एक सौ चालीस, एकशे चाळीस, one forty), बटा / बाय / by / over / "/" as BP separators, and month words (सातवां, सातवा, seventh, 7th). It handles symptoms (सूजन / सूज / swelling / edema, खून / रक्तस्राव / bleeding, बच्चा कम हिल रहा / बाळाची हालचाल कमी), yes/no/cancel/repeat in each language, Marathi case endings on names (रेखाला, देवींचा), and relative dates (कल, उद्या, tomorrow, परसों, परवा). It **still accepts Roman-script Hindi**, because real speech recognition and typing can produce it, but the app never shows it.

#### Adding a demo phrase

1. Add an entry to `DEMO` in `src/lib/i18n.js` for **each** of `hi`, `mr` and `en`, with the same `id`: `{ id, text, confidence, tone?, label? }`. `text` is what goes through the pipeline (exactly like speech). `label` is optional (use it when the chip should show a short name instead of the text, like the noise test). `confidence` below 0.6 simulates noisy audio.
2. If the phrase uses a new word, teach the parser: keywords live in `src/lib/intents.js` (`WORDS`), symptoms in `src/config/risk.json`, local spellings in `src/config/vocabulary.json`, and people's names in `src/config/names.json`. Keywords are written in Roman form; Devanagari input is transliterated before matching.
3. Run `npm test`. `tests/languages.test.js` checks that every chip has all three languages and that no language leaks into another. Add an `it(...)` there for the new chip's expected intent and fields.

### Typography

- **DM Sans** for English and Latin text, **Noto Sans Devanagari** for Hindi and Marathi. Both are bundled from npm (`@fontsource/dm-sans` latin subset and `@fontsource/noto-sans-devanagari` devanagari subset, imported in `src/main.jsx`). There are **no Google Fonts or CDN requests**, so fonts work offline and inside Docker.
- Only three weights: **700** for headings, names and key figures; **500** for buttons, bottom nav, tabs, chips, badges, the language switcher, and small uppercase labels; **400** for body text. `tailwind.config.js` defines only these three weights, so no other weight class can be used, and a test fails if one appears.
- Font stack: `"DM Sans", "Noto Sans Devanagari", system-ui, sans-serif`. Switching language sets `<html lang>`. For `hi` and `mr`, Noto Sans Devanagari comes first and line-height is 1.6 so matras aren't clipped, while Latin words such as names still render in DM Sans (Noto's devanagari subset has no Latin glyphs).
- `font-display: swap`. The build writes `precache-manifest.json`, so the service worker precaches all six `.woff2` files and the app looks the same offline.

### View modes (desktop)

The app is built for phones. On a **phone or any screen under 768px** it always uses the mobile layout full-screen, with no popup and no frame. On a **desktop (768px or wider)**:

- **First visit:** a dialog says *"This prototype was built for mobile web"* and offers **Continue with mobile frame** (primary; also the X and Esc) or **Click here for web layout**. Focus is moved into the dialog and trapped there, and the choice is remembered.
- **Mobile frame:** the normal mobile app inside a centred phone frame (about 390px wide, scrolls inside the frame). The bottom nav, floating mic and sheets stay inside the frame.
- **Web layout:** a left sidebar (app name, ASHA FIELD UNIT / Rampur Sector 4, nav, a mic button, language switcher, sync status, Demo toggle) and a slim top bar. **Awaaz** has two columns (mic, live audio and confirm buttons on the left; the Voice Session panel and Recent 4 on the right). **Mareez** shows a 1-3 column card grid. **Teeka** shows a card grid with the voice query and coverage card beside it. **Report** shows 4 tiles in a row, a wider table, and CSV/WhatsApp buttons side by side.
- **Sticky note:** after the choice, a small note (bottom-right in the gutter beside the frame, or at the foot of the sidebar in web mode) says which view you're in, with a one-click switch. Dismiss it with X. A tiny **View** control then appears in the top bar to switch modes or bring the note back.
- **Keyboard:** **M** (or **Space** when no button or field is focused) starts and stops the mic in both desktop views.
- Switching modes never reloads the page. The current tab, an in-progress conversation and all data are kept.
- **Reset the view choice:** clear the site data for `localhost:3000` (DevTools → Application → Storage → *Clear site data*), or delete the `aa.view.mode` and `aa.view.noteDismissed` keys in localStorage. This also resets the demo data.

## 2-minute demo script (no microphone needed)

Tap **Demo** in the top bar. Every chip goes through the **exact same** parsing and reply pipeline as real speech, and replies are spoken aloud. The chips also appear inside the Voice Session screen.

| # | Do this | What you'll see/hear (Hindi; the other languages behave the same) |
|---|---------|----------------------|
| 1 | Chip **सुनीता देवी, सातवां महीना, BP 140/90, पैर में सूजन है** | The **Voice Session** opens: heard sentence, extracted fields (97% match), BP **140/90 ज़्यादा**, "पैर में सूजन · ख़तरे का संकेत". Spoken: *"सुनीता देवी, सातवां महीना, BP 140 बटा 90, पैर में सूजन। सही है?"* Nothing is saved yet. |
| 2 | Chip **नहीं, 130** (or tap the **130/85** preset) | Only the BP changes. Everything else stays. |
| 3 | **सही है ✓** (or chip **हाँ**) | "सेव हुआ" tick, then the red **हाई-रिस्क चेतावनी** card: *"BP 130/90 और सूजन, तीसरी तिमाही में"* and *"BP ज़्यादा है। इसे हाई-रिस्क में डालूँ?"* |
| 4 | **हाँ, हाई-रिस्क मार्क करो** | *"हाई-रिस्क में डाल दिया। ANM को बताना ज़रूरी है।"* Back on home, the record has a red left border, and the sync pill counts pending entries until they sync. |
| 5 | Chip **🔊 शोर टेस्ट** | A garbled, low-confidence phrase gets a low **% मेल** in amber. The app asks *"नाम सुनीता देवी? सही है?"* and confirms BP and month one field at a time. Tap **रद्द करो**. |
| 6 | Chip **🔀 मिली-जुली भाषा** | *"सुनीता देवी का BP 140/90 है और पैर में swelling है"* is parsed (English word inside Hindi). Tap **रद्द करो**. |
| 7 | Chip **🤫 चुप्पी** twice | *"सुनाई नहीं दिया, दोबारा बोलिए।"* Then big tap-buttons appear (विज़िट लिखो / टीका बाकी / रिपोर्ट). |
| 8 | Bottom nav **मरीज़** | Roster: 15 / 3 high-risk / 7 ANC this week. Try the search chips (e.g. "सुनीता की जानकारी"), the filters, and **प्रोफ़ाइल देखो** on निर्मला जाधव (एम्बुलेंस 108, बर्थ किट जाँच, रेफ़रल फ़ॉर्म). |
| 9 | Bottom nav **टीका**, then tap the voice query card | Reads 5 names, then *"और सुनेंगी?"* Use the **सही है ✓** button. On a child card: **लग गया ✓** → **पक्का? हाँ ✓** updates the data and the coverage %. |
| 10 | **मासिक ANM रिपोर्ट** tab | Tiles, table, **CSV डाउनलोड करें**, **WhatsApp पर भेजो**. The dark voice bar ("रिपोर्ट WhatsApp पर भेजो") does the same by voice. |
| 11 | Chip **कल रेखा को याद दिला देना, ANC चेकअप है**, then **हाँ** | *"रेखा कुमारी, कल, ANC चेकअप। सही है?"* then an SMS preview card. |
| 12 | Tick **ऑफ़लाइन टेस्ट**, log a visit, untick it | The pill turns amber ("ऑफ़लाइन · N बाकी"), then syncs when you go back online. |
| 13 | Chip **आज किसके घर जाना है?** | *"आज 6 घर जाना है। मीना कुमारी, …, आरव। और सुनेंगी?"* The **आज का प्लान** card lists all six with reasons. |
| 14 | Chip **सावित्री बाई को बेटा हुआ, वज़न 2.3 किलो**, then **सही है ✓** | Readback *"सावित्री बाई, बेटा, वज़न 2.3 किलो। सही है?"*, then the red low-birth-weight message and the **जन्म दर्ज हुआ** card with the newborn visit dates. The baby moves to the top of today's plan. |
| 15 | Chip **रेखा कुमारी, पाँचवां महीना, BP 134/86**, then **सही है ✓** | Amber *"BP बढ़ रहा है"* reply. On **मरीज़**, Rekha's card shows the badge, and her profile shows the BP trend chart. |
| 16 | Switch to **MR**, then **EN** | The chips, screens and voice switch to real Marathi, then plain English (e.g. *"हो"*, *"नाही, 130"*, *"Yes"*, *"No, 130"*). |

On a desktop, pick **Continue with mobile frame** in the first-visit dialog to follow the steps exactly as written. The same Demo chips also work in the web layout, where the Voice Session appears in the right-hand column. Switch language (हिं / MR / EN) in the top bar. Every label and reply is in `src/lib/i18n.js`. **Reset demo data** restores the seeded village.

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
                  awaiting_reminder_field, awaiting_reminder_confirmation,
                  awaiting_birth_field, awaiting_birth_confirmation)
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
| `src/lib/plan.js` | Today's plan: who to visit, most urgent first |
| `src/lib/newborn.js` | Birth parsing (mother, boy/girl, weight), newborn record, vaccine + HBNC schedule, low birth weight |
| `src/components/BPTrendChart.jsx` | BP trend chart in the patient profile |
| `src/lib/session.js` | Voice Session helpers: BP quick presets turned into correction text, extraction match %, risk summary |
| `src/screens/` | Awaaz, Voice Session, Mareez (+ patient profile), Teeka & Report screens |
| `src/lib/db.js` | IndexedDB storage plus offline sync queue (simulated sync) |
| `src/hooks/useSpeech.js` | Web Speech API recognition and speechSynthesis |
| `src/data/seed.js` | 1 village, 15 pregnant women, 10 children, past visits (older ones for Sunita, Rekha and Meena, so their BP trend shows) |
| `tests/` | Vitest unit tests |

### Handling noise, accents and mishearing

- The mic is requested with `noiseSuppression`, `echoCancellation` and `autoGainControl`. Listening stops after a **1.5 s pause**.
- If a name is a fuzzy match below 0.85 similarity, or recognition confidence is below 0.6, the app reads back **only that field** and asks to confirm. It never silently guesses a name or BP.
- Unknown names are confirmed as a new patient (*"नया नाम … सही है?"* / *"New name: …. Is that correct?"*) before they are added.
- "नहीं / नाही / no", "दोबारा बोलिए / पुन्हा सांगा / say that again" and "रद्द करो / रद्द करा / cancel" work at any point. After 2 failed attempts the app shows tap-buttons so she is never stuck.

## Tests

```bash
npm test
```

319 tests cover BP normalisation (digits, English and Hindi number words, Devanagari), name fuzzy matching, intent detection, risk thresholds, correction handling ("nahi, 130" changes only the BP), low-confidence confirmation, missing-field questions, fallbacks, vaccinations, reminders and reports. The redesign added tests for roster filters and voice search, mark-as-given, coverage %, due badges, BP preset chips (which go through the correction path), the extraction match score, the WhatsApp intent, i18n completeness, and a check that labels contain no diagnostic wording. Later tests cover today's plan (order, one entry per person, ANC/vaccine/reminder/newborn reasons), births (weights in all three languages, boy/girl, missing-field questions, corrections, low birth weight, HBNC schedule, delivered mothers), BP rising (thresholds, reply, roster badge), the typography rules and the view-mode logic (default by viewport width, remembered choice, dismissed note, storage unavailable, M/Space shortcut).

---

## Assumptions

- The prototype covers one ASHA worker and one village (*Rampur Kalan*). Seed data is generated relative to today, so some vaccinations are always due this week.
- "kal" in a reminder means **tomorrow**. Weekday names mean the next occurrence. "5 tarikh" means the next 5th.
- A visit needs a **name** and **BP**. The pregnancy month is taken from the patient's record if she doesn't say it, and asked for only if it's unknown.
- "Vaccinations due" in voice answers means overdue plus the next 7 days. In the monthly report it means overdue plus the next 30 days.
- The report covers visits in the current calendar month and the patients currently marked high-risk.
- High-risk is a **flag for the ANM**, never a diagnosis. Headache, fever and vomiting are recorded but don't trigger the flag. Only BP ≥ 140/90, swelling, bleeding and reduced baby movement do (configurable in `risk.json`).
- A birth is recorded as **today**. The newborn is named "<mother>'s baby" (सावित्री बाई का बच्चा / सावित्री बाई यांचे बाळ) until a name is added. HBNC day 1 is the day of birth. If a newborn visit is missed, the next scheduled one replaces it on the plan.
- "BP rising" compares with her **previous visit only**, not an average.
- Numbers are spoken digit by digit ("1 4 0 by 9 0") for clarity. On screen they show normally.
- Hindi replies address her as "दीदी" and Marathi replies as "ताई" (the natural Marathi equivalent). English replies use no form of address, because "didi" would be a Hindi word in English mode. The greeting uses her name: "Hello, Kamla!".
- **Headings no longer have English subtitles** in Hindi and Marathi (an earlier version did). Each language now stands alone, as this round of requirements asks.
- Loanwords that Hindi and Marathi speakers use every day are written in Devanagari (विज़िट, हाई-रिस्क, सिंक, डेमो, रिपोर्ट, प्रोफ़ाइल). Technical abbreviations stay in Latin (BP, ANC, ANM, SMS, WhatsApp). Vaccine names (Pentavalent-3, OPV-1, IPV-2) stay in Latin, as on government cards.
- Names that are not in `names.json` (e.g. a new patient spoken in English) are shown as spoken.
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

- **View-mode breakpoint is 768px** (iPad portrait and up count as desktop). Below that there's no popup, frame or note, so phones see exactly the mobile app. Prefs are stored in localStorage under `aa.view.mode` and `aa.view.noteDismissed`. If storage is blocked, the app still works, but the choice only lasts for the current page load.
- The first-visit dialog is modal by design, so it waits for one click or Esc. The app (data seeding, Demo Mode, the speech engine) loads and runs behind it, and its default (mobile frame) is one keypress away. The mic shortcut is disabled while a dialog or sheet is open.
- The phone frame is 410px wide (390px of content plus a 10px white bezel) and up to 860px tall. The sticky note sizes itself to the gutter beside the frame (about 160px wide at 768px), so it never covers the frame, mic or nav.
- In web mode the Voice Session is always shown in the right column while a visit is in progress, so there is no separate full-screen session and no back arrow.
- Web layout text sizes match the mobile ones, so touch targets stay at least 48px for touch laptops.

## Known limitations

- **The Web Speech API works best in Chrome and needs internet for recognition** (Chrome sends audio to Google's speech service). Offline, the app still loads, and Demo Mode and the tap-buttons still work, but live voice recognition doesn't.
- Accuracy varies with dialect, background noise and microphone quality. Chrome on Android often reports confidence 0 ("unknown"), which is treated as medium confidence.
- **Bhojpuri is recognised as Hindi** (`hi-IN`). Only a few Bhojpuri words ("hau", "naikhe") are handled.
- Marathi speech output uses a Hindi voice if the device has no Marathi voice.
- The browser's speech recogniser does its own audio capture. The app requests the mic with noise suppression, echo cancellation and auto gain control only to get permission and check that a mic exists, then **releases it before recognition starts**. Holding a second capture open made Chrome's recogniser hear silence on some Windows audio drivers. The mic ring is driven by the recogniser's own sound and speech events.
- When the mic doesn't work, the app says why instead of "I didn't hear you": permission blocked, recognition service unreachable (Chrome sends audio to Google; Brave and some networks block this), no mic or mic busy, no sound at all (muted or wrong mic), or language not supported. "I didn't hear you" now means only that sound arrived but no words were recognised. Open DevTools → Console and look for `[speech]` lines to see each recognition event.
- Transliteration and keyword matching are rule-based and lossy. Unusual names may need the name-list fallback.
- Login is a 4–6 digit PIN, which suits a prototype but is weak. A real deployment needs OTP or a stronger second factor, HTTPS in front of the server, encryption at rest for MongoDB, an audit log and consent text.
- The ANM dashboard is read-only apart from notes, and it needs internet. Deleting a record on a phone is not synced (the app has no delete).

## Next steps

- On-device speech recognition (e.g. a quantised Whisper / IndicConformer model) for fully offline voice.
- Proper Bhojpuri, Maithili and Awadhi support, plus training data from real ASHA conversations.
- Integration with government health portals (RCH portal, ANMOL, U-WIN for vaccinations, ABHA IDs).
- Real SMS/IVR reminders, and OTP login.
- A district-level view across ANMs, plus field testing with ASHA workers.

## License

MIT
