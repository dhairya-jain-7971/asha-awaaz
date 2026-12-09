// Hindi, Marathi and English are three separate languages: every demo chip
// works through the real pipeline in each, and no language leaks into another.
import { describe, it, expect } from 'vitest';
import { handleInput, initialState } from '../src/lib/conversation.js';
import { detectIntent } from '../src/lib/intents.js';
import { parseVisit, parseDate } from '../src/lib/parse.js';
import { evaluateRisk } from '../src/lib/risk.js';
import { demoChips, demoPhrase, ui, t, __TABLES } from '../src/lib/i18n.js';
import { buildSeed } from '../src/data/seed.js';

const today = new Date(2026, 10, 29);
const seed = buildSeed(today);
let n = 0;
const ctx = (lang) => ({ lang, ...seed, today, makeId: (p) => `${p}_${++n}` });
const chip = (lang, id) => demoChips(lang).find((c) => c.id === id);
const input = (lang, id) => ({ text: chip(lang, id).text, confidence: chip(lang, id).confidence });

function run(lang, steps) {
  let state = initialState();
  return steps.map((s) => {
    const r = handleInput(state, typeof s === 'string' ? input(lang, s) : s, ctx(lang));
    state = r.state;
    return r;
  });
}

const LANGS = ['hi', 'mr', 'en'];
const DEVANAGARI = /[ऀ-ॿ]/;

const READBACK = {
  hi: 'सुनीता देवी, सातवां महीना, BP 140 बटा 90, पैर में सूजन। सही है?',
  mr: 'सुनीता देवी, सातवा महिना, BP 140 बाय 90, पायाला सूज. बरोबर आहे का?',
  en: 'Sunita Devi, seventh month, BP 140 over 90, swelling in feet. Is that correct?',
};

