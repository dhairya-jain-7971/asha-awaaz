# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: an ASHA (Accredited Social Health Activist) worker in a rural Indian village. She has low-to-moderate literacy and uses a basic Android phone in Chrome. She works mostly during home visits and in the field, in noisy places, often with patchy internet. She speaks Hindi, Marathi or English, often mixed.

Secondary (appears in the report and roster screens): the ANM, her supervising nurse, who receives high-risk flags and the monthly report.

## Product Purpose

Asha-Awaaz ("Bolo, likh jayega") lets an ASHA worker log pregnancy visits, births, vaccinations and reminders by speaking, instead of typing or filling paper registers. It reads back what it heard and saves only after she confirms. It flags possible high-risk cases for the ANM, answers questions such as who is due for a vaccine, and builds the monthly report. Success is a worker who can finish a visit record in seconds, trusts what was saved, and never gets stuck.

## Positioning

Voice-first in three real, separate languages (Hindi, Marathi, English). It confirms before saving. It only flags cases for the ANM and never diagnoses.

## Operating Context

One worker, one village, many home visits. Voice recognition uses the browser's Web Speech API, so it works best in Chrome and needs internet. The app itself works offline as a PWA with IndexedDB storage and a simulated sync queue. Demo Mode runs spoken phrases through the same pipeline without a microphone.

## Capabilities and Constraints

- Logs visits (name, pregnancy month, BP, symptoms, Hb, weight, iron), births with newborn home-visit schedule, due date from last period, mother's post-delivery check-ups, child growth, and medicine stock.
- Today's plan lists whom to visit, most urgent first. Mark-as-done works by voice.
- High-risk is a flag for the ANM, never a diagnosis. No prescribing.
- Screens: Awaaz (home), Voice Session, Mareez (roster and profile), Teeka (vaccines), ANM Report.
- No backend, no accounts, no API keys. Sync, SMS and referral forms are simulated.
- Hindi, Marathi and English each stand alone on screen and in speech. The code and README already apply a number of visual and typographic conventions. They are existing facts, not binding rules, unless the user later says so.
- Offline voice recognition, scanning the MCP card photo, and ANM-to-ASHA notes are planned, not built.

## Evidence on Hand

Seed data (fictional): one village, 15 pregnant women, 10 children, past visits. A pitch deck is at `docs/Asha-Awaaz-Pitch-Deck.pdf` and screenshots are in `docs/screenshots/`. There is no field testing, no real user quotes and no real adoption numbers, so none may be invented.

## Product Principles

- Never diagnose or prescribe; only flag for the ANM.
- Never save silently: read back, then save on her confirmation.
- She must never be stuck: big tap-buttons are the fallback when voice fails.
- Each language stands alone; no Roman-script Hindi or Marathi on screen.
- Calm by default; urgency is shown only where it is real.

## Accessibility & Inclusion

Low-literacy users: minimal reading, large touch targets, spoken replies, one primary action per screen. Devanagari text must render cleanly.

## Quality Bar

The user wants the interface to look good and polished, and to avoid generic "AI slop" patterns.
