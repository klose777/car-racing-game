/* Localization: reads strings from locales/*.js and applies them to [data-i18n] elements. */
(function (root) {
  'use strict';
  const KEY = 'car-racing-game.language';
  const FALLBACK = 'en';
  const locales = root.LOCALES;
  const listeners = [];
  let current = detect();

  function detect() {
    try {
      const saved = localStorage.getItem(KEY);
      if (Object.hasOwn(locales, saved)) return saved;
    } catch { /* storage unavailable: fall through to the browser language */ }
    const wanted = (navigator.languages || [navigator.language || FALLBACK]).map(l => l.slice(0, 2).toLowerCase());
    return wanted.find(l => Object.hasOwn(locales, l)) || FALLBACK;
  }

  /* Returns the string for a key; {name} placeholders are filled from vars. */
  function t(key, vars = {}) {
    const value = locales[current][key] ?? locales[FALLBACK][key] ?? key;
    return typeof value === 'string' ? value.replace(/\{(\w+)\}/g, (m, name) => vars[name] ?? m) : value;
  }

  function apply() {
    document.documentElement.lang = current;
    document.title = t('documentTitle');
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    for (const fn of listeners) fn(current);
  }

  function set(language) {
    if (!Object.hasOwn(locales, language)) return;
    current = language;
    try { localStorage.setItem(KEY, language); } catch { /* the choice lasts for this visit only */ }
    apply();
  }

  root.I18n = { t, set, apply, onChange: fn => listeners.push(fn), get language() { return current; }, languages: Object.keys(locales) };
})(window);
