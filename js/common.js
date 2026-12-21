/* Helpers shared by the home page and the catalog.
   The book list itself comes from data/books.js as window.SOBEJANO_BOOKS. */
(function () {
  'use strict';

  const PLACEHOLDERS = new Set(['Author unknown', 'Various authors', 'Publisher unknown', 'Date unknown', 'Various years']);

  // Lowercase and strip accents, so "galdos" matches "Galdós".
  function fold(text) {
    return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function formatNumber(n) {
    return n.toLocaleString('en-US');
  }

  // Adds the fields the pages search and sort on: position, folded text and first year as a number.
  function loadBooks() {
    return (window.SOBEJANO_BOOKS || []).map((book, index) => {
      const year = /^\d{4}/.exec(book.y);
      return Object.assign({}, book, {
        index,
        searchText: fold([book.t, book.c, book.p, book.y].join(' ')),
        yearNumber: year ? Number(year[0]) : null,
      });
    });
  }

  window.Sobejano = { PLACEHOLDERS, fold, escapeHtml, formatNumber, loadBooks };
})();
