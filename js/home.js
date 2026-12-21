/* Home page: the headline numbers under the hero. */
(function () {
  'use strict';
  const { PLACEHOLDERS, formatNumber, loadBooks } = window.Sobejano;
  const books = loadBooks();

  // Estimated years are left out, so the oldest year shown is one printed in a book.
  const datedYears = books.filter((b) => !b.e && b.yearNumber).map((b) => b.yearNumber);
  const authorCount = new Set(books.filter((b) => !PLACEHOLDERS.has(b.c)).map((b) => b.k)).size;

  const stats = [
    [formatNumber(books.length), 'titles in the catalog'],
    [String(Math.min(...datedYears)), 'oldest printing on the shelves'],
    [formatNumber(Math.floor(authorCount / 100) * 100) + '+', 'authors and editors'],
    ['206', 'room number at Casa Hispánica'],
  ];

  const box = document.getElementById('stats');
  stats.forEach(([value, label]) => {
    const item = document.createElement('div');
    const number = document.createElement('b');
    const caption = document.createElement('span');
    number.textContent = value;
    caption.textContent = label;
    item.append(number, caption);
    box.append(item);
  });
})();
