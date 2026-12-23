/*
 * Títulos das colunas sempre visíveis nas tabelas longas (v2.30.0).
 *
 * Uma tabela que caiba na largura acompanha o scroll da página, com os títulos presos por baixo do cabeçalho da app.
 * As mais largas do que o ecrã (matrizes, telemóvel) passam a ter scroll próprio nos dois sentidos, porque um elemento
 * com scroll horizontal não deixa fixar os títulos na página. As três tabelas das Escalas têm a sua própria solução
 * (.duty-sticky, em js/views/escalas.js), por causa da barra do mês.
 */
(function (global) {
  'use strict';

  var App = (global.App = global.App || {});
  var WRAPS = ['.table-wrap', '.gantt-wrap', '.summary-matrix-wrap', '.week-table-wrap']
    .map(function (s) { return s + ':not(.duty-sticky)'; }).join(',');
  var MIN_HEIGHT = 320; // abaixo disto a tabela vê-se inteira e fica como está
  var MODES = ['th-sticky', 'th-page', 'th-box'];

  function wrapsIn(root) {
    return Array.prototype.filter.call(root.querySelectorAll(WRAPS), function (w) {
      return w.firstElementChild && w.firstElementChild.tHead;
    });
  }

  function height(el) { return el ? el.getBoundingClientRect().height : 0; }

  function layoutWrap(wrap, top) {
    var table = wrap.firstElementChild;
    var left = wrap.scrollLeft;
    var scrolled = wrap.scrollTop;
    MODES.forEach(function (c) { wrap.classList.remove(c); });
    if (!wrap.clientWidth) return; // escondida
    if (!height(table.tHead)) return; // em cartões, no telemóvel (js/lists.js)
    var ownScroll = global.getComputedStyle(wrap).maxHeight !== 'none';
    if (!ownScroll && table.offsetHeight < MIN_HEIGHT) { wrap.scrollLeft = left; return; }
    var fits = wrap.scrollWidth <= wrap.clientWidth;
    wrap.classList.add('th-sticky');
    if (!ownScroll) wrap.classList.add(fits ? 'th-page' : 'th-box');
    wrap.style.setProperty('--th-top', top + 'px');
    // Cabeçalhos com mais de uma linha: cada linha fica presa por baixo da anterior.
    var offset = 0;
    Array.prototype.forEach.call(table.tHead.rows, function (row) {
      row.style.setProperty('--th-row', offset + 'px');
      offset += height(row);
    });
    wrap.scrollLeft = left;
    wrap.scrollTop = scrolled;
  }

  function layout() {
    var main = document.getElementById('main-content');
    var modal = document.getElementById('modal-root');
    if (main) {
      var top = Math.floor(height(document.querySelector('.topbar')) + height(main.querySelector('.duty-bar.pinned')));
      main.style.setProperty('--th-top', top + 'px');
      wrapsIn(main).forEach(function (w) { layoutWrap(w, top); });
    }
    if (modal) wrapsIn(modal).forEach(function (w) {
      // O browser prende os títulos abaixo da margem interior da janela; sem este desconto, as linhas viam-se por cima deles.
      var body = w.closest('.modal-body');
      layoutWrap(w, body ? -parseFloat(global.getComputedStyle(body).paddingTop) : 0);
    });
  }

  // Ao redesenhar o ecrã (recolher um grupo, gravar uma ausência), a mesma tabela volta à posição em que estava.
  function keyOf(wrap) { return wrap.className.replace(/\s*\bth-\w+/g, '') + '|' + wrap.firstElementChild.tHead.textContent; }

  function capture(root) {
    var saved = {};
    wrapsIn(root).forEach(function (w) {
      if (w.scrollTop || w.scrollLeft) saved[keyOf(w)] = { top: w.scrollTop, left: w.scrollLeft };
    });
    return saved;
  }

  function restore(root, saved) {
    layout();
    wrapsIn(root).forEach(function (w) {
      var pos = saved[keyOf(w)];
      if (pos) { w.scrollTop = pos.top; w.scrollLeft = pos.left; }
    });
  }

  function init() {
    var pending = false;
    var schedule = function () {
      if (pending) return;
      pending = true;
      global.requestAnimationFrame(function () { pending = false; layout(); });
    };
    // Também quando um separador escondido passa a visível (muda a classe ou o estilo, não o conteúdo).
    var obs = new global.MutationObserver(function (records) {
      if (records.some(function (r) { return r.type === 'childList' || !r.target.closest(WRAPS); })) schedule();
    });
    ['main-content', 'modal-root'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'open'] });
    });
    global.addEventListener('resize', schedule);
    // A altura do cabeçalho muda com o tipo de letra e com o nome do utilizador.
    var topbar = document.querySelector('.topbar');
    if (topbar && typeof global.ResizeObserver === 'function') new global.ResizeObserver(schedule).observe(topbar);
    schedule();
  }

  App.StickyHead = { layout: layout, capture: capture, restore: restore };

  if (typeof document !== 'undefined' && document.addEventListener && typeof global.MutationObserver === 'function') {
    document.addEventListener('DOMContentLoaded', init);
  }
})(window);