describe.each(LANGS)('demo chips in %s', (lang) => {
  it('main visit chip: name, month, BP 140/90, swelling, risk flag, readback in this language', () => {
    const v = parseVisit(chip(lang, 'visit').text, { patients: seed.patients });
    expect(v).toMatchObject({ name: 'Sunita Devi', month: 7, bp: { systolic: 140, diastolic: 90 }, symptoms: ['swelling'], feet: true });
    expect(evaluateRisk(v)).toEqual({ flagged: true, reasons: ['high_bp', 'swelling'] });
    const [s1] = run(lang, ['visit']);
    expect(s1.reply.text).toBe(READBACK[lang]);
    expect(s1.effects).toEqual([]);
  });

  it('"No, 130" in this language corrects only the BP, then yes / yes saves and flags', () => {
    const [s1, s2, s3, s4] = run(lang, ['visit', 'fix', 'yes', 'yes']);
    expect(s2.state.draft.bp).toEqual({ systolic: 130, diastolic: 90 });
    for (const f of ['name', 'month', 'symptoms', 'feet']) expect(s2.state.draft[f]).toEqual(s1.state.draft[f]);
    expect(s2.effects).toEqual([]);
    expect(s3.effects.map((e) => e.type)).toEqual(['saveVisit']);
    expect(s3.reply.text).toBe(t(lang, 'riskAsk', 'high_bp'));
    expect(s4.effects[0]).toMatchObject({ type: 'markHighRisk', patientId: 'p01' });
  });

  it('"No" alone asks what to change', () => {
    const [, s2] = run(lang, ['visit', 'no']);
    expect(s2.reply.text).toBe(t(lang, 'whatToChange'));
  });

  it.each([
    ['plan', 'ask_today_plan'], ['birth', 'record_birth'], ['trend', 'log_visit'], ['vacc', 'ask_due_vaccinations'], ['last', 'ask_last_visit'], ['remind', 'create_reminder'],
    ['report', 'generate_report'], ['share', 'share_report'], ['yes', 'confirm_yes'], ['no', 'confirm_no'],
    ['fix', 'correct_field'], ['repeat', 'repeat'], ['cancel', 'cancel'], ['visit', 'log_visit'], ['mixed', 'log_visit'],
    ['anemia', 'log_visit'], ['danger', 'log_visit'], ['done', 'mark_done'], ['lmp', 'log_visit'], ['growth', 'child_weight'], ['stock', 'stock_in'],
  ])('chip %s -> %s', (id, intent) => {
    expect(detectIntent(chip(lang, id).text).intent).toBe(intent);
  });

  it('anaemia chip: Hb 8 and 30 iron tablets are read back, then flagged as low Hb', () => {
    const [s1, s2] = run(lang, ['anemia', 'yes']);
    expect(s1.state.draft).toMatchObject({ name: 'Priyanka Singh', month: 7, hb: 8, ifa: 30 });
    expect(s1.reply.text).toContain('Hb 8');
    expect(s2.effects[0].visit).toMatchObject({ hb: 8, ifa: 30, flagged: true });
    // Priyanka is already high-risk (low Hb in the seed data)
    expect(s2.reply.key).toBe('alreadyHighRisk');
  });

  it('danger-sign chip: fits and blurred vision with normal BP ask to mark high-risk', () => {
    const [s1, s2] = run(lang, ['danger', 'yes']);
    expect(s1.state.draft.symptoms).toEqual(['convulsions', 'blurred_vision']);
    expect(s2.reply.text).toBe(t(lang, 'riskAsk', 'convulsions'));
  });

  it('done chip: the vaccine for Aarav is confirmed, then saved', () => {
    const [s1, s2] = run(lang, ['done', 'yes']);
    expect(s1.reply.key).toBe('doneConfirmVaccine');
    expect(s1.effects).toEqual([]);
    expect(s2.effects).toEqual([{ type: 'markVaccineGiven', childId: 'c01', vaccine: 'Pentavalent-1, OPV-1, Rota-1' }]);
  });

  it('LMP chip: due date read back, month from the LMP', () => {
    const [s1] = run(lang, ['lmp']);
    expect(s1.state.draft).toMatchObject({ name: 'Radha Sharma', lmp: '2026-06-10', month: 6 });
    expect(s1.reply.text).toContain(lang === 'en' ? '17 Mar' : '17 मार्च');
  });

  it('growth chip: Kabir 3.6 kg is underweight for 6 weeks', () => {
    const [s1, s2] = run(lang, ['growth', 'yes']);
    expect(s1.reply.key).toBe('growthReadback');
    expect(s2.effects[0]).toMatchObject({ type: 'saveGrowth', childId: 'c05', entry: { status: 'under' } });
    expect(s2.reply.key).toBe('growthUnder');
  });

  it('stock chip: 50 ORS received, saved after yes', () => {
    const [s1, s2] = run(lang, ['stock', 'yes']);
    expect(s1.reply.key).toBe('stockConfirm');
    expect(s2.effects).toEqual([{ type: 'updateStock', item: 'ors', delta: 50 }]);
  });

  it('vaccination chip lists 5 children and offers more', () => {
    const [s1] = run(lang, ['vacc']);
    expect(s1.state.mode).toBe('awaiting_more');
    expect(s1.effects[0].type).toBe('showVaccines');
  });

  it('last-visit chip answers for Sunita Devi', () => {
    const [s1] = run(lang, ['last']);
    expect(s1.reply.key).toBe('lastVisit');
    expect(s1.effects[0].visit.patientId).toBe('p01');
  });

  it('reminder chip: Rekha, tomorrow, ANC, saved only after yes', () => {
    const [s1, s2] = run(lang, ['remind', 'yes']);
    expect(s1.state.reminder).toMatchObject({ name: 'Rekha Kumari', date: '2026-11-30', purpose: 'anc' });
    expect(s1.effects).toEqual([]);
    expect(s2.effects[0].type).toBe('saveReminder');
  });

  it('report and WhatsApp chips', () => {
    expect(run(lang, ['report'])[0].effects[0].type).toBe('showReport');
    expect(run(lang, ['share'])[0].effects[0].type).toBe('shareReport');
  });

  it('mixed / accent chip still finds name, BP and swelling', () => {
    const v = parseVisit(chip(lang, 'mixed').text, { patients: seed.patients });
    expect(v).toMatchObject({ name: 'Sunita Devi', bp: { systolic: 140, diastolic: 90 }, symptoms: ['swelling'] });
    expect(v.lowConfidence).toEqual([]);
  });

  it('noise chip asks to confirm the name instead of guessing', () => {
    const [s1] = run(lang, ['noise']);
    expect(s1.state.mode).toBe('awaiting_field_confirmation');
    expect(s1.state.field).toBe('name');
    expect(s1.reply.text).toBe(t(lang, 'confirmName', 'Sunita Devi'));
    expect(s1.state.draft.bp).toEqual({ systolic: 140, diastolic: 90 });
  });

  it('silence, repeat and cancel', () => {
    const [s1] = run(lang, ['silence']);
    expect(s1.reply.text).toBe(t(lang, 'notHeard'));
    const [a, b] = run(lang, ['visit', 'repeat']);
    expect(b.reply.text).toBe(a.reply.text);
    const [, c] = run(lang, ['visit', 'cancel']);
    expect(c.state.mode).toBe('idle');
    expect(c.reply.text).toBe(t(lang, 'cancelled'));
  });

  it('tap-button phrases (yes/no, month, vaccine card, WhatsApp bar) parse in this language', () => {
    expect(detectIntent(ui(lang, 'yesWord')).intent).toBe('confirm_yes');
    expect(detectIntent(ui(lang, 'noWord')).intent).toBe('confirm_no');
    expect(parseVisit(ui(lang, 'monthPhrase', 6), { patients: [] }).month).toBe(6);
    expect(detectIntent(ui(lang, 'vaccineQuery')).intent).toBe('ask_due_vaccinations');
    expect(detectIntent(ui(lang, 'planQuery')).intent).toBe('ask_today_plan');
    expect(detectIntent(demoPhrase(lang, 'share')).intent).toBe('share_report');
    for (const [text] of ui(lang, 'quickDates')) expect(parseDate(text, today)).not.toBeNull();
  });

  it('spoken replies read numbers digit by digit in this language', () => {
    const [s1] = run(lang, ['visit']);
    const expected = { hi: 'BP एक चार शून्य बटा नौ शून्य', mr: 'BP एक चार शून्य बाय नऊ शून्य', en: 'BP one four zero over nine zero' }[lang];
    expect(s1.reply.speech).toContain(expected);
    expect(s1.reply.speech).not.toMatch(/\d/);
  });
});

