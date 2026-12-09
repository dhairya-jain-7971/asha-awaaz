// BP over the last few visits: two thin lines (systolic, diastolic) and the
// 140/90 flag limits. Tap or hover a visit to read its BP. The visit list below
// it in the profile is the table view of the same numbers.
import { useState } from 'react';
import { ui, shortDate } from '../lib/i18n.js';
import { formatBP } from '../lib/normalize.js';
import { isHighBP, bpRise, RISK_CONFIG } from '../lib/risk.js';

// Validated pair (dataviz validator, light surface): teal-600 / violet-600.
const SYS = '#0d9488';
const DIA = '#7c3aed';
const W = 320;
const H = 150;
const PAD = { top: 12, right: 40, bottom: 22, left: 30 };

export default function BPTrendChart({ visits, lang, max = 6 }) {
  const [active, setActive] = useState(null);
  const points = visits
    .filter((v) => v.bp)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0))
    .slice(-max);
  if (points.length < 2) return null;

  const { systolicHigh, diastolicHigh } = RISK_CONFIG.bp;
  const lo = Math.min(60, ...points.map((v) => v.bp.diastolic - 10));
  const hi = Math.max(160, ...points.map((v) => v.bp.systolic + 10));
  const x = (i) => PAD.left + (i * (W - PAD.left - PAD.right)) / (points.length - 1);
  const y = (val) => PAD.top + ((hi - val) * (H - PAD.top - PAD.bottom)) / (hi - lo);
  const line = (key) => points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v.bp[key]).toFixed(1)}`).join(' ');
  const ticks = [80, 120, 160].filter((t) => t >= lo && t <= hi);
  const last = points.length - 1;
  const shown = active ?? last;
  const rise = bpRise(points[last - 1].bp, points[last].bp);
  const colW = (W - PAD.left - PAD.right) / (points.length - 1);

  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">{ui(lang, 'bpTrend')}</p>
        {rise.rising && !isHighBP(points[last].bp) && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-300">↑ {ui(lang, 'bpRising')}</span>}
      </div>
      <p className="mt-1 text-sm text-slate-600" aria-live="polite">
        {shortDate(points[shown].date, lang)} · <span className={isHighBP(points[shown].bp) ? 'font-bold text-red-600' : 'font-bold text-slate-900'}>BP {formatBP(points[shown].bp)}</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label={`${ui(lang, 'bpTrend')}: ${points.map((v) => formatBP(v.bp)).join(', ')}`} onMouseLeave={() => setActive(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth="1" />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#64748b">{t}</text>
          </g>
        ))}
        {[systolicHigh, diastolicHigh].map((t) => (
          <line key={`lim${t}`} x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 3" />
        ))}
        <text x={W - PAD.right} y={y(systolicHigh) - 4} textAnchor="end" fontSize="9" fill="#64748b">{ui(lang, 'bpLimit')}</text>
        {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} stroke="#cbd5e1" strokeWidth="1" />}
        <path d={line('systolic')} fill="none" stroke={SYS} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <path d={line('diastolic')} fill="none" stroke={DIA} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((v, i) => (
          <g key={v.id || i}>
            <circle cx={x(i)} cy={y(v.bp.systolic)} r={shown === i ? 5 : 4} fill={SYS} stroke="#fff" strokeWidth="2" />
            <circle cx={x(i)} cy={y(v.bp.diastolic)} r={shown === i ? 5 : 4} fill={DIA} stroke="#fff" strokeWidth="2" />
            <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#64748b">{shortDate(v.date, lang)}</text>
          </g>
        ))}
        {/* direct labels at the latest point */}
        <text x={x(last) + 8} y={y(points[last].bp.systolic) + 4} fontSize="10" fill="#334155">{points[last].bp.systolic}</text>
        <text x={x(last) + 8} y={y(points[last].bp.diastolic) + 4} fontSize="10" fill="#334155">{points[last].bp.diastolic}</text>
        {/* hit targets wider than the marks */}
        {points.map((v, i) => (
          <rect
            key={`hit${i}`} x={x(i) - colW / 2} y={0} width={colW} height={H} fill="transparent"
            onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}
          />
        ))}
      </svg>
      <div className="mt-1 flex gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 rounded" style={{ background: SYS }} />{ui(lang, 'systolic')}</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 rounded" style={{ background: DIA }} />{ui(lang, 'diastolic')}</span>
      </div>
    </div>
  );
}
