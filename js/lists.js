/*
 * Listas longas (v3.1.0): divisão em páginas e, no telemóvel, cartões em vez de tabelas.
 *
 * Páginas: a vista pede a sua parte com App.Pager.slice(...) e junta o rodapé devolvido; as exportações usam sempre a lista completa.
 * Cartões: as tabelas com a classe «cards» mostram, em ecrãs estreitos, cada linha como um cartão com o título de cada coluna.
 * Ficam de fora as matrizes, os calendários e a escala do mês, que só se lêem em grelha.
 */
(function (global) {
  'use strict';

  var App = (global.App = global.App || {});
  var SIZE = 50;
  var pages = {}; // { lista: { page, sig } }

  // «sig» descreve os filtros e a ordenação: se mudar, volta-se à primeira página.
  // «more»: { total, button } quando ainda há registos por ler na base de dados.
  function slice(key, items, sig, size, more) {
    size = size || SIZE;
    var st = pages[key];
    if (!st || st.sig !== sig) st = pages[key] = { page: 1, sig: sig };
    var last = Math.max(1, Math.ceil(items.length / size));
    st.page = Math.min(Math.max(1, st.page), last);
    var from = (st.page - 1) * size;
    var html = '';
    if (items.length > size || more) {
      var btn = function (page, label, aria, off) {
        return '<button type="button" class="btn btn-secondary btn-sm" data-pager="' + key + '" data-pager-page="' + page + '" aria-label="' + aria + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
      };
      html = '<nav class="pager no-print" aria-label="Páginas da lista">' +
        '<span>' + (items.length ? (from + 1) + ' a ' + Math.min(items.length, from + size) + ' de ' + (more ? more.total : items.length) : '0') + '</span>' +
        (last > 1 ? btn(1, '«', 'Primeira página', st.page === 1) + btn(st.page - 1, '‹ Anterior', 'Página anterior', st.page === 1) +
          '<span>Página ' + st.page + ' de ' + last + '</span>' +
          btn(st.page + 1, 'Seguinte ›', 'Página seguinte', st.page === last) + btn(last, '»', 'Última página', st.page === last) : '') +
        (more ? more.button : '') + '</nav>';
    }
    return { items: items.slice(from, from + size), html: html };
  }

  function goTo(key, page) { if (pages[key]) pages[key].page = page; }

  function headText(th) { return th.textContent.replace(/[▲▼⇅]/g, '').trim(); }

  // Copia o título de cada coluna para as células e cria a caixa de ordenação (os títulos não se vêem nos cartões).
  function label(root) {
    root.querySelectorAll('table.cards').forEach(function (table) {
      if (!table.tHead || table.tHead.rows.length !== 1) return;
      var ths = Array.prototype.slice.call(table.tHead.rows[0].cells);
      var titles = ths.map(headText);
      Array.prototype.forEach.call(table.tBodies, function (body) {
        Array.prototype.forEach.call(body.rows, function (row) {
          if (row.cells.length !== titles.length) return;
          titles.forEach(function (t, i) { if (row.cells[i].getAttribute('data-label') !== t) row.cells[i].setAttribute('data-label', t); });
        });
      });
      var wrap = table.parentNode;
      if (!ths.some(function (th) { return th.classList.contains('sortable'); }) || wrap.previousElementSibling && wrap.previousElementSibling.classList.contains('cards-sort')) return;
      var active = ths.findIndex(function (th) { return /ending$/.test(th.getAttribute('aria-sort') || ''); });
      var box = document.createElement('div');
      box.className = 'cards-sort no-print';
      box.innerHTML = '<label>Ordenar por <select class="input-select" data-ms-skip>' + ths.map(function (th, i) {
        return th.classList.contains('sortable') ? '<option value="' + i + '"' + (i === active ? ' selected' : '') + '>' + App.escapeHtml(titles[i]) + '</option>' : '';
      }).join('') + '</select></label><button type="button" class="btn btn-secondary btn-sm" aria-label="Inverter a ordem">⇅</button>';
      wrap.parentNode.insertBefore(box, wrap);
      var sel = box.querySelector('select');
      sel.addEventListener('change', function () { ths[Number(sel.value)].click(); });
      box.querySelector('button').addEventListener('click', function () { ths[Number(sel.value)].click(); });
    });
  }

  App.Pager = { slice: slice, goTo: goTo };
  App.Cards = { label: label };

  if (typeof document === 'undefined' || !document.addEventListener || typeof global.MutationObserver !== 'function') return;
  document.addEventListener('DOMContentLoaded', function () {
    ['main-content', 'modal-root'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      new global.MutationObserver(function () { label(el); }).observe(el, { childList: true, subtree: true });
      label(el);
    });
  });
})(window);
