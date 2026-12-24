/*
 * Manuais de utilização: apresentação dentro da app (Acerca › Manual) e
 * documento de impressão usado para gerar os PDF (manuais/print.html).
 * O conteúdo está em js/manual-content.js (fonte única).
 */
(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var KIND_KEY = 'gpmi_manual_kind_v1';
  var AUD = {
    todos: { label: 'Todos', cls: 'mn-aud-todos' },
    gestao: { label: 'Gestão', cls: 'mn-aud-gestao', title: 'Administradores, Coordenadores de Área e Gestores de Sector' },
    admin: { label: 'Administradores', cls: 'mn-aud-admin' }
  };

  var ICONS = {
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>',
    check: '<path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line>',
    grid: '<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect>',
    cap: '<path d="M22 10L12 5 2 10l10 5 10-5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path>',
    tip: '<path d="M9 18h6"></path><path d="M10 22h4"></path><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"></path>',
    note: '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8" stroke-linecap="round" stroke-width="2.6"></line>',
    warn: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17" stroke-linecap="round" stroke-width="2.6"></line>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>',
    search: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
    chevron: '<polyline points="6 9 12 15 18 9"></polyline>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line>',
    laptop: '<rect x="4" y="4" width="16" height="11" rx="1.5"></rect><path d="M2 19h20l-1.5-4h-17z"></path>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"></rect><line x1="11" y1="18" x2="13" y2="18"></line>',
    tablet: '<rect x="4" y="2" width="16" height="20" rx="2.5"></rect><line x1="11" y1="18" x2="13" y2="18"></line>'
  };

  function icon(name, size) {
    var s = size || 18;
    return '<svg class="mn-ico" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // **negrito**, [[elemento da interface]], {{tecla}}; links http(s) clicáveis.
  function inline(text) {
    var h = esc(text);
    h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/\[\[(.+?)\]\]/g, '<span class="mn-ui">$1</span>');
    h = h.replace(/\{\{(.+?)\}\}/g, '<kbd class="mn-kbd">$1</kbd>');
    h = h.replace(/(https?:\/\/[^\s<)]+[^\s<.,;:)])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
    return h;
  }

  function plain(text) {
    return String(text || '').replace(/\*\*|\[\[|\]\]|\{\{|\}\}/g, '');
  }

  function getContent() {
    return App.ManualContent || { manuals: {}, order: [] };
  }

  function getManual(kind) {
    var c = getContent();
    return c.manuals[kind] || c.manuals[c.order[0]];
  }

  function imgSrc(src, base) {
    return (base != null ? base : (getContent().imgBase || 'manuais/img/')) + src;
  }

  function renderBlock(b, opts) {
    opts = opts || {};
    switch (b.t) {
      case 'p':
        return '<p>' + inline(b.x) + '</p>';
      case 'steps':
        return '<ol class="mn-steps">' + b.items.map(function (i) { return '<li><span>' + inline(i) + '</span></li>'; }).join('') + '</ol>';
      case 'list':
        return '<ul class="mn-list' + (b.cls ? ' mn-' + b.cls : '') + '">' + b.items.map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</ul>';
      case 'tip':
      case 'note':
      case 'warn':
        var ttl = b.title || (b.t === 'tip' ? 'Dica' : (b.t === 'warn' ? 'Atenção' : 'Nota'));
        return '<div class="mn-callout mn-' + b.t + '">' + icon(b.t, 18) + '<div><strong>' + esc(ttl) + '</strong> ' + inline(b.x) + '</div></div>';
      case 'fig':
        return '<figure class="mn-fig' + (b.w === 'sm' ? ' mn-fig-sm' : '') + '">' +
          '<img src="' + esc(imgSrc(b.src, opts.imgBase)) + '" alt="' + esc(b.cap || '') + '" loading="lazy" data-mn-zoom="1">' +
          (b.cap ? '<figcaption>' + inline(b.cap) + '</figcaption>' : '') + '</figure>';
      case 'table':
        return '<div class="mn-table-wrap"><table class="mn-table' + (b.cls ? ' mn-table-' + b.cls : '') + '"><thead><tr>' +
          b.head.map(function (h) { return '<th>' + inline(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          b.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table></div>';
      case 'platform':
        return '<div class="mn-platform"><div class="mn-platform-head"><span class="mn-card-ico">' + icon(b.icon || 'monitor', 20) + '</span>' +
          '<span><strong>' + esc(b.title) + '</strong>' + (b.sub ? '<span>' + esc(b.sub) + '</span>' : '') + '</span></div>' +
          '<ol class="mn-steps">' + b.steps.map(function (i) { return '<li><span>' + inline(i) + '</span></li>'; }).join('') + '</ol></div>';
      case 'platforms':
        return '<div class="mn-platforms">' + b.items.map(function (p) { return renderBlock(p, opts); }).join('') + '</div>';
      case 'qr':
        return '<div class="mn-qr"><img src="' + esc(imgSrc(b.src, opts.imgBase)) + '" alt="Código QR do endereço da app">' +
          '<div><a class="mn-qr-url" href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">' + esc(b.url.replace(/^https:\/\//, '').replace(/\/$/, '')) + '</a>' +
          (b.x ? '<span>' + inline(b.x) + '</span>' : '') + '</div></div>';
      case 'cards':
        return '<div class="mn-cards">' + b.items.map(function (c) {
          return '<div class="mn-card"><div class="mn-card-ico">' + icon(c.icon || 'note', 20) + '</div><div><strong>' + inline(c.title) + '</strong><span>' + inline(c.x) + '</span></div></div>';
        }).join('') + '</div>';
      default:
        return '';
    }
  }

  function renderBlocks(blocks, opts) {
    return (blocks || []).map(function (b) { return renderBlock(b, opts); }).join('');
  }

  function audBadge(aud) {
    var a = AUD[aud];
    if (!a || aud === 'todos') return '';
    return '<span class="mn-aud ' + a.cls + '"' + (a.title ? ' title="' + esc(a.title) + '"' : '') + '>' + esc(a.label) + '</span>';
  }

  // Texto pesquisável de uma secção (sem marcação)
  function sectionText(ch, sec) {
    var parts = [ch.title, sec.title];
    (sec.blocks || []).forEach(function (b) {
      if (b.x) parts.push(b.x);
      if (b.title) parts.push(b.title);
      if (b.cap) parts.push(b.cap);
      if (b.url) parts.push(b.url);
      if (b.steps) parts.push(b.sub || '', b.steps.join(' '));
      (b.items || []).forEach(function (i) {
        if (typeof i === 'string') parts.push(i);
        else parts.push(i.title || '', i.x || '', i.sub || '', (i.steps || []).join(' '));
      });
      if (b.head) parts.push(b.head.join(' '));
      (b.rows || []).forEach(function (r) { parts.push(r.join(' ')); });
    });
    return plain(parts.join(' '));
  }

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function countMatches(manual, terms) {
    if (!terms.length) return 0;
    var n = 0;
    manual.chapters.forEach(function (ch) {
      ch.sections.forEach(function (sec) {
        var t = norm(sectionText(ch, sec));
        if (terms.every(function (q) { return t.indexOf(q) >= 0; })) n++;
      });
    });
    return n;
  }

  // ------------------------------------------------------------------ App
  var ui = { kind: null, query: '' };

  function currentKind() {
    if (!ui.kind) {
      try { ui.kind = global.localStorage.getItem(KIND_KEY) || 'resumido'; } catch (e) { ui.kind = 'resumido'; }
    }
    if (!getContent().manuals[ui.kind]) ui.kind = getContent().order[0] || 'resumido';
    return ui.kind;
  }

  function pdfHref(m) {
    return 'manuais/' + m.file;
  }

  function renderHtml() {
    var c = getContent();
    var kind = currentKind();
    var m = getManual(kind);
    if (!m) return '<div class="banner banner-warn">Manual indisponível.</div>';
    var ver = (App.CONFIG && App.CONFIG.APP_VERSION) ? 'v' + App.CONFIG.APP_VERSION : '';

    var tabs = c.order.map(function (k) {
      var mm = c.manuals[k];
      return '<button type="button" class="segmented-btn' + (k === kind ? ' active' : '') + '" data-mn-kind="' + esc(k) + '">' + esc(mm.title) + '</button>';
    }).join('');

    var downloads = c.order.map(function (k) {
      var mm = c.manuals[k];
      return '<a class="btn btn-secondary btn-sm mn-dl" href="' + esc(pdfHref(mm)) + '" download="' + esc(mm.file) + '" data-mn-download="' + esc(k) + '">' + icon('download', 15) + ' ' + esc(mm.title) + ' (PDF)</a>';
    }).join('');

    var lastPart = null;
    var toc = m.chapters.map(function (ch) {
      var partHtml = '';
      if (ch.part && ch.part !== lastPart) { lastPart = ch.part; partHtml = '<div class="mn-toc-part">' + esc(ch.part) + '</div>'; }
      return partHtml + '<a href="#" class="mn-toc-item" data-mn-goto="' + esc(ch.id) + '"><span class="mn-toc-n">' + esc(ch.n) + '</span><span>' + esc(ch.title) + '</span></a>';
    }).join('');

    lastPart = null;
    var chapters = m.chapters.map(function (ch) {
      var partHtml = '';
      if (ch.part && ch.part !== lastPart) { lastPart = ch.part; partHtml = '<div class="mn-part">' + esc(ch.part) + '</div>'; }
      var secs = ch.sections.map(function (sec) {
        return '<details class="mn-section" id="mn-' + esc(sec.id) + '" data-mn-section="' + esc(sec.id) + '" open>' +
          '<summary><span>' + esc(sec.title) + '</span>' + audBadge(sec.aud) + icon('chevron', 16) + '</summary>' +
          '<div class="mn-section-body">' + renderBlocks(sec.blocks) + '</div></details>';
      }).join('');
      return partHtml + '<details class="mn-chapter" id="mn-' + esc(ch.id) + '" data-mn-chapter="' + esc(ch.id) + '" open>' +
        '<summary><span class="mn-ch-n">' + esc(ch.n) + '</span><span class="mn-ch-titles"><span class="mn-ch-title">' + esc(ch.title) + audBadge(ch.aud) + '</span>' +
        '<span class="mn-ch-lead">' + inline(ch.lead || '') + '</span></span>' + icon('chevron', 20) + '</summary>' +
        '<div class="mn-chapter-body">' + secs + '</div></details>';
    }).join('');

    return (
      '<div class="mn-root" data-mn-kind-current="' + esc(kind) + '">' +
      '  <div class="mn-hero">' +
      '    <img src="assets/logotipo.png" alt="Gestão de Pessoas — Serviço de Medicina Interna" class="mn-hero-logo">' +
      '    <div class="mn-hero-text"><span class="mn-hero-kicker">Manual de Utilização ' + esc(ver) + '</span>' +
      '      <span class="mn-hero-title">' + esc(m.title) + '</span><span class="mn-hero-sub">' + esc(m.subtitle) + '</span></div>' +
      '  </div>' +
      '  <div class="toolbar-card mn-toolbar">' +
      '    <div class="segmented view-tabs" role="tablist" aria-label="Escolher manual">' + tabs + '</div>' +
      '    <label class="mn-search">' + icon('search', 16) +
      '      <input type="search" id="mn-search" placeholder="Pesquisar no manual…" value="' + esc(ui.query) + '" aria-label="Pesquisar no manual" autocomplete="off"></label>' +
      '    <div class="mn-toolbar-actions">' +
      '      <button type="button" class="btn btn-ghost btn-sm" data-mn-all="open">Expandir tudo</button>' +
      '      <button type="button" class="btn btn-ghost btn-sm" data-mn-all="close">Recolher tudo</button>' +
      '    </div>' +
      '    <div class="mn-search-status" id="mn-search-status" aria-live="polite"></div>' +
      '    <div class="mn-downloads">' + downloads + '</div>' +
      '  </div>' +
      '  <div class="mn-layout">' +
      '    <nav class="mn-toc" aria-label="Índice do manual"><div class="mn-toc-title">Índice</div>' + toc + '</nav>' +
      '    <div class="mn-content">' + chapters +
      '      <div class="mn-empty hidden" id="mn-empty"></div>' +
      '      <p class="mn-foot">As imagens deste manual usam dados fictícios.</p>' +
      '    </div>' +
      '  </div>' +
      '</div>'
    );
  }

  // Realce dos termos pesquisados nos nós de texto
  function clearMarks(root) {
    root.querySelectorAll('mark.mn-hit').forEach(function (mk) {
      var t = document.createTextNode(mk.textContent);
      mk.parentNode.replaceChild(t, mk);
    });
    root.normalize();
  }

  function markTerms(el, terms) {
    if (!terms.length) return;
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      if (!node.nodeValue.trim() || (node.parentNode && /^(SCRIPT|STYLE|MARK)$/.test(node.parentNode.nodeName))) return;
      var text = node.nodeValue;
      // Remove os acentos carácter a carácter, guardando a posição original de cada letra
      var map = [];
      var flat = '';
      for (var i = 0; i < text.length; i++) {
        var ch = norm(text[i]);
        for (var j = 0; j < ch.length; j++) { flat += ch[j]; map.push(i); }
      }
      var n = flat;
      var ranges = [];
      terms.forEach(function (q) {
        var from = 0, idx;
        while (q && (idx = n.indexOf(q, from)) >= 0) {
          ranges.push([map[idx], map[idx + q.length - 1] + 1]);
          from = idx + q.length;
        }
      });
      if (!ranges.length) return;
      ranges.sort(function (a, b) { return a[0] - b[0]; });
      var merged = [];
      ranges.forEach(function (r) {
        var last = merged[merged.length - 1];
        if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push(r.slice());
      });
      var frag = document.createDocumentFragment();
      var pos = 0;
      merged.forEach(function (r) {
        if (r[0] > pos) frag.appendChild(document.createTextNode(text.slice(pos, r[0])));
        var mk = document.createElement('mark');
        mk.className = 'mn-hit';
        mk.textContent = text.slice(r[0], r[1]);
        frag.appendChild(mk);
        pos = r[1];
      });
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function applySearch(container) {
    var root = container.querySelector('.mn-root');
    if (!root) return;
    var m = getManual(currentKind());
    var terms = norm(ui.query).split(/\s+/).filter(function (q) { return q.length >= 2; });
    var content = root.querySelector('.mn-content');
    clearMarks(content);
    var status = root.querySelector('#mn-search-status');
    var empty = root.querySelector('#mn-empty');
    var found = 0;
    m.chapters.forEach(function (ch) {
      var chEl = root.querySelector('[data-mn-chapter="' + ch.id + '"]');
      var tocEl = root.querySelector('[data-mn-goto="' + ch.id + '"]');
      var chHits = 0;
      ch.sections.forEach(function (sec) {
        var secEl = root.querySelector('[data-mn-section="' + sec.id + '"]');
        if (!secEl) return;
        var hit = !terms.length || terms.every(function (q) { return norm(sectionText(ch, sec)).indexOf(q) >= 0; });
        secEl.classList.toggle('hidden', !hit);
        if (hit) {
          chHits++;
          if (terms.length) { secEl.open = true; markTerms(secEl, terms); }
        }
      });
      found += terms.length ? chHits : 0;
      if (chEl) {
        chEl.classList.toggle('hidden', !chHits);
        if (terms.length && chHits) { chEl.open = true; markTerms(chEl.querySelector('summary'), terms); }
      }
      if (tocEl) tocEl.classList.toggle('mn-toc-dim', !chHits);
    });
    root.querySelectorAll('.mn-part').forEach(function (p) { p.classList.toggle('hidden', !!terms.length); });
    if (!terms.length) {
      status.textContent = '';
      empty.classList.add('hidden');
      return;
    }
    status.textContent = found ? (found + (found === 1 ? ' secção encontrada' : ' secções encontradas')) : '';
    if (!found) {
      var c = getContent();
      var other = c.order.filter(function (k) { return k !== currentKind(); })[0];
      var otherN = other ? countMatches(c.manuals[other], terms) : 0;
      empty.innerHTML = 'Sem resultados para «' + esc(ui.query) + '» neste manual.' +
        (otherN ? ' <button type="button" class="btn btn-link btn-sm" data-mn-kind="' + esc(other) + '">Ver ' + otherN + ' resultado(s) no ' + esc(c.manuals[other].title) + '</button>' : '');
      empty.classList.remove('hidden');
      var b = empty.querySelector('[data-mn-kind]');
      if (b) b.addEventListener('click', function () { setKind(b.getAttribute('data-mn-kind')); });
    } else {
      empty.classList.add('hidden');
    }
  }

  var rerenderFn = null;
  function setKind(kind) {
    ui.kind = kind;
    try { global.localStorage.setItem(KIND_KEY, kind); } catch (e) { /* ignorar */ }
    if (rerenderFn) rerenderFn();
  }

  function openZoom(img) {
    var ov = document.createElement('div');
    ov.className = 'mn-zoom';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'Imagem ampliada');
    ov.innerHTML = '<img src="' + esc(img.getAttribute('src')) + '" alt="' + esc(img.getAttribute('alt') || '') + '"><span class="mn-zoom-hint">Clique ou carregue em Esc para fechar</span>';
    function close() { ov.remove(); document.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    ov.addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
  }

  function bind(container, rerender) {
    rerenderFn = rerender;
    var root = container.querySelector('.mn-root');
    if (!root) return;
    // Altura do cabeçalho fixo da app, para o índice e os saltos não ficarem por baixo dele
    var topbar = document.querySelector('.topbar');
    if (topbar && global.getComputedStyle(topbar).position === 'sticky') {
      root.style.setProperty('--mn-offset', Math.round(topbar.getBoundingClientRect().height) + 'px');
    }
    root.querySelectorAll('.segmented [data-mn-kind]').forEach(function (b) {
      b.addEventListener('click', function () { setKind(b.getAttribute('data-mn-kind')); });
    });
    var input = root.querySelector('#mn-search');
    var timer = null;
    if (input) {
      input.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { ui.query = input.value; applySearch(container); }, 160);
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && input.value) { e.stopPropagation(); input.value = ''; ui.query = ''; applySearch(container); }
        if (e.key === 'Enter') {
          var first = root.querySelector('mark.mn-hit');
          if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }
    root.querySelectorAll('[data-mn-all]').forEach(function (b) {
      b.addEventListener('click', function () {
        var open = b.getAttribute('data-mn-all') === 'open';
        root.querySelectorAll('details.mn-chapter, details.mn-section').forEach(function (d) { d.open = open; });
      });
    });
    root.querySelectorAll('[data-mn-goto]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var el = root.querySelector('[data-mn-chapter="' + a.getAttribute('data-mn-goto') + '"]');
        if (el) {
          el.open = true;
          // Salto imediato e repetido: as imagens carregadas a pedido podem mudar as alturas
          el.scrollIntoView({ block: 'start' });
          setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 350);
        }
      });
    });
    root.addEventListener('click', function (e) {
      var img = e.target && e.target.closest ? e.target.closest('img[data-mn-zoom]') : null;
      if (img) openZoom(img);
    });
    // Índice: realça o capítulo visível
    if ('IntersectionObserver' in global) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var id = en.target.getAttribute('data-mn-chapter');
          root.querySelectorAll('.mn-toc-item').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-mn-goto') === id); });
        });
      }, { rootMargin: '-15% 0px -75% 0px' });
      root.querySelectorAll('[data-mn-chapter]').forEach(function (el) { io.observe(el); });
    }
    if (ui.query) applySearch(container);
  }

  // ------------------------------------------------------------- Impressão
  // Documento completo para os PDF (manuais/print.html?m=resumido|detalhado).
  // pages: { chapterId: número de página } (segunda passagem, para o índice).
  function renderPrintDocument(kind, opts) {
    opts = opts || {};
    var m = getManual(kind);
    var pages = opts.pages || {};
    var ver = opts.version || (App.CONFIG && App.CONFIG.APP_VERSION) || '';
    var date = opts.date || '';
    var imgBase = opts.imgBase || 'img/';
    var lastPart = null;
    var partN = 0;
    var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

    var tocRows = m.chapters.map(function (ch) {
      var partHtml = '';
      if (ch.part && ch.part !== lastPart) { lastPart = ch.part; partHtml = '<div class="p-toc-part">Parte ' + ROMAN[partN++] + ' · ' + esc(ch.part) + '</div>'; }
      return partHtml + '<div class="p-toc-row"><span class="p-toc-n">' + esc(ch.n) + '</span><span class="p-toc-t">' + esc(ch.title) +
        (ch.aud && ch.aud !== 'todos' ? ' <span class="p-aud">' + esc(AUD[ch.aud].label) + '</span>' : '') +
        '</span><span class="p-toc-dots"></span><span class="p-toc-p">' + (pages[ch.id] || '') + '</span></div>';
    }).join('');

    lastPart = null;
    partN = 0;
    var body = m.chapters.map(function (ch, idx) {
      var partLabel = '';
      if (ch.part && ch.part !== lastPart) { lastPart = ch.part; partLabel = 'Parte ' + ROMAN[partN++] + ' · ' + ch.part; }
      var secs = ch.sections.map(function (sec) {
        return '<section class="p-sec"><h3>' + esc(sec.title) + (sec.aud && sec.aud !== ch.aud && sec.aud !== 'todos' ? ' <span class="p-aud">' + esc(AUD[sec.aud].label) + '</span>' : '') + '</h3>' +
          renderBlocks(sec.blocks, { imgBase: imgBase }) + '</section>';
      }).join('');
      return '<article class="p-chapter' + (opts.chapterBreak ? ' p-break' : (idx ? ' p-flow' : '')) + '" data-ch="' + esc(ch.id) + '">' +
        '<header class="p-ch-head"><div class="p-ch-n">' + esc(ch.n) + '</div><div class="p-ch-titles">' +
        '<div class="p-ch-kicker">Capítulo ' + esc(ch.n) + (partLabel ? ' · ' + esc(partLabel.replace(/^Parte [IVX]+ · /, '')) : '') +
        (ch.aud && ch.aud !== 'todos' ? ' · <span class="p-aud p-aud-inv">' + esc(AUD[ch.aud].label) + '</span>' : '') + '</div>' +
        '<h2>' + esc(ch.title) + '</h2><p class="p-lead">' + inline(ch.lead || '') + '</p></div></header>' + secs + '</article>';
    }).join('');

    var audNote = '<p class="p-aud-note"><span class="p-aud">Gestão</span> assinala conteúdos para Administradores, Coordenadores de Área e Gestores de Sector; ' +
      '<span class="p-aud">Administradores</span>, conteúdos só para Administradores. As imagens usam dados fictícios.</p>';

    if (m.onePage) {
      var ch0 = m.chapters[0];
      return {
        cover: '',
        body: '<div class="p-one">' +
          '<header class="p-one-head"><img src="../assets/logotipo.png" alt=""><div class="p-one-titles"><div class="p-ch-kicker">' + esc(m.subtitle) + '</div><h1>' + esc(m.title) + '</h1></div></header>' +
          '<p class="p-one-lead">' + inline(ch0.lead || '') + '</p>' +
          ch0.sections.map(function (sec) { return renderBlocks(sec.blocks, { imgBase: imgBase }); }).join('') +
          '<footer class="p-one-foot"><span>Gestão de Pessoas MI · v' + esc(ver) + (date ? ' · ' + esc(date) : '') + '</span><span>ULS Santa Maria · Serviço de Medicina Interna</span></footer>' +
          '</div>'
      };
    }

    return {
      cover: (
        '<div class="p-cover">' +
        '  <div class="p-cover-bg"></div>' +
        '  <img class="p-cover-logo" src="../assets/logotipo.png" alt="">' +
        '  <div class="p-cover-main">' +
        '    <div class="p-cover-kicker">Manual de Utilização</div>' +
        '    <div class="p-cover-title">' + esc(m.title) + '</div>' +
        '    <div class="p-cover-sub">' + esc(m.subtitle) + '</div>' +
        '  </div>' +
        '  <div class="p-cover-badges">' + ['A', 'B', 'C', 'D'].map(function (a) { return '<img src="../icons/areas/area-' + a + '.png" alt="Área ' + a + '">'; }).join('') + '</div>' +
        '  <div class="p-cover-foot"><span>Versão ' + esc(ver) + (date ? ' · ' + esc(date) : '') + '</span><span>ULS Santa Maria · Serviço de Medicina Interna</span></div>' +
        '</div>'
      ),
      body: (
        '<section class="p-toc"><div class="p-toc-kicker">' + esc(m.title) + '</div><h1>Índice</h1>' + tocRows + audNote + '</section>' + body
      )
    };
  }

  App.Manual = {
    renderHtml: renderHtml,
    bind: bind,
    renderBlocks: renderBlocks,
    renderPrintDocument: renderPrintDocument,
    inline: inline,
    getManual: getManual
  };
})(typeof window !== 'undefined' ? window : globalThis);
