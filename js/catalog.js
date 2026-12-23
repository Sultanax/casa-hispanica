/* Catalog page: search, the sort and filter panel, and paging.
   The current search, sort and year range are kept in the address
   (catalog.html?q=lorca&sort=oldest&from=1900&to=1950), so a search can be bookmarked or shared. */
(function () {
  'use strict';
  const { PLACEHOLDERS, fold, escapeHtml, formatNumber, loadBooks } = window.Sobejano;

  const PAGE_SIZE = 50;
  const BIN = 10; // years per histogram bar
  const books = loadBooks();

  const SORTS = {
    title: { label: 'Title, A to Z', compare: (a, b) => a.index - b.index }, // data/books.js is already in title order
    author: { label: 'Author, A to Z', compare: (a, b) => a.k.localeCompare(b.k) || a.index - b.index },
    oldest: { label: 'Year, oldest first', compare: (a, b) => (a.yearNumber ?? 9999) - (b.yearNumber ?? 9999) || a.index - b.index },
    newest: { label: 'Year, newest first', compare: (a, b) => (b.yearNumber ?? -1) - (a.yearNumber ?? -1) || a.index - b.index },
  };

  // The slider runs over the years the catalog covers. A handful of very early books would leave most of the
  // histogram empty, so the slider starts at 1830 and its lowest position also includes anything older.
  const years = books.map((b) => b.yearNumber).filter((y) => y !== null);
  const MIN = Math.max(Math.floor(Math.min(...years) / BIN) * BIN, 1830);
  const MAX = Math.max(...years);
  const BINS = Math.floor((MAX - MIN) / BIN) + 1;

  const $ = (id) => document.getElementById(id);
  const el = {
    query: $('q'), form: document.querySelector('form.controls'),
    open: $('openFilters'), badge: $('filterBadge'), active: $('activeFilters'),
    dialog: $('filters'), histogram: $('histogram'), fromRange: $('fromRange'), toRange: $('toRange'),
    fromYear: $('fromYear'), toYear: $('toYear'), rangeCount: $('rangeCount'), noDate: $('noDate'),
    clear: $('clearFilters'), show: $('showResults'),
    count: $('count'), rows: $('rows'), empty: $('empty'), pager: $('pager'), heading: document.querySelector('.cathead h1'),
  };

  const params = new URLSearchParams(location.search);
  const clampYear = (value, fallback) => {
    const n = parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(MAX, Math.max(MIN, n)) : fallback;
  };
  const state = {
    query: params.get('q') || '',
    sort: SORTS[params.get('sort')] ? params.get('sort') : 'title',
    from: clampYear(params.get('from'), MIN),
    to: clampYear(params.get('to'), MAX),
    noDate: params.get('nodate') !== '0',
    page: 1,
  };
  if (state.from > state.to) [state.from, state.to] = [state.to, state.from];

  const yearLabel = (y) => (y === MIN ? `${MIN} or earlier` : String(y));

  function inYearRange(book) {
    if (book.yearNumber === null) return state.noDate;
    const lowOk = state.from === MIN || book.yearNumber >= state.from;
    return lowOk && book.yearNumber <= state.to;
  }

  function matchesQuery(book, terms) {
    return terms.every((t) => book.searchText.includes(t));
  }

  // ---------- results table ----------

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

  // ---------- sort and filter panel ----------

  function drawPanel(queryMatches) {
    // Bars count the books that match the current search, so the histogram shows what the year range will return.
    const counts = new Array(BINS).fill(0);
    queryMatches.forEach((b) => {
      if (b.yearNumber === null) return;
      counts[Math.min(BINS - 1, Math.max(0, Math.floor((b.yearNumber - MIN) / BIN)))] += 1;
    });
    const peak = Math.max(1, ...counts);
    el.histogram.innerHTML = counts.map((n, i) => {
      const start = MIN + i * BIN;
      const on = start + BIN - 1 >= state.from && start <= state.to;
      return `<span class="${on ? 'on' : ''}" style="height:${Math.max(2, (n / peak) * 100)}%" title="${start}s: ${n}"></span>`;
    }).join('');

    el.fromRange.value = state.from;
    el.toRange.value = state.to;
    el.fromYear.value = state.from;
    el.toYear.value = state.to;
    el.noDate.checked = state.noDate;
    el.dialog.querySelectorAll('input[name=sort]').forEach((r) => { r.checked = r.value === state.sort; });

    const inRange = queryMatches.filter(inYearRange).length;
    el.rangeCount.textContent = `${formatNumber(inRange)} ${inRange === 1 ? 'book' : 'books'} from ${yearLabel(state.from)} to ${state.to}${state.noDate ? ', plus books with no date' : ''}`;
    el.show.textContent = `Show ${formatNumber(inRange)} ${inRange === 1 ? 'book' : 'books'}`;
  }

  function drawActive() {
    const tags = [];
    if (state.sort !== 'title') tags.push(['sort', `Sorted by ${SORTS[state.sort].label.toLowerCase()}`]);
    if (state.from > MIN || state.to < MAX) tags.push(['years', `${yearLabel(state.from)} to ${state.to}`]);
    if (!state.noDate) tags.push(['nodate', 'Dated books only']);
    el.badge.hidden = !tags.length;
    el.badge.textContent = tags.length;
    el.active.hidden = !tags.length;
    el.active.innerHTML = tags.map(([key, label]) =>
      `<button type="button" class="tag" data-remove="${key}" aria-label="Remove: ${escapeHtml(label)}">${escapeHtml(label)} <span aria-hidden="true">✕</span></button>`).join('')
      + (tags.length > 1 ? '<button type="button" class="link-btn" data-remove="all">Clear all</button>' : '');
  }

  // ---------- drawing and the address ----------

  function render() {
    const terms = fold(state.query.trim()).split(/\s+/).filter(Boolean);
    const queryMatches = books.filter((b) => matchesQuery(b, terms));
    const matches = queryMatches.filter(inYearRange).sort(SORTS[state.sort].compare);

    const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const first = (state.page - 1) * PAGE_SIZE;
    const pageBooks = matches.slice(first, first + PAGE_SIZE);

    el.rows.innerHTML = pageBooks.map((b) => rowHtml(b, terms)).join('');
    el.empty.hidden = matches.length > 0;
    el.count.textContent = matches.length
      ? `Showing ${formatNumber(first + 1)} to ${formatNumber(first + pageBooks.length)} of ${formatNumber(matches.length)} ${matches.length === 1 ? 'title' : 'titles'}`
      : 'No titles found';
    el.pager.innerHTML = pagerHtml(pages);
    drawPanel(queryMatches);
    drawActive();
    updateAddress();
  }

  function updateAddress() {
    const next = new URLSearchParams();
    if (state.query.trim()) next.set('q', state.query.trim());
    if (state.sort !== 'title') next.set('sort', state.sort);
    if (state.from > MIN) next.set('from', state.from);
    if (state.to < MAX) next.set('to', state.to);
    if (!state.noDate) next.set('nodate', '0');
    const search = next.toString();
    history.replaceState(null, '', search ? `?${search}` : location.pathname);
  }

  function change(updates) {
    Object.assign(state, updates, { page: 1 });
    render();
  }

  // ---------- events ----------

  el.query.value = state.query;
  [el.fromRange, el.toRange].forEach((r) => { r.min = MIN; r.max = MAX; r.step = 1; });
  [el.fromYear, el.toYear].forEach((n) => { n.min = MIN; n.max = MAX; });

  el.form.addEventListener('submit', (event) => event.preventDefault());
  el.query.addEventListener('input', () => change({ query: el.query.value }));

  el.open.addEventListener('click', () => el.dialog.showModal());
  el.dialog.addEventListener('click', (event) => { if (event.target === el.dialog) el.dialog.close(); }); // click on the backdrop
  el.dialog.addEventListener('close', () => el.heading.scrollIntoView());

  el.dialog.addEventListener('change', (event) => {
    if (event.target.name === 'sort') change({ sort: event.target.value });
  });
  el.fromRange.addEventListener('input', () => change({ from: Math.min(Number(el.fromRange.value), state.to) }));
  el.toRange.addEventListener('input', () => change({ to: Math.max(Number(el.toRange.value), state.from) }));
  el.fromYear.addEventListener('change', () => change({ from: Math.min(clampYear(el.fromYear.value, MIN), state.to) }));
  el.toYear.addEventListener('change', () => change({ to: Math.max(clampYear(el.toYear.value, MAX), state.from) }));
  el.noDate.addEventListener('change', () => change({ noDate: el.noDate.checked }));
  el.clear.addEventListener('click', () => change({ sort: 'title', from: MIN, to: MAX, noDate: true }));

  el.active.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-remove]');
    if (!button) return;
    const key = button.dataset.remove;
    if (key === 'sort' || key === 'all') state.sort = 'title';
    if (key === 'years' || key === 'all') { state.from = MIN; state.to = MAX; }
    if (key === 'nodate' || key === 'all') state.noDate = true;
    change({});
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
