// Inline SVG icons (no icon font, nothing downloaded, works offline).
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
const I = (paths) => function Icon({ className = 'h-6 w-6', strokeWidth }) {
  return <svg viewBox="0 0 24 24" className={className} {...base} strokeWidth={strokeWidth || base.strokeWidth}>{paths}</svg>;
};

export const MicIcon = I(<><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8" /></>);
export const SpeakerIcon = I(<><path d="M11 5 6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /></>);
export const CheckIcon = I(<path d="M4 12l5 5L20 6" />);
export const AlertIcon = I(<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>);
export const CloudIcon = I(<path d="M17.5 19H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 11a4 4 0 0 1-1.5 8z" />);
export const CloudOffIcon = I(<path d="M2 2l20 20M5.8 9.6A5 5 0 0 0 7 19h10.5M21.3 15.6A4 4 0 0 0 19 11a6 6 0 0 0-8.4-5.5" />);
export const LogoutIcon = I(<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />);
export const CloseIcon = I(<path d="M6 6l12 12M18 6 6 18" />);
export const BackspaceIcon = I(<path d="M21 5H8l-6 7 6 7h13a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-6 6M11 9l6 6" />);
export const DownloadIcon = I(<path d="M12 3v12M7 10l5 5 5-5M4 21h16" />);
export const PinIcon = I(<><path d="M12 22s7-7.2 7-13a7 7 0 1 0-14 0c0 5.8 7 13 7 13z" /><circle cx="12" cy="9" r="2.5" /></>);
export const UsersIcon = I(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" /></>);
export const SyringeIcon = I(<path d="m18 2 4 4M17 7l3-3M19 9 9.5 18.5 5 19l.5-4.5L15 5zM9 11l4 4M5 19l-3 3M12 8l2 2" />);
export const DocIcon = I(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>);
export const BackIcon = I(<path d="M15 18l-6-6 6-6" />);
export const ChevronIcon = I(<path d="M9 18l6-6-6-6" />);
export const PhoneIcon = I(<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />);
export const SearchIcon = I(<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>);
export const ChatIcon = I(<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z" />);
export const AmbulanceIcon = I(<><path d="M10 17h4V5H2v12h3M14 9h4l4 4v4h-3" /><circle cx="7.5" cy="17.5" r="2" /><circle cx="16.5" cy="17.5" r="2" /><path d="M6 8v4M4 10h4" /></>);
export const ShieldIcon = I(<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></>);
export const HeartIcon = I(<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z" />);
export const CalendarIcon = I(<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>);
export const SmsIcon = I(<><rect x="3" y="4" width="18" height="14" rx="2" /><path d="m3 6 9 6 9-6" /></>);
export const InfoIcon = I(<><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>);
export const PhoneDeviceIcon = I(<><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M10.5 18.5h3" /></>);
export const MonitorIcon = I(<><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></>);
