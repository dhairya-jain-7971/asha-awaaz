// "दवा का स्टॉक" – iron tablets, ORS, condoms, pills; low items in amber.
// Changes come only through the voice pipeline ("50 ORS मिले", "2 ORS दिए").
import { ui, stockLabel } from '../lib/i18n.js';
import { STOCK_ITEMS, isLow, normalizeStock } from '../lib/stock.js';
import { Card, Badge, Btn } from './ui.jsx';
import { SpeakerIcon } from './Icons.jsx';

export default function StockCard({ stock, lang, onHear, highlight = false }) {
  const s = normalizeStock(stock);
  return (
    <Card className={highlight ? 'ring-2 ring-emerald-300' : ''}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-snug text-slate-900">{ui(lang, 'stockTitle')}</h2>
          <p className="text-sm text-slate-600">{ui(lang, 'stockSub')}</p>
        </div>
        <Btn variant="quiet" className="shrink-0 !px-3 text-base" onClick={onHear}>
          <SpeakerIcon className="h-5 w-5" /> {ui(lang, 'stockHear')}
        </Btn>
      </div>
      <ul className="mt-1 divide-y divide-slate-100">
        {STOCK_ITEMS.map((item) => {
          const low = isLow(s, item);
          return (
            <li key={item} className="flex min-h-[48px] items-center justify-between gap-3 py-2">
              <span className="text-base text-slate-800">{stockLabel(lang, item)}</span>
              <span className="flex items-center gap-2">
                {low && <Badge tone="due">{ui(lang, 'stockLow')}</Badge>}
                <span className="min-w-[2.5ch] text-right text-xl font-bold tabular-nums text-slate-900">{s[item]}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
