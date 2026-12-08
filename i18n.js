'use strict';

(() => {
  const supported = ['en', 'zh-Hans', 'zh-Hant', 'ko', 'ja', 'vi'];
  const storageKey = 'civic-interface-language';
  const aliases = {'zh':'zh-Hans', 'zh-CN':'zh-Hans', 'zh-TW':'zh-Hant', 'zh-HK':'zh-Hant'};
  const normalize = value => aliases[value] || (supported.includes(value) ? value : null);
  const queryLanguage = normalize(new URL(location.href).searchParams.get('lang'));
  let savedLanguage;
  try { savedLanguage = normalize(localStorage.getItem(storageKey)); } catch {}
  const locale = queryLanguage || savedLanguage || 'zh-Hans';
  if (queryLanguage) {
    try { localStorage.setItem(storageKey, locale); } catch {}
  }
  document.documentElement.lang = locale;
  const translations = window.CIVIC_TRANSLATIONS || {};
  const interpolate = (text, params) => String(text ?? '').replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g,
    (token, key) => Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : token);
  const t = (source, params = {}) => interpolate(
    locale === 'zh-Hans' ? source : translations[source]?.[locale] || source, params);

  function localizeLinks(root) {
    const links = root.matches?.('a[href]') ? [root] : [...(root.querySelectorAll?.('a[href]') || [])];
    links.forEach(link => {
      const raw = link.getAttribute('href');
      if (!raw || raw.startsWith('#') || link.hasAttribute('download')) return;
      let url;
      try { url = new URL(raw, location.href); } catch { return; }
      if (url.origin !== location.origin || !/\/(?:[^/]*\.html)?$/.test(url.pathname)) return;
      url.searchParams.set('lang', locale);
      link.href = url.href;
    });
  }

  function apply(root = document) {
    const attributes = [['data-i18n', null], ['data-i18n-aria-label', 'aria-label'],
      ['data-i18n-alt', 'alt'], ['data-i18n-content', 'content'], ['data-i18n-title', 'title']];
    attributes.forEach(([marker, target]) => {
      const elements = root.matches?.('[' + marker + ']') ? [root] : [...(root.querySelectorAll?.('[' + marker + ']') || [])];
      elements.forEach(element => {
        const value = t(element.getAttribute(marker));
        if (target) element.setAttribute(target, value);
        else element.textContent = value;
      });
    });
    localizeLinks(root);
  }

  const formatNumber = (value, options) => new Intl.NumberFormat(locale, options).format(value);
  const formatDate = (value, options) => {
    // A date-only value is a calendar day, not midnight UTC in a visitor's time zone.
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(value + 'T12:00:00') : new Date(value);
    return Number.isNaN(date.valueOf()) ? String(value || '') : new Intl.DateTimeFormat(locale, options).format(date);
  };
  window.CivicI18n = Object.freeze({t, locale, supported: Object.freeze(supported), apply, formatNumber, formatDate});
  apply();
  const selector = document.getElementById('site-language');
  if (selector) {
    selector.value = locale;
    // Keep the real selection while offering a clear English entry point on Chinese pages.
    if (locale === 'zh-Hans' || locale === 'zh-Hant') {
      const cover = document.createElement('span');
      cover.className = 'language-cover';
      cover.textContent = 'English';
      cover.setAttribute('aria-hidden', 'true');
      selector.insertAdjacentElement('afterend', cover);
      selector.parentElement.classList.add('has-language-cover');
    }
    selector.addEventListener('change', () => {
      const next = normalize(selector.value);
      if (!next || next === locale) return;
      try { localStorage.setItem(storageKey, next); } catch {}
      window.civicTrack?.('language_change', {from_language: locale, to_language: next});
      const url = new URL(location.href);
      url.searchParams.set('lang', next);
      location.assign(url.href);
    });
  }
  // Asynchronous page cards and the lazy-loaded toolkit also keep language in local links.
  const main = document.querySelector('main');
  if (main) new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE) apply(node);
    }));
  }).observe(main, {childList: true, subtree: true});
})();
