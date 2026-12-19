export const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const icons = {
  threads: '<path d="m1 12 4-4 4 4-4 4zM15 12l4-4 4 4-4 4zM9 12h6M5 8c3-6 11-6 14 0"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  timeline: '<path d="M3 7h18M3 17h18"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  right: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
  left: '<path d="M20 12H5m5-5-5 5 5 5"/>',
  'up-right': '<path d="M6 18 18 6M6 6h12v12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  hand: '<path d="M7 12V6a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v9c0 4-3 6-6 6-4 0-6-3-9-7a2 2 0 0 1 3-2Z"/>',
  diamond: '<path d="m12 2 9 10-9 10L3 12 9 2Zm0 0v20M3 12h18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  creed: '<path d="m12 3-8 17 5-3 3-9 3 9 5 3L12 3Zm-7 17c4 3 10 3 14 0"/>',
  feather: '<path d="M5 21 19 5M8 17c-5-5 2-14 12-14 0 10-7 17-12 14Zm2-8 4 1m-7 4 4 1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  coffee: '<path d="M4 8h12v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm12 1h2a3 3 0 0 1 0 6h-2M3 22h15M7 2v3m4-3v3m4-3v3"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.diamond}</svg>`;