// ------------------------------------------------------- i18n file scan
const SAMPLE_NAME = { hi: 'सुनीता देवी', mr: 'सुनीता देवी', en: 'Sunita Devi' };
const ARGS = {
  confirmBP: () => [{ systolic: 140, diastolic: 90 }],
  confirmMonth: () => [7],
  readback: () => [{ name: 'Sunita Devi', month: 7, bp: { systolic: 140, diastolic: 90 }, symptoms: ['swelling', 'bleeding'], feet: true }],
  riskAsk: () => ['high_bp'],
  dueList: () => [['Aarav', 'Priya'], true],
  planList: () => [['Meena Kumari', 'Aarav'], true, 6],
  savedBpRising: () => [{ systolic: 118, diastolic: 76 }, { systolic: 134, diastolic: 86 }],
  prevBP: () => ['118/76'],
  birthReadback: () => [{ motherName: 'Savitri Bai', sex: 'girl', weight: 2.3 }],
  report: () => [3, 2, 1],
  shareText: (lang) => [{ period: '2026-11', visitCount: 1, highRiskCount: 1, vaccinesDueCount: 1, vaccinesGivenCount: 1 }, ui(lang, 'place')],
  rosterSub: (lang) => [15, ui(lang, 'villageName')],
  coverageLine: () => [8, 10],
  reason_low_hb: () => [7.8],
  askWhoDone: () => ['hbnc'],
  doneConfirmPnc: (lang) => [SAMPLE_NAME[lang], 3],
  growthReadback: (lang) => [SAMPLE_NAME[lang], ui(lang, 'ageWeeks', 6), 3.6],
  stockList: () => [{ ifa: 150, ors: 8, condom: 24, pill: 5 }],
  askStockQty: () => ['ors'],
  stockConfirm: () => ['ors', 50, 'in'],
  stockSaved: () => ['ors', 6, true],
  doneConfirmVaccine: (lang) => [SAMPLE_NAME[lang], 'BCG'],
  doneConfirmHbnc: (lang) => [SAMPLE_NAME[lang], 3],
  doneSaved: (lang) => ['vaccine', ui(lang, 'quickDates')[1][1]],
  noVaccineDue: (lang) => [SAMPLE_NAME[lang], ui(lang, 'quickDates')[1][1]],
  referralTo: (lang) => [SAMPLE_NAME[lang], SAMPLE_NAME[lang]],
};
const NUMERIC = ['statusOnline', 'statusOffline', 'alertHighRisk', 'minsAgo', 'hoursAgo', 'daysAgo', 'match', 'weeks', 'age',
  'progress', 'planSub', 'planAncLate', 'weightKg', 'hbncDay', 'badgeLate', 'badgeSoon', 'ageWeeks', 'ageMonths', 'monthPhrase'];

