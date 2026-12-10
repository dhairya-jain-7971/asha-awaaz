// Medicine stock: iron (IFA) tablets, ORS packets, condoms, contraceptive pills.
// "स्टॉक कितना है?" / "ANM से 50 ORS मिले" / "सुनीता को 2 ORS दिए". Pure functions only.
import stockConfig from '../config/stock.json' with { type: 'json' };
import { normalizeTokens, hasAny } from './normalize.js';

export const STOCK_ITEMS = Object.keys(stockConfig.items);
export const STOCK_CONFIG = stockConfig.items;

const phrases = (list) => list.map((p) => normalizeTokens(p).join(' ')).filter(Boolean);
const ITEM_WORDS = Object.fromEntries(STOCK_ITEMS.map((k) => [k, phrases(stockConfig.items[k].words)]));

export const STOCK_WORDS = {
  stock: phrases(['stock', 'stok', 'shillak', 'shilak', 'dawai kitni', 'davai kitni', 'dava kitni', 'kitna bacha', 'kitni bachi', 'kitne bache',
    'kiti urli', 'kiti urlya', 'kiti shillak', 'aushadh kiti', 'medicine left', 'how much medicine', 'supplies']),
  question: phrases(['kitna', 'kitni', 'kitne', 'kitana', 'kitani', 'kitane', 'kiti', 'how many', 'how much', 'bacha', 'bachi', 'bache', 'urli', 'urle', 'left']),
  // "दवा मिली" – a medicine without saying which one (the app asks)
  generic: phrases(['dawai', 'davai', 'dava', 'davaai', 'aushadh', 'aushadhe', 'medicine', 'medicines']),
  received: phrases(['mila', 'mili', 'mile', 'mil gaya', 'mil gayi', 'mil gaye', 'aaya', 'aayi', 'aaye', 'aa gaya', 'aa gaye', 'aa gayi',
    'milali', 'milalya', 'milale', 'milala', 'aali', 'aale', 'aalya', 'received', 'got', 'supply aayi', 'supply mili']),
  given: phrases(['diya', 'diye', 'die', 'di', 'de diya', 'de die', 'de diye', 'de di', 'dili', 'dilya', 'dile', 'banta', 'bante', 'baante', 'vatap', 'vatale',
    'vatlya', 'gave', 'given', 'distributed', 'handed']),
};

/** Which stock item the sentence names, or null. Iron needs "iron/IFA" or "लाल गोली" (not just "गोली"). */
export function stockItem(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  // contraceptive pills first: "गर्भनिरोधक गोली" must not count as iron
  for (const k of ['pill', 'ors', 'condom', 'ifa']) if (hasAny(tokens, ITEM_WORDS[k])) return k;
  return null;
}

/** First count 1..1000 in the sentence, or null. */
export function stockQty(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const t = tokens.find((x) => /^\d{1,4}$/.test(x) && Number(x) >= 1 && Number(x) <= 1000);
  return t ? Number(t) : null;
}

/**
 * 'ask' | 'in' | 'out' | null for a sentence about stock.
 * (The caller has already ruled out a visit sentence.)
 */
export function stockAction(input) {
  const tokens = Array.isArray(input) ? input : normalizeTokens(input);
  const item = stockItem(tokens);
  if (hasAny(tokens, STOCK_WORDS.stock)) return 'ask';
  if (!item && !hasAny(tokens, STOCK_WORDS.generic)) return null;
  if (hasAny(tokens, STOCK_WORDS.received)) return 'in';
  if (hasAny(tokens, STOCK_WORDS.given)) return 'out';
  if (hasAny(tokens, STOCK_WORDS.question)) return 'ask';
  return null;
}

/** Fill in a full stock record (missing items start at their configured count). */
export function normalizeStock(stock) {
  return Object.fromEntries(STOCK_ITEMS.map((k) => [k, Number.isFinite(stock?.[k]) ? stock[k] : stockConfig.items[k].start]));
}

export const initialStock = () => normalizeStock({});

/** Return a NEW stock with `delta` added to one item (never below 0). */
export function applyStock(stock, item, delta) {
  const s = normalizeStock(stock);
  return { ...s, [item]: Math.max(0, s[item] + delta) };
}

export const isLow = (stock, item) => normalizeStock(stock)[item] <= stockConfig.items[item].low;
export const lowItems = (stock) => STOCK_ITEMS.filter((k) => isLow(stock, k));
