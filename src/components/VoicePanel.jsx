import { ui } from '../lib/i18n.js';
import { MicIcon, SpeakerIcon, CheckIcon, AlertIcon } from './Icons.jsx';

export function MicButton({ listening, level, disabled, onStart, onStop, lang }) {
  const ring = 1 + level * 0.35;
  return (
    <div className="flex flex-col items-center py-3">
      <div className="relative flex h-48 w-48 items-center justify-center">
        {listening && (
          <span
            className="absolute inset-0 rounded-full bg-red-500/30 transition-transform duration-75"
            style={{ transform: `scale(${ring})` }}
            aria-hidden
          />
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={listening ? onStop : onStart}
          aria-label={listening ? ui(lang, 'stop') : ui(lang, 'tapToTalk')}
          className={`relative flex h-44 w-44 items-center justify-center rounded-full text-white shadow-xl ring-8 transition active:scale-95 disabled:opacity-40
            ${listening ? 'animate-pulse bg-red-600 ring-red-200' : 'bg-saffron-600 ring-orange-200 hover:bg-saffron-700'}`}
        >
          <MicIcon className="h-20 w-20" />
        </button>
      </div>
      <p className="mt-1 text-lg font-bold text-gray-900">{listening ? ui(lang, 'listening') : ui(lang, 'tapToTalk')}</p>
    </div>
  );
}

export function Transcript({ text, listening, lowConfidence, lang }) {
  if (!text && !listening) return null;
  return (
    <div className="rounded-2xl border-2 border-gray-300 bg-white p-3" aria-live="polite">
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-gray-600">
        <span>{ui(lang, 'youSaid')}</span>
        {lowConfidence && !listening && (
          <span className="rounded-full bg-amber-300 px-2 py-0.5 text-xs font-bold text-black">⚠ {ui(lang, 'noiseNote')}</span>
        )}
      </div>
      <p className="line-clamp-3 text-2xl font-semibold leading-snug text-gray-900">
        {text || <span className="text-gray-400">…</span>}
      </p>
    </div>
  );
}

export function ReplyCard({ reply, onReplay, lang }) {
  if (!reply) return null;
  return (
    <div
      className={`rounded-2xl border-4 p-4 shadow-sm ${reply.risk ? 'border-red-600 bg-red-50' : reply.saved ? 'border-green-600 bg-green-50' : 'border-saffron-600 bg-orange-50'}`}
      aria-live="assertive"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {reply.saved && (
          <span className="flex items-center gap-1 rounded-full bg-green-700 px-3 py-1 text-sm font-bold text-white">
            <CheckIcon className="h-5 w-5" /> {ui(lang, 'saved')}
          </span>
        )}
        {reply.risk && (
          <span className="flex items-center gap-1 rounded-full bg-red-700 px-3 py-1 text-sm font-extrabold text-white">
            <AlertIcon /> {ui(lang, 'highRisk')}
          </span>
        )}
      </div>
      <div className="flex items-start gap-3">
        <p className="flex-1 text-2xl font-bold leading-snug text-gray-900">{reply.text}</p>
        <button
          type="button"
          onClick={onReplay}
          aria-label={ui(lang, 'replay')}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white active:scale-95"
        >
          <SpeakerIcon />
        </button>
      </div>
    </div>
  );
}
