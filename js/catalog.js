/* Catalog page: search, period filter, sorting and paging.
   The search and sort are kept in the address (catalog.html?q=lorca&sort=oldest),
   so a search can be bookmarked or shared. */
(function () {
  'use strict';
  const { PLACEHOLDERS, fold, escapeHtml, formatNumber, loadBooks } = window.Sobejano;

  const PAGE_SIZE = 50;
  const books = loadBooks();

  const PERIODS = [
    { label: 'All years', test: () => true },
    { label: 'Before 1900', test: (y) => y !== null && y < 1900 },
    { label: '1900 to 1939', test: (y) => y >= 1900 && y < 1940 },
    { label: '1940 to 1969', test: (y) => y >= 1940 && y < 1970 },
    { label: '1970 to 1999', test: (y) => y >= 1970 && y < 2000 },
    { label: '2000 and later', test: (y) => y >= 2000 },
    { label: 'No date', test: (y) => y === null },
  ];

  const SORTS = {
    title: (a, b) => a.index - b.index, // data/books.js is already in title order
    author: (a, b) => a.k.localeCompare(b.k) || a.index - b.index,
    oldest: (a, b) => (a.yearNumber ?? 9999) - (b.yearNumber ?? 9999) || a.index - b.index,
    newest: (a, b) => (b.yearNumber ?? -1) - (a.yearNumber ?? -1) || a.index - b.index,
  };

  const el = {
    intro: document.getElementById('catintro'),
    query: document.getElementById('q'),
    sort: document.getElementById('sort'),
    form: document.querySelector('form.controls'),
    chips: document.getElementById('chips'),
    count: document.getElementById('count'),
    rows: document.getElementById('rows'),
    empty: document.getElementById('empty'),
    pager: document.getElementById('pager'),
    heading: document.querySelector('.cathead h1'),
  };

  const params = new URLSearchParams(location.search);
  const state = {
    query: params.get('q') || '',
    sort: SORTS[params.get('sort')] ? params.get('sort') : 'title',
    period: 0,
    page: 1,
  };

  el.intro.textContent = `All ${formatNumber(books.length)} titles in the Biblioteca Gonzalo Sobejano. Search ignores accents, so "Galdos" also finds "Galdós".`;
  el.query.value = state.query;
  el.sort.value = state.sort;
  el.chips.innerHTML = PERIODS.map((p, i) => `<button type="button" data-period="${i}">${p.label}</button>`).join('');

  // Wraps each search term found in the text in <mark>.
  function highlight(text, terms) {
    const safe = escapeHtml(text);
    const folded = fold(text);
    if (!terms.length || folded.length !== text.length) return safe;
    const hits = [];
    terms.forEach((term) => {
      for (let at = folded.indexOf(term); at > -1; at = folded.indexOf(term, at + term.length)) hits.push([at, at + term.length]);
    });
    if (!hits.length) return safe;
    hits.sort((a, b) => a[0] - b[0]);
    let html = '';
    let pos = 0;
    hits.forEach(([start, end]) => {
      if (start < pos) return;
      html += escapeHtml(text.slice(pos, start)) + '<mark>' + escapeHtml(text.slice(start, end)) + '</mark>';
      pos = end;
    });
    return html + escapeHtml(text.slice(pos));
  }

  function cell(value, className, terms) {
    if (PLACEHOLDERS.has(value)) return `<td class="${className} muted">${escapeHtml(value)}</td>`;
    return `<td class="${className}">${highlight(value, terms)}</td>`;
  }

  function rowHtml(book, terms) {
    const estimate = book.e ? '<span class="est" title="Estimated year">est.</span>' : '';
    const year = PLACEHOLDERS.has(book.y)
      ? `<td class="y muted">${escapeHtml(book.y)}</td>`
      : `<td class="y">${highlight(book.y, terms)}${estimate}</td>`;
    return `<tr><td class="t">${highlight(book.t, terms)}</td>${cell(book.c, 'a', terms)}${cell(book.p, 'p', terms)}${year}</tr>`;
  }

  function pagerHtml(pages) {
    if (pages < 2) return '';
    const shown = [...new Set([1, state.page - 1, state.page, state.page + 1, pages])]
      .filter((n) => n >= 1 && n <= pages)
      .sort((a, b) => a - b);
    let html = `<button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>Previous</button>`;
    let last = 0;
    shown.forEach((n) => {
      if (n - last > 1) html += '<span class="gap">…</span>';
      html += `<button type="button" data-page="${n}" aria-label="Page ${n}" ${n === state.page ? 'aria-current="page"' : ''}>${n}</button>`;
      last = n;
    });
    return html + `<button type="button" data-page="${state.page + 1}" ${state.page === pages ? 'disabled' : ''}>Next</button>`;
  }

  function render() {
    const terms = fold(state.query.trim()).split(/\s+/).filter(Boolean);
    const matches = books
      .filter((b) => PERIODS[state.period].test(b.yearNumber) && terms.every((t) => b.searchText.includes(t)))
      .sort(SORTS[state.sort]);

    const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const first = (state.page - 1) * PAGE_SIZE;
    const pageBooks = matches.slice(first, first + PAGE_SIZE);

    el.rows.innerHTML = pageBooks.map((b) => rowHtml(b, terms)).join('');
    el.empty.hidden = matches.length > 0;
    el.count.textContent = matches.length
      ? `Showing ${formatNumber(first + 1)} to ${formatNumber(first + pageBooks.length)} of ${formatNumber(matches.length)} ${matches.length === 1 ? 'title' : 'titles'}`
      : 'No titles found';
    el.chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.period) === state.period)));
    el.pager.innerHTML = pagerHtml(pages);
  }

  function updateAddress() {
    const next = new URLSearchParams();
    if (state.query.trim()) next.set('q', state.query.trim());
    if (state.sort !== 'title') next.set('sort', state.sort);
    const search = next.toString();
    history.replaceState(null, '', search ? `?${search}` : location.pathname);
  }

  el.form.addEventListener('submit', (event) => event.preventDefault());
  el.query.addEventListener('input', () => {
    state.query = el.query.value;
    state.page = 1;
    render();
    updateAddress();
  });
  el.sort.addEventListener('change', () => {
    state.sort = el.sort.value;
    state.page = 1;
    render();
    updateAddress();
  });
  el.chips.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-period]');
    if (!button) return;
    state.period = Number(button.dataset.period);
    state.page = 1;
    render();
  });
  el.pager.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-page]');
    if (!button || button.disabled) return;
    state.page = Number(button.dataset.page);
    render();
    el.heading.scrollIntoView();
  });

  render();
})();
