(function () {
  'use strict';
  const dictionaries = window.PRACTICE_TRANSLATIONS;
  const supported = ['de', 'en', 'hu'];
  const defaultLanguage = 'de';
  const normalize = value => String(value || '').replace(/\s+/g, ' ').trim();
  const germanLookup = new Map(Object.entries(dictionaries.de).map(([key, value]) => [normalize(value), key]));
  let current = defaultLanguage;
  const translatableNodes = [];

  function initialLanguage() {
    const requested = new URLSearchParams(location.search).get('lang');
    if (supported.includes(requested)) return requested;
    try {
      const stored = localStorage.getItem('practice-lang');
      if (supported.includes(stored)) return stored;
    } catch (error) { /* storage may be disabled */ }
    const browser = (navigator.language || 'de').slice(0, 2).toLowerCase();
    return supported.includes(browser) ? browser : defaultLanguage;
  }

  function t(key) {
    return (dictionaries[current] && dictionaries[current][key]) || dictionaries.de[key] || key;
  }

  function updateUrlLinks() {
    document.querySelectorAll('a[href]').forEach(link => {
      const href = link.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || /^https?:\/\//.test(href)) return;
      const [path, fragment] = href.split('#');
      const [file, query] = path.split('?');
      if (!/\.html$/.test(file)) return;
      const params = new URLSearchParams(query || '');
      params.set('lang', current);
      link.setAttribute('href', file + '?' + params.toString() + (fragment ? '#' + fragment : ''));
    });
  }

  function setLanguage(language) {
    if (!supported.includes(language)) return;
    current = language;
    document.documentElement.lang = current;
    try { localStorage.setItem('practice-lang', current); } catch (error) { /* optional */ }
    translatableNodes.forEach(({node, key, prefix, suffix}) => { node.nodeValue = prefix + t(key) + suffix; });
    document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
    document.querySelectorAll('[data-i18n-aria]').forEach(node => { node.setAttribute('aria-label', t(node.dataset.i18nAria)); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(node => { node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder)); });
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = t('meta.description');
    const pageTitle = document.querySelector('[data-page-title]');
    document.title = pageTitle ? t(pageTitle.dataset.pageTitle) + ' · Noemi' : 'Noemi · ' + (current === 'de' ? 'Praxis für Psychotherapie' : current === 'hu' ? 'Pszichoterápiás magánrendelés' : 'Psychotherapy Practice');
    document.querySelectorAll('.language-select').forEach(select => {
      select.value = current;
      select.setAttribute('aria-label', t('lang.label'));
    });
    updateUrlLinks();
    document.dispatchEvent(new CustomEvent('practice:language', {detail:{language:current}}));
  }

  // Capture text nodes BEFORE translating them so switching back to German is lossless.
  function captureNodes() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.parentElement || node.parentElement.closest('script,style,[data-i18n],textarea')) return NodeFilter.FILTER_REJECT;
        return germanLookup.has(normalize(node.nodeValue)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const key = germanLookup.get(normalize(node.nodeValue));
      const match = node.nodeValue.match(/^(\s*)([\s\S]*?)(\s*)$/);
      // Retain original surrounding whitespace in the node.
      translatableNodes.push({node, key, prefix:match[1], suffix:match[3]});
    }
  }

  function insertSwitcher() {
    const header = document.querySelector('.site-header');
    const target = header || document.querySelector('main');
    if (!target) return;
    const label = document.createElement('label');
    label.className = 'language-switcher' + (header ? '' : ' legal-switcher');
    const select = document.createElement('select');
    select.className = 'language-select';
    ['de','en','hu'].forEach(lang => {
      const opt = document.createElement('option');
      opt.value = lang;
      opt.textContent = ({de:'DE',en:'EN',hu:'HU'})[lang];
      select.appendChild(opt);
    });
    label.appendChild(select);
    select.addEventListener('change', () => setLanguage(select.value));
    if (header) header.appendChild(label); else target.insertBefore(label, target.firstChild);
  }

  function start() {
    captureNodes();
    insertSwitcher();
    setLanguage(initialLanguage());
    document.querySelectorAll('.language-select').forEach(select => select.value = current);
  }
  window.practiceI18n = {t, setLanguage, get language(){return current;}};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();