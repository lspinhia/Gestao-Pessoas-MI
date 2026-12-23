(function (global) {
  'use strict';

  // Componentes de interface partilhados (v2.8.0):
  //  - App.MultiSelect: listas de filtro com escolha múltipla (substitui visualmente <select multiple data-ms>);
  //  - App.RichTips: pop-ups com conteúdo formatado (atributo data-rich-tip="tipo:argumento");
  //  - App.PdfDialog: caixa de diálogo «Configurar PDF» antes de cada exportação PDF.
  var App = global.App = global.App || {};
  var D = App.Dates;

  function esc(s) { return App.escapeHtml(s == null ? '' : String(s)); }

  // ---------------------------------------------------------------------------
  // Listas de escolha múltipla
  // ---------------------------------------------------------------------------
  var openMs = null;

  function msValue(sel) {
    if (!sel) return 'ALL';
    var vals = [];
    Array.prototype.forEach.call(sel.options, function (o) { if (o.selected) vals.push(o.value); });
    return App.Flt.fromList(vals);
  }

  function allLabelOf(sel) {
    var allOpt = Array.prototype.find.call(sel.options, function (o) { return o.value === 'ALL'; });
    return sel.getAttribute('data-ms') || (allOpt && allOpt.textContent.trim()) || 'Todos';
  }

  // Escolha habitual de um filtro (data-ms-usual="a,b"): tem nome próprio e não aparece realçada como filtro activo (v3.0.0).
  function isUsual(sel) {
    var usual = sel.getAttribute('data-ms-usual');
    var now = msValue(sel);
    return !!usual && Array.isArray(now) && now.slice().sort().join() === usual.split(',').sort().join();
  }

  function msLabel(sel) {
    if (isUsual(sel)) return sel.getAttribute('data-ms-usual-text');
    var picked = Array.prototype.filter.call(sel.options, function (o) { return o.selected && o.value !== 'ALL'; });
    var allLabel = allLabelOf(sel);
    var real = Array.prototype.filter.call(sel.options, function (o) { return o.value !== 'ALL'; }).length;
    if (!picked.length || picked.length === real) return allLabel;
    var first = (picked[0].getAttribute('data-short') || picked[0].textContent).trim();
    if (picked.length === 1) return first;
    return first + ' +' + (picked.length - 1);
  }

  function closeOpenMs(apply) {
    if (!openMs) return;
    var st = openMs;
    openMs = null;
    if (st.panel && st.panel.parentNode) st.panel.parentNode.removeChild(st.panel);
    st.btn.setAttribute('aria-expanded', 'false');
    st.wrap.classList.remove('open');
    var now = JSON.stringify(msValue(st.sel));
    if (apply !== false && now !== st.initial) {
      st.sel.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (apply === false) {
      // Cancelar: repõe a escolha inicial.
      var init = JSON.parse(st.initial);
      Array.prototype.forEach.call(st.sel.options, function (o) {
        o.selected = Array.isArray(init) ? init.indexOf(o.value) >= 0 : false;
      });
      st.btn.querySelector('.ms-btn-label').textContent = msLabel(st.sel);
    }
  }

  function buildPanel(st) {
    var sel = st.sel;
    var opts = Array.prototype.filter.call(sel.options, function (o) { return o.value !== 'ALL'; });
    var noneSel = !opts.some(function (o) { return o.selected; });
    var html = '';
    if (opts.length > 8) html += '<input type="search" class="input ms-search" placeholder="Procurar…" aria-label="Procurar na lista">';
    html += '<label class="ms-opt ms-opt-all"><input type="checkbox" data-ms-all' + (noneSel ? ' checked' : '') + '> <span>' + esc(allLabelOf(sel)) + '</span></label>';
    html += '<div class="ms-list">';
    var lastGroup = null;
    opts.forEach(function (o, idx) {
      var grp = o.parentNode && o.parentNode.tagName === 'OPTGROUP' ? o.parentNode.label : null;
      if (grp && grp !== lastGroup) {
        html += '<div class="ms-group">' + esc(grp) + '</div>';
        lastGroup = grp;
      }
      html += '<label class="ms-opt" data-ms-text="' + esc(App.normalizeSearch ? App.normalizeSearch(o.textContent) : o.textContent.toLowerCase()) + '">' +
        '<input type="checkbox" data-ms-idx="' + idx + '"' + (o.selected ? ' checked' : '') + '> <span>' + esc(o.textContent) + '</span></label>';
    });
    html += '</div>';
    html += '<div class="ms-foot"><button type="button" class="btn btn-ghost btn-xs" data-ms-clear>Limpar</button>' +
      '<button type="button" class="btn btn-primary btn-xs" data-ms-apply>Aplicar</button></div>';
    var panel = document.createElement('div');
    panel.className = 'ms-panel';
    panel.setAttribute('role', 'listbox');
    panel.setAttribute('aria-multiselectable', 'true');
    panel.innerHTML = html;

    function refresh() {
      var any = opts.some(function (o) { return o.selected; });
      panel.querySelector('[data-ms-all]').checked = !any;
      st.btn.querySelector('.ms-btn-label').textContent = msLabel(sel);
      st.wrap.classList.toggle('ms-active', any && !isUsual(sel));
    }
    panel.addEventListener('change', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-ms-all')) {
        opts.forEach(function (o) { o.selected = false; });
        Array.prototype.forEach.call(panel.querySelectorAll('[data-ms-idx]'), function (c) { c.checked = false; });
      } else if (t.hasAttribute('data-ms-idx')) {
        opts[Number(t.getAttribute('data-ms-idx'))].selected = t.checked;
      }
      refresh();
    });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('[data-ms-apply]')) closeOpenMs(true);
      else if (e.target.closest('[data-ms-clear]')) {
        opts.forEach(function (o) { o.selected = false; });
        Array.prototype.forEach.call(panel.querySelectorAll('[data-ms-idx]'), function (c) { c.checked = false; });
        refresh();
      }
    });
    var search = panel.querySelector('.ms-search');
    if (search) {
      search.addEventListener('input', function () {
        var q = App.normalizeSearch ? App.normalizeSearch(search.value) : search.value.toLowerCase();
        Array.prototype.forEach.call(panel.querySelectorAll('.ms-opt[data-ms-text]'), function (l) {
          l.style.display = !q || l.getAttribute('data-ms-text').indexOf(q) >= 0 ? '' : 'none';
        });
      });
    }
    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeOpenMs(false); st.btn.focus(); }
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); closeOpenMs(true); }
    });
    return panel;
  }

  function openPanel(st) {
    if (openMs && openMs !== st) closeOpenMs(true);
    st.initial = JSON.stringify(msValue(st.sel));
    st.panel = buildPanel(st);
    st.wrap.appendChild(st.panel);
    st.wrap.classList.add('open');
    st.btn.setAttribute('aria-expanded', 'true');
    openMs = st;
    // Mantém o painel dentro do ecrã.
    var r = st.panel.getBoundingClientRect();
    if (r.right > global.innerWidth - 8) st.panel.style.left = 'auto', st.panel.style.right = '0';
    var first = st.panel.querySelector('.ms-search') || st.panel.querySelector('input');
    if (first) first.focus();
  }

  function enhanceSelect(sel) {
    if (sel.__msDone) return;
    sel.__msDone = true;
    sel.multiple = true;
    // Uma opção «ALL» residual não faz sentido numa lista múltipla.
    Array.prototype.slice.call(sel.options).forEach(function (o) { if (o.value === 'ALL') { o.selected = false; o.hidden = true; } });
    var wrap = document.createElement('div');
    wrap.className = 'ms';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'input-select ms-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'));
    if (sel.disabled) btn.disabled = true;
    btn.innerHTML = '<span class="ms-btn-label"></span><span class="ms-caret" aria-hidden="true">▾</span>';
    btn.querySelector('.ms-btn-label').textContent = msLabel(sel);
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(btn);
    wrap.appendChild(sel);
    sel.classList.add('ms-native');
    sel.setAttribute('tabindex', '-1');
    sel.setAttribute('aria-hidden', 'true');
    if (Array.prototype.some.call(sel.options, function (o) { return o.selected; }) && !isUsual(sel)) wrap.classList.add('ms-active');
    var st = { sel: sel, wrap: wrap, btn: btn, panel: null, initial: '' };
    btn.addEventListener('click', function () {
      if (openMs === st) closeOpenMs(true);
      else openPanel(st);
    });
  }

  function enhanceAll(root) {
    var scope = root || document;
    if (!scope.querySelectorAll) return;
    Array.prototype.forEach.call(scope.querySelectorAll('select[data-ms]'), enhanceSelect);
  }

  function initMultiSelect() {
    document.addEventListener('mousedown', function (e) {
      if (openMs && !openMs.wrap.contains(e.target)) closeOpenMs(true);
    });
    var pending = false;
    var obs = new MutationObserver(function () {
      if (pending) return;
      pending = true;
      Promise.resolve().then(function () {
        pending = false;
        if (openMs && !document.body.contains(openMs.wrap)) openMs = null;
        enhanceAll(document);
      });
    });
    obs.observe(document.body, { childList: true, subtree: true });
    enhanceAll(document);
  }

  App.MultiSelect = { value: msValue, enhance: enhanceAll, close: closeOpenMs };

  // ---------------------------------------------------------------------------
  // Pop-ups com conteúdo formatado
  // ---------------------------------------------------------------------------
  var providers = {};

  function buildRichTip(spec, el) {
    if (!spec) return '';
    var i = spec.indexOf(':');
    var kind = i >= 0 ? spec.slice(0, i) : spec;
    var arg = i >= 0 ? spec.slice(i + 1) : '';
    var fn = providers[kind];
    if (!fn) return '';
    try { return fn(arg, el) || ''; } catch (e) { return ''; }
  }

  function absenceTip(id) {
    var st = App.Store.getState();
    if (id.indexOf('descanso:') === 0) {
      var who = App.Store.getMemberById(id.split(':')[1]);
      return '<div class="rt-title">Descanso após a noite</div><div>' + (who ? esc(App.formatMemberName(who)) + ': ' : '') + 'fez a noite de ' + D.formatDatePT(D.addDaysISO(id.slice(-10), -1)) + ' na urgência.</div>';
    }
    var a = (st.absences || []).find(function (x) { return x.id === id; });
    if (!a) return '';
    var m = App.Store.getMemberById(a.memberId);
    var rMeta = App.getReasonMeta(a.reason);
    var pMeta = App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full;
    var sMeta = App.absenceStatus(a);
    var calc = D.calculateAbsenceDays(a, (st.settings && st.settings.customHolidays) || []);
    var dates = a.startDate === a.endDate
      ? D.formatDatePT(a.startDate)
      : D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate);
    var P = App.Store.Permissions;
    var showNotes = a.notes && P && ((P.canEditAbsence && P.canEditAbsence(a)) || (P.canApproveAbsence && P.canApproveAbsence(a)));
    var rows = [
      ['Pessoa', m ? App.formatMemberName(m) + ' (' + m.sector + ' · ' + App.getCategoryMeta(m.category).short + ')' : '—'],
      ['Datas', dates],
      ['Duração', D.formatNumberPT(calc.workingDays) + ' dia(s) útil(eis)' + (calc.calendarDays !== undefined && calc.calendarDays !== calc.workingDays ? ' · ' + D.formatNumberPT(calc.calendarDays) + ' de calendário' : '')],
      ['Turno', pMeta.label],
      ['Estado', sMeta.label]
    ];
    if (App.Store.isOverBalance(a)) rows.push(['Saldo', '⚠ Excede os dias de férias disponíveis']);
    if (App.Store.getSickVacations(a.memberId).some(function (x) { return x.vacation.id === a.id; })) rows.push(['Férias', '⚠ Por corrigir: há uma baixa nestes dias']);
    if (a.change) rows.push(['Pedido', App.Vacations.changeText(a)]);
    if (showNotes) rows.push(['Nota', a.notes.length > 160 ? a.notes.slice(0, 157) + '…' : a.notes]);
    return '<div class="rt-title"><span class="dot" style="background:' + esc(rMeta.color) + ';"></span>' + esc(rMeta.label) +
      (a.status === 'pendente' ? ' <span class="rt-pending">pendente</span>' : '') + '</div>' +
      '<table class="rt-table">' + rows.map(function (r) {
        return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>';
      }).join('') + '</table>' +
      '<div class="rt-foot">Clique para abrir o registo</div>';
  }
  providers.abs = absenceTip;

  App.RichTips = {
    register: function (kind, fn) { providers[kind] = fn; },
    build: buildRichTip
  };

  // Atributo a acrescentar a qualquer elemento que represente uma ausência.
  App.absTipAttr = function (absence) {
    return absence && absence.id && !absence.isAnonymous ? ' data-rich-tip="abs:' + esc(absence.id) + '"' : '';
  };

  // ---------------------------------------------------------------------------
  // Caixa de diálogo «Configurar PDF»
  // ---------------------------------------------------------------------------
  var PDF_PREFS_KEY = 'gpmi_pdf_prefs_v1';

  function readPdfPrefs() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(PDF_PREFS_KEY);
      var p = raw ? JSON.parse(raw) : {};
      return p && typeof p === 'object' ? p : {};
    } catch (e) { return {}; }
  }

  function savePdfPrefs(key, cfg) {
    try {
      var all = readPdfPrefs();
      all[key] = cfg;
      global.localStorage.setItem(PDF_PREFS_KEY, JSON.stringify(all));
    } catch (e) { /* ignorar */ }
  }

  // spec: { key, title, sections: [{ id, label, checked?, hint? }], orientation: 'landscape'|'portrait',
  //         extras: [{ id, label, options: [{ value, label }], value, when?(cfg) }],
  //         formats?: [{ value, label }] (escolha do formato; papel, orientação e texto só se aplicam ao PDF),
  //         intro?, hint? }
  // Devolve uma Promise com a configuração escolhida, ou null se o utilizador cancelar.
  function openPdfDialog(spec) {
    spec = spec || {};
    return new Promise(function (resolve) {
      var saved = readPdfPrefs()[spec.key] || {};
      var defOrient = spec.orientation || 'landscape';
      var cfg = {
        paper: saved.paper === 'a3' ? 'a3' : 'a4',
        orientation: saved.orientation === 'portrait' || saved.orientation === 'landscape' ? saved.orientation : defOrient,
        fontScale: [0.85, 1, 1.15, 1.3].indexOf(Number(saved.fontScale)) >= 0 ? Number(saved.fontScale) : 1,
        sections: {},
        extras: {}
      };
      var formats = spec.formats || [];
      if (formats.length) {
        cfg.format = formats.some(function (f) { return f.value === saved.format; }) ? saved.format : formats[0].value;
      }
      (spec.sections || []).forEach(function (sec) {
        var sv = saved.sections && typeof saved.sections[sec.id] === 'boolean' ? saved.sections[sec.id] : (sec.checked !== false);
        cfg.sections[sec.id] = sv;
      });
      (spec.extras || []).forEach(function (ex) {
        var ok = saved.extras && ex.options.some(function (o) { return o.value === saved.extras[ex.id]; });
        cfg.extras[ex.id] = ok ? saved.extras[ex.id] : ex.value;
      });

      function seg(name, options, current) {
        return '<div class="segmented pdfdlg-seg" role="group">' + options.map(function (o) {
          return '<button type="button" class="segmented-btn' + (String(current) === String(o.value) ? ' active' : '') + '" data-pdf-opt="' + name + '" data-value="' + esc(o.value) + '">' + esc(o.label) + '</button>';
        }).join('') + '</div>';
      }

      var sectionsHtml = (spec.sections || []).length
        ? '<div class="form-field"><label>Conteúdo a incluir</label><div class="pdfdlg-sections">' +
          spec.sections.map(function (sec) {
            return '<label class="checkbox-label pdfdlg-section"><input type="checkbox" data-pdf-sec="' + esc(sec.id) + '"' + (cfg.sections[sec.id] ? ' checked' : '') + '> ' +
              '<span>' + esc(sec.label) + (sec.hint ? '<small>' + esc(sec.hint) + '</small>' : '') + '</span></label>';
          }).join('') + '</div></div>'
        : '';
      var extrasHtml = (spec.extras || []).map(function (ex) {
        return '<div class="form-field" data-pdf-extra="' + esc(ex.id) + '"><label>' + esc(ex.label) + '</label>' + seg('x:' + ex.id, ex.options, cfg.extras[ex.id]) + '</div>';
      }).join('');

      var root = document.getElementById('dialog-root');
      if (!root) {
        root = document.createElement('div');
        root.id = 'dialog-root';
        root.className = 'modal-root dialog-root hidden';
        root.setAttribute('role', 'alertdialog');
        root.setAttribute('aria-modal', 'true');
        document.body.appendChild(root);
      }
      root.innerHTML =
        '<div class="modal-card pdfdlg" style="max-width:520px;">' +
        '  <div class="modal-header"><h3>' + esc(spec.title || 'Exportar PDF') + '</h3><button type="button" class="icon-btn" data-pdf-cancel aria-label="Fechar">✕</button></div>' +
        '  <div class="modal-body stack-md">' +
        '    <p style="margin:0;color:var(--text-muted);font-size:13px;">' + esc(spec.intro || 'Escolha o formato e o conteúdo do PDF. As escolhas ficam memorizadas neste dispositivo.') + '</p>' +
        (formats.length ? '    <div class="form-field"><label>Formato</label>' + seg('format', formats, cfg.format) + '</div>' : '') +
        '    <div class="pdfdlg-grid" data-pdf-only>' +
        '      <div class="form-field"><label>Papel</label>' + seg('paper', [{ value: 'a4', label: 'A4' }, { value: 'a3', label: 'A3 (maior)' }], cfg.paper) + '</div>' +
        '      <div class="form-field"><label>Orientação</label>' + seg('orientation', [{ value: 'landscape', label: 'Horizontal' }, { value: 'portrait', label: 'Vertical' }], cfg.orientation) + '</div>' +
        '      <div class="form-field"><label>Tamanho do texto</label>' + seg('fontScale', [{ value: 0.85, label: 'Pequeno' }, { value: 1, label: 'Normal' }, { value: 1.15, label: 'Grande' }, { value: 1.3, label: 'Muito grande' }], cfg.fontScale) + '</div>' +
        '    </div>' +
        extrasHtml +
        sectionsHtml +
        '    <p class="pdfdlg-hint" data-pdf-only>' + esc(spec.hint || 'Dica: em tabelas muito largas (por exemplo, um mês inteiro), A3 horizontal dá mais espaço; se o texto não couber, é reduzido automaticamente.') + '</p>' +
        '  </div>' +
        '  <div class="modal-footer" style="justify-content:flex-end;">' +
        '    <button type="button" class="btn btn-secondary" data-pdf-cancel>Cancelar</button>' +
        '    <button type="button" class="btn btn-primary" data-pdf-ok>Gerar PDF</button>' +
        '  </div>' +
        '</div>';
      root.classList.remove('hidden');

      // Mostra só as opções aplicáveis às escolhas actuais.
      function syncOptions() {
        var isPdf = !formats.length || cfg.format === 'pdf';
        Array.prototype.forEach.call(root.querySelectorAll('[data-pdf-only]'), function (el) { el.classList.toggle('hidden', !isPdf); });
        (spec.extras || []).forEach(function (ex) {
          if (!ex.when) return;
          root.querySelector('[data-pdf-extra="' + ex.id + '"]').classList.toggle('hidden', !ex.when(cfg));
        });
        if (formats.length) root.querySelector('[data-pdf-ok]').textContent = 'Exportar ' + cfg.format.toUpperCase();
      }
      syncOptions();

      function finish(val) {
        root.classList.add('hidden');
        root.innerHTML = '';
        root.onclick = null;
        document.removeEventListener('keydown', onKey, true);
        resolve(val);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); finish(null); }
      }
      document.addEventListener('keydown', onKey, true);
      root.onclick = function (e) { if (e.target === root) finish(null); };
      Array.prototype.forEach.call(root.querySelectorAll('[data-pdf-cancel]'), function (b) { b.addEventListener('click', function () { finish(null); }); });
      Array.prototype.forEach.call(root.querySelectorAll('[data-pdf-opt]'), function (b) {
        b.addEventListener('click', function () {
          var name = b.getAttribute('data-pdf-opt');
          var v = b.getAttribute('data-value');
          if (name.indexOf('x:') === 0) cfg.extras[name.slice(2)] = v;
          else cfg[name] = name === 'fontScale' ? Number(v) : v;
          Array.prototype.forEach.call(root.querySelectorAll('[data-pdf-opt="' + name + '"]'), function (x) { x.classList.toggle('active', x === b); });
          syncOptions();
        });
      });
      Array.prototype.forEach.call(root.querySelectorAll('[data-pdf-sec]'), function (c) {
        c.addEventListener('change', function () { cfg.sections[c.getAttribute('data-pdf-sec')] = c.checked; });
      });
      root.querySelector('[data-pdf-ok]').addEventListener('click', function () {
        var secIds = Object.keys(cfg.sections);
        if (secIds.length && !secIds.some(function (k) { return cfg.sections[k]; })) {
          if (App.UI && App.UI.toast) App.UI.toast('Escolha pelo menos um conteúdo a incluir.', 'warning');
          return;
        }
        savePdfPrefs(spec.key, cfg);
        finish(cfg);
      });
      setTimeout(function () { var ok = root.querySelector('[data-pdf-ok]'); if (ok) ok.focus(); }, 0);
    });
  }

  // Abre a caixa de diálogo e, se confirmada, gera o PDF com essa configuração.
  // fn recebe a configuração (com .extras) e deve chamar a função de exportação.
  function runPdf(spec, fn) {
    return openPdfDialog(spec).then(function (cfg) {
      if (!cfg) return false;
      try {
        App.PdfExport.withConfig(cfg, function () { fn(cfg); });
        if (App.UI && App.UI.toast) App.UI.toast('PDF gerado com sucesso.', 'success');
        return true;
      } catch (err) {
        if (App.UI && App.UI.toast) App.UI.toast('Erro ao gerar PDF: ' + (err && err.message ? err.message : err), 'error');
        return false;
      }
    });
  }

  App.PdfDialog = { open: openPdfDialog, run: runPdf };

  if (typeof document !== 'undefined' && document.addEventListener && typeof MutationObserver !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initMultiSelect);
  }
})(window);
