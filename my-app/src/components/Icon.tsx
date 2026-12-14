export type IconName = 'home' | 'users' | 'calendar' | 'wallet' | 'plus' | 'arrow' | 'chevron' | 'search' | 'check' | 'clock' | 'close' | 'trash' | 'back' | 'refresh' | 'leaf' | 'info' | 'mail' | 'phone' | 'download'
const paths: Record<IconName, string> = {
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  home: 'M3 10.5 10.7 4a2 2 0 0 1 2.6 0l7.7 6.5M5.5 9v10a1.5 1.5 0 0 0 1.5 1.5h3v-6h4v6h3a1.5 1.5 0 0 0 1.5-1.5V9',
  users: 'M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2.5 19c0-3 2.4-5 6-5s6 2 6 5v1h-12ZM16 4.5a3.5 3.5 0 0 1 0 7M17 14c2.8.2 4.5 2 4.5 5v1H18',
  calendar: 'M7.5 3v4M16.5 3v4M3.5 9.5h17M6 5h12a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 18 21H6a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 6 5ZM8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01M16 17h.01',
  wallet: 'M5 5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 9h18M6.5 15h4M6.5 17h2',
  plus: 'M12 5v14M5 12h14', arrow: 'M5 12h14m-6-6 6 6-6 6', chevron: 'm9 5 7 7-7 7',
  search: 'm21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z', check: 'm5 12 4 4L19 6',
  clock: 'M12 8v4l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', close: 'm6 6 12 12M6 18 18 6',
  trash: 'M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l.7 12a2 2 0 0 0 2 2h5.6a2 2 0 0 0 2-2l.7-12M10 10v7M14 10v7', back: 'M19 12H5m6-6-6 6 6 6',
  refresh: 'M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 14 6M4 12a8 8 0 0 0 14 6',
  leaf: 'M20 3C7 2 2 8 5 15c4 9 17 3 15-12ZM5 21 16 10M5 15l7 1',
  info: 'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  mail: 'M3 5h18v14H3Zm0 1 9 7 9-7', phone: 'M5 3h4l2 5-3 2a14 14 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z',
}
export default function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
