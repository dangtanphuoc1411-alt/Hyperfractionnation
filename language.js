const SiteLanguage = (() => {
  const key = 'bed-xatri-language';
  const root = document.documentElement;
  const localizedAttributes = ['aria-label', 'title', 'alt', 'content', 'data-station-code', 'placeholder'];
  const copy = [
    ...Array.from(document.querySelectorAll('[data-en]'), element => ({
      element, property: 'textContent', vi: element.textContent, en: element.dataset.en
    })),
    ...Array.from(document.querySelectorAll('[data-en-html]'), element => ({
      element, property: 'innerHTML', vi: element.innerHTML, en: element.dataset.enHtml
    })),
    ...localizedAttributes.flatMap(attribute =>
      Array.from(document.querySelectorAll(`[data-en-${attribute}]`), element => ({
        element, attribute, vi: element.getAttribute(attribute), en: element.getAttribute(`data-en-${attribute}`)
      }))
    )
  ];
  const switches = document.querySelectorAll('[data-language-switch]');
  const pageLinks = Array.from(document.querySelectorAll('a[href]')).filter(link =>
    /^(?:\.\.?\/|modules\/)?(?:index|module[1-4])\.html(?:[?#]|$)/.test(link.getAttribute('href'))
  );

  function initialLanguage() {
    const requested = new URLSearchParams(location.search).get('lang');
    if (requested === 'en' || requested === 'vi') return requested;
    try {
      return localStorage.getItem(key) === 'en' ? 'en' : 'vi';
    } catch {
      return 'vi';
    }
  }

  const text = (vi, en) => root.lang === 'en' ? en : vi;
  const formatNumber = (value, digits = 2) => {
    const number = Number(value).toFixed(digits);
    return text(number.replace('.', ','), number);
  };

  function applyLanguage(language, persist = false) {
    root.lang = language;
    for (const entry of copy) {
      const value = entry[language];
      if (entry.attribute) entry.element.setAttribute(entry.attribute, value);
      else entry.element[entry.property] = value;
    }
    switches.forEach(button => {
      button.hidden = false;
      button.textContent = text('EN', 'VI');
      button.lang = text('en', 'vi');
      const label = text('Switch to English', 'Chuyển sang tiếng Việt');
      button.setAttribute('aria-label', label);
      button.title = label;
    });
    pageLinks.forEach(link => {
      const url = new URL(link.href);
      url.searchParams.set('lang', language);
      const path = link.getAttribute('href').split(/[?#]/)[0];
      link.setAttribute('href', path + url.search + url.hash);
    });

    if (persist) {
      try { localStorage.setItem(key, language); } catch {}
      const url = new URL(location.href);
      url.searchParams.set('lang', language);
      try { history.replaceState(history.state, '', url); } catch {}
    }
    document.dispatchEvent(new Event('site-language-change'));
  }

  switches.forEach(button => button.addEventListener('click', () => {
    applyLanguage(text('en', 'vi'), true);
  }));
  applyLanguage(initialLanguage());

  return { text, formatNumber };
})();
