// Small inline SVG icons (no icon font, works offline).
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };

export const MicIcon = ({ className = 'w-16 h-16' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8" />
  </svg>
);
export const SpeakerIcon = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M11 5 6 9H2v6h4l5 4V5z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
  </svg>
);
export const CheckIcon = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base} strokeWidth={3}><path d="M4 12l5 5L20 6" /></svg>
);
export const AlertIcon = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);
export const CloudIcon = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><path d="M17.5 19H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 11a4 4 0 0 1-1.5 8z" /></svg>
);
export const CloudOffIcon = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M2 2l20 20M5.8 9.6A5 5 0 0 0 7 19h10.5M21.3 15.6A4 4 0 0 0 19 11a6 6 0 0 0-8.4-5.5" />
  </svg>
);
export const CloseIcon = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const BackspaceIcon = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><path d="M21 5H8l-6 7 6 7h13a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-6 6M11 9l6 6" /></svg>
);
export const DownloadIcon = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></svg>
);