function strings(lang, table) {
  const out = [];
  for (const [key, v] of Object.entries(table)) {
    if (typeof v === 'string') out.push([key, v]);
    else if (Array.isArray(v)) v.flat(2).forEach((x) => out.push([key, String(x)]));
    else if (typeof v === 'function') {
      const args = ARGS[key] ? ARGS[key](lang) : NUMERIC.includes(key) ? [3] : [SAMPLE_NAME[lang], ui(lang, 'quickDates')[1][1], 'ANC'];
      out.push([key, String(v(...args))]);
    }
  }
  return out;
}

const ROMAN_HINDI = /\b(dabao|dabaiye|bolo|boliye|baaki|baki|didi|teeka|tika|mareez|haan|nahi|nahin|sahi|mahina|mahine|kal|aaj|kya|hai|hain|mein|aur|bhejo|likho|dekho|karo|theek|thik|zyada|tai|aahe|ahe|nako|kiska|kitna|jankari|awaaz|naam|sunoge|ho gaya|hui|batana|zaroori|daalun|soojan|pair|bata)\b/i;
const ALLOWED_LATIN = new Set(['BP', 'ANC', 'ANM', 'PHC', 'SMS', 'WhatsApp', 'Chrome', 'CSV', 'Hb', 'MCP', 'M', 'Space', 'Asha-Awaaz', 'BCG', 'ORS']);

describe('i18n file: each language stays in its own language', () => {
  const tables = __TABLES;
  for (const lang of LANGS) {
    const all = [
      ...strings(lang, tables.STRINGS[lang]).map(([k, v]) => [`reply.${k}`, v]),
      ...strings(lang, tables.UI[lang]).map(([k, v]) => [`ui.${k}`, v]),
      ...tables.DEMO[lang].flatMap((c) => [[`demo.${c.id}`, c.text], ...(c.label ? [[`demo.${c.id}.label`, c.label]] : [])]),
    ];

    it(`${lang}: no Roman-script Hindi / Marathi anywhere`, () => {
      const bad = all.filter(([, v]) => ROMAN_HINDI.test(v.replace(/Asha-Awaaz/g, ''))).map(([k, v]) => `${k}: ${v}`);
      expect(bad).toEqual([]);
    });

    if (lang === 'en') {
      it('en: no Devanagari', () => {
        const bad = all.filter(([, v]) => DEVANAGARI.test(v)).map(([k, v]) => `${k}: ${v}`);
        expect(bad).toEqual([]);
      });
    } else {
      it(`${lang}: Latin script only for technical terms (BP, ANC, ANM, SMS, WhatsApp…)`, () => {
        const bad = all
          .filter(([k]) => !k.startsWith('demo.mixed')) // the mixed-language chip mixes on purpose
          .flatMap(([k, v]) => (v.match(/[A-Za-z][A-Za-z-]*/g) || []).filter((w) => !ALLOWED_LATIN.has(w)).map((w) => `${k}: ${w}`));
        expect(bad).toEqual([]);
      });
    }
  }

  it('every English UI key and reply exists in Hindi and Marathi', () => {
    for (const lang of ['hi', 'mr']) {
      expect(Object.keys(tables.UI[lang]).sort()).toEqual(Object.keys(tables.UI.en).sort());
      expect(Object.keys(tables.STRINGS[lang]).sort()).toEqual(Object.keys(tables.STRINGS.en).sort());
      expect(tables.DEMO[lang].map((c) => c.id)).toEqual(tables.DEMO.en.map((c) => c.id));
    }
  });

  it('English navigation uses plain English words', () => {
    expect(['navAwaaz', 'navMareez', 'navTeeka', 'navReport'].map((k) => ui('en', k))).toEqual(['Voice', 'Patients', 'Vaccines', 'Report']);
    expect(ui('en', 'greeting', 'Kamla')).toBe('Hello, Kamla!');
    expect(ui('en', 'tapToTalk')).toBe('Tap and speak');
  });
});

describe.each(LANGS)('BP-rising chip in %s', (lang) => {
  it('Rekha 118/76 -> 134/86 is saved with a "rising" note, no high-risk question', () => {
    const [, s2] = run(lang, ['trend', 'yes']);
    expect(s2.reply.key).toBe('savedBpRising');
    expect(s2.reply.watch).toBe(true);
    expect(s2.state.mode).toBe('idle');
  });
});
