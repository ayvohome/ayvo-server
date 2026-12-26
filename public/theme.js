// Gemerkte Ansicht (hell/dunkel) vor dem ersten Zeichnen setzen, Schalter unten in der Leiste und oben am Handy
(() => {
  const root = document.documentElement, KEY = 'ayvo.theme';
  const paint = (t) => {
    root.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#ffffff' : '#000000');
    for (const b of document.querySelectorAll('[data-theme-toggle]')) b.setAttribute('aria-pressed', String(t === 'light'));
  };
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* ohne Speicher: dunkel */ }
  paint(saved === 'light' ? 'light' : 'dark');
  document.addEventListener('DOMContentLoaded', () => paint(root.dataset.theme));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-theme-toggle]')) return;
    const t = root.dataset.theme === 'light' ? 'dark' : 'light';
    paint(t);
    try { localStorage.setItem(KEY, t); } catch { /* gilt dann nur für diesen Besuch */ }
  });
})();
