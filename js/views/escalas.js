// Separador «Escalas» (v2.23.0; em abas desde a v2.26.0): urgências interna e externa de cada mês, avisos, trocas, turnos extra, equipas e importação.
// O cálculo está em App.Duty (js/duty.js) e as gravações em App.Store.
(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  App.Views = App.Views || {};
  var D = App.Dates;
  var esc = function (s) { return App.escapeHtml(s); };
  var ui = { month: null, person: '', tab: 'escala', sort: { by: 'name', desc: false }, units: null };
  var UNITS_KEY = 'gpmi_duty_units_v1';
  var WEEK = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

  function month() {
    if (!ui.month) ui.month = D.todayISO().slice(0, 7);
    return ui.month;
  }

  function weekday(iso) {
    return WEEK[(new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7];
  }

  function range() {
    var from = month() + '-01';
    var y = Number(month().slice(0, 4));
    var m = Number(month().slice(5));
    return { from: from, to: month() + '-' + D.pad2(new Date(Date.UTC(y, m, 0)).getUTCDate()), label: D.MONTH_NAMES[m - 1] + ' de ' + y };
  }

  function shiftMonth(delta) {
    var d = new Date(Date.UTC(Number(month().slice(0, 4)), Number(month().slice(5)) - 1 + delta, 1));
    ui.month = d.toISOString().slice(0, 7);
  }

  // UI visíveis na escala do mês; «units» vazio = todas. A escolha fica memorizada neste dispositivo.
  function pickedUnits() {
    if (!ui.units) {
      try { ui.units = JSON.parse(global.localStorage.getItem(UNITS_KEY)) || []; } catch (e) { ui.units = []; }
      if (!Array.isArray(ui.units)) ui.units = [];
    }
    return ui.units;
  }

  function shownUnits() {
    var some = App.Duty.UNITS.filter(function (u) { return pickedUnits().indexOf(u.id) >= 0; });
    return some.length ? some : App.Duty.UNITS;
  }

  function toggleUnit(id) {
    var on = pickedUnits();
    var next = id === 'ALL' ? [] : on.indexOf(id) >= 0 ? on.filter(function (x) { return x !== id; }) : on.concat([id]);
    ui.units = next.length === App.Duty.UNITS.length ? [] : next;
    try { global.localStorage.setItem(UNITS_KEY, JSON.stringify(ui.units)); } catch (e) { /* ignorar */ }
  }

  function unitFilter() {
    var on = pickedUnits();
    var button = function (id, html, active) {
      return '<button type="button" class="segmented-btn' + (active ? ' active' : '') + '" data-duty-unit="' + id + '" aria-pressed="' + active + '">' + html + '</button>';
    };
    return '<div class="segmented area-filter-seg" role="group" aria-label="Escalas da Urgência Interna visíveis">' + button('ALL', 'Todas', !on.length) + App.Duty.UNITS.map(function (u) {
      return button(u.id, '<span class="team-area-dot" style="background:' + u.color + ';"></span>' + u.id, on.indexOf(u.id) >= 0);
    }).join('') + '</div>';
  }

  // Escolha única da UI (importar, apagar): caixas com a mesma aparência dos filtros por enfermaria.
  function unitChecks(selected, legend) {
    return '<fieldset class="duty-unit-checks"><legend>' + legend + '</legend>' + App.Duty.UNITS.map(function (u) {
      return '<label class="sector-check-pill' + (u.id === selected ? ' checked' : '') + '"><input type="radio" name="duty-unit" value="' + u.id + '"' + (u.id === selected ? ' checked' : '') + '> ' + u.id + '</label>';
    }).join('') + '</fieldset>';
  }

  function readUnit(root) {
    var el = root.querySelector('[name="duty-unit"]:checked');
    return el ? el.value : '';
  }

  function bindUnitChecks(root, onChange) {
    root.querySelectorAll('[name="duty-unit"]').forEach(function (el) {
      el.addEventListener('change', function () {
        root.querySelectorAll('[name="duty-unit"]').forEach(function (x) { x.closest('label').classList.toggle('checked', x.checked); });
        if (onChange) onChange();
      });
    });
  }

  function monthPicker() {
    var y = Number(month().slice(0, 4));
    var now = Number(D.todayISO().slice(0, 4));
    var years = '';
    for (var n = Math.min(y, now - 2); n <= Math.max(y, now + 2); n++) years += '<option' + (n === y ? ' selected' : '') + '>' + n + '</option>';
    return '<select id="duty-month" class="input-select" aria-label="Mês">' + D.MONTH_NAMES.map(function (name, i) {
      return '<option value="' + D.pad2(i + 1) + '"' + (D.pad2(i + 1) === month().slice(5) ? ' selected' : '') + '>' + name + '</option>';
    }).join('') + '</select><select id="duty-year" class="input-select" aria-label="Ano">' + years + '</select>';
  }

  function personLabel(e) {
    return e.name || 'Pessoa de fora do Serviço';
  }

  function swapTip(e) {
    return e.swap ? 'Troca: sai ' + e.outName + ', entra ' + personLabel(e) + (e.swap.notes ? ' (' + e.swap.notes + ')' : '') : '';
  }

  // Um nome na escala, com a marca de aviso (⚠), de troca (⇄) ou de turno extra (+).
  function chip(e, warn, canManage) {
    var texts = (warn[e.memberId + '|' + e.iso + '|' + e.shift] || []).slice();
    var tip = texts.map(function (t) { return '⚠ ' + t; }).concat(e.swap ? ['⇄ ' + swapTip(e)] : []).concat(e.unconfirmed ? ['Nome novo na folha: falta confirmar quem é'] : []).concat(e.kind === 'extra' ? ['Turno extra' + (e.notes ? ': ' + e.notes : '')] : []).join(' · ');
    var dim = ui.person && e.memberId !== ui.person;
    var cls = 'duty-chip' + (texts.length ? ' duty-warn' : '') + (e.swap ? ' duty-swap' : '') + (!e.memberId ? ' duty-out' : '') + (e.unconfirmed ? ' duty-unknown' : '') + (dim ? ' duty-dim' : '');
    var inner = esc(personLabel(e)) + (e.kind === 'extra' ? ' <small>extra</small>' : '') + (e.unconfirmed ? ' <strong>?</strong>' : '') + (e.swap ? ' ⇄' : '') + (texts.length ? ' <span class="over-mark">⚠</span>' : '');
    var attrs = ' class="' + cls + '"' + (tip ? ' data-tooltip="' + esc(tip) + '"' : '');
    if (!canManage || e.kind === 'troca') return '<span' + attrs + '>' + inner + '</span>';
    return '<button type="button"' + attrs + ' data-duty="' + esc([e.service, e.iso, e.shift, e.swap ? 'S' + e.swap.id : e.kind === 'extra' ? 'X' + e.shiftId : e.kind === 'escala' ? 'I' + e.shiftId : 'P' + (e.memberId || '') + '|' + e.name].join('~')) + '">' + inner + '</button>';
  }

  function warnIndex(list) {
    var idx = {};
    list.forEach(function (w) { w.keys.forEach(function (k) { (idx[k] = idx[k] || []).push(w.text); }); });
    return idx;
  }

  function monthTable(entries, warn, r, canManage) {
    var slots = entries.reduce(function (n, e) { return e.service === 'interna' ? Math.max(n, e.slot || 0) : n; }, 3);
    var today = D.todayISO();
    var units = shownUnits();
    var by = {};
    entries.forEach(function (e) { var k = e.iso + (e.unit || e.service) + e.shift; (by[k] = by[k] || []).push(e); });
    var rows = D.eachDayBetween(r.from, r.to).map(function (iso) {
      var teams = App.Duty.teamsOn(iso);
      var work = App.Duty.isWorkday(iso);
      var hol = D.getHoliday(iso, App.Store.getState().settings.customHolidays || []);
      var internal = function (shift, unit) {
        var list = by[iso + unit + shift] || [];
        var cells = '';
        for (var n = 1; n <= slots; n++) {
          var e = list.find(function (x) { return x.slot === n; });
          cells += '<td' + (n === 1 ? ' class="duty-first"' : '') + '>' + (e ? chip(e, warn, canManage) : canManage ? '<button type="button" class="duty-add" data-duty-add="' + iso + '~' + shift + '~' + n + '~' + unit + '" aria-label="Acrescentar pessoa: ' + unit + ', ' + D.formatDatePT(iso) + ', ' + App.Duty.SHIFTS[shift].toLowerCase() + ', ' + n + '.º elemento">+</button>' : '') + '</td>';
        }
        return cells;
      };
      var external = function (shift) {
        var list = by[iso + 'externa' + shift] || [];
        return '<td class="duty-first" rowspan="' + units.length + '">' + (teams && teams[shift] ? '<span class="duty-team">Equipa ' + teams[shift] + '</span> ' : (shift === 'dia' && work ? '<span class="duty-none">—</span>' : '')) +
          list.map(function (e) { return chip(e, warn, canManage); }).join(' ') + '</td>';
      };
      var dayHead = '<th scope="row" rowspan="' + units.length + '"' + (hol ? ' data-tooltip="' + esc(hol.name) + '"' : '') + '>' + Number(iso.slice(8)) + ' <small>' +
        weekday(iso) + (hol ? ' ★' : '') + '</small></th>';
      return units.map(function (u, i) {
        return '<tr class="' + (i ? '' : 'duty-day-first') + (work ? '' : ' duty-off') + (iso === today ? ' duty-today' : '') + '">' + (i ? '' : dayHead) + '<td class="duty-unit"><span class="team-area-dot" style="background:' + u.color + ';"></span>' + u.id + '</td>' +
          internal('dia', u.id) + internal('noite', u.id) + (i ? '' : external('dia') + external('noite')) + '</tr>';
      }).join('');
    }).join('');
    var nums = function () { var h = ''; for (var n = 1; n <= slots; n++) h += '<th' + (n === 1 ? ' class="duty-first"' : '') + '>' + n + '.º</th>'; return h; };
    return '<div class="table-wrap duty-sticky"><table class="data-table duty-table"><thead><tr><th rowspan="2">Dia</th><th rowspan="2">UI</th><th colspan="' + slots + '" class="duty-first">Urg. Interna · Dia</th><th colspan="' + slots + '" class="duty-first">Urg. Interna · Noite</th>' +
      '<th rowspan="2" class="duty-first">Urg. Externa · Dia</th><th rowspan="2" class="duty-first">Urg. Externa · Noite</th></tr><tr>' + nums() + nums() + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="duty-legend">Dia: 14-20h nos dias úteis; 8-20h nos fins de semana, feriados e tolerâncias. Noite: 20-8h. ★ feriado · ⇄ troca · ⚠ aviso' + (canManage ? ' · Clique num nome para o alterar, remover ou trocar; clique em + para acrescentar alguém.' : '') + '</p>';
  }

  // Turnos de cada pessoa no mês: ordenáveis por coluna e, em cada número, um pop-up com as datas e as horas.
  var TOTAL_COLS = [
    { id: 'internadia', label: 'Urg. Interna, dia', has: function (e) { return e.service === 'interna' && e.shift === 'dia'; } },
    { id: 'internanoite', label: 'Urg. Interna, noite', has: function (e) { return e.service === 'interna' && e.shift === 'noite'; } },
    { id: 'externadia', label: 'Urg. Externa, dia', has: function (e) { return e.service === 'externa' && e.shift === 'dia'; } },
    { id: 'externanoite', label: 'Urg. Externa, noite', has: function (e) { return e.service === 'externa' && e.shift === 'noite'; } },
    { id: 'off', label: 'Em dias não úteis', mixed: true, has: function (e) { return !App.Duty.isWorkday(e.iso); } },
    { id: 'total', label: 'Total', mixed: true, has: function () { return true; } },
    { id: 'warn', label: 'Avisos' }
  ];
  var totals = {}; // por pessoa: { id, name, entries, warnings }

  function totalsOf(t, col) {
    return col.has ? t.entries.filter(col.has) : t.warnings;
  }

  function totalsTable(entries, warnings) {
    totals = {};
    entries.forEach(function (e) {
      if (!e.memberId) return;
      (totals[e.memberId] = totals[e.memberId] || { id: e.memberId, name: e.name, entries: [], warnings: [] }).entries.push(e);
    });
    warnings.forEach(function (w) { if (totals[w.memberId]) totals[w.memberId].warnings.push(w); });
    var col = TOTAL_COLS.find(function (c) { return c.id === ui.sort.by; });
    var dir = ui.sort.desc ? -1 : 1;
    var list = Object.keys(totals).map(function (k) { return totals[k]; }).sort(function (a, b) {
      var byName = a.name.localeCompare(b.name, 'pt');
      return col ? dir * (totalsOf(a, col).length - totalsOf(b, col).length) || byName : dir * byName;
    });
    if (!list.length) return '<div class="card"><div class="empty-state">Ninguém está escalado neste mês.</div></div>';
    var head = function (id, label, cls) {
      var on = ui.sort.by === id;
      return '<th class="sortable' + cls + (on ? ' sorted' : '') + '" data-duty-sort="' + id + '" tabindex="0" aria-sort="' + (on ? (ui.sort.desc ? 'descending' : 'ascending') : 'none') + '" data-tooltip="Ordenar por ' + label + '">' + label +
        (on ? '<span class="sort-ind">' + (ui.sort.desc ? '▼' : '▲') + '</span>' : '') + '</th>';
    };
    return '<div class="card"><div class="card-header"><h3 class="card-title">Turnos por Pessoa · ' + range().label + '</h3></div><div class="table-wrap duty-sticky"><table class="data-table duty-totals"><thead><tr>' + head('name', 'Pessoa', '') +
      TOTAL_COLS.map(function (c) { return head(c.id, c.label, ' num'); }).join('') + '</tr></thead><tbody>' + list.map(function (t) {
        return '<tr' + (t.warnings.length ? ' class="row-over"' : '') + '><td><button type="button" class="member-name-link" data-duty-person="' + esc(t.id) + '" data-tooltip="Ver na escala do mês">' + esc(t.name) + '</button></td>' + TOTAL_COLS.map(function (c) {
          var n = totalsOf(t, c).length;
          var text = c.id === 'total' ? '<strong>' + n + '</strong>' : c.id === 'warn' && n ? '<span class="badge badge-over">⚠ ' + n + '</span>' : n;
          return '<td class="num">' + (n ? '<button type="button" class="tip-count" data-rich-tip="duty:' + c.id + '|' + esc(t.id) + '" aria-label="' + esc(t.name + ', ' + c.label + ': ' + n) + '">' + text + '</button>' : '0') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div><p class="duty-legend">Passe o cursor (ou toque) num número para ver as datas e as horas. Clique no título de uma coluna para ordenar.</p></div>';
  }

  function totalsTip(arg) {
    var cut = arg.indexOf('|');
    var col = TOTAL_COLS.find(function (c) { return c.id === arg.slice(0, cut); });
    var t = totals[arg.slice(cut + 1)];
    if (!t || !col) return '';
    var list = totalsOf(t, col);
    return '<div class="rt-title">' + esc(t.name) + '</div><div class="rt-sec">' + esc(col.label) + ' (' + list.length + ')</div><div class="rt-names"' + (col.has && list.length > 12 ? ' style="columns:2;column-gap:18px;"' : '') + '>' + list.map(function (e) {
      if (!col.has) return '<div>⚠ ' + esc(e.text) + '</div>';
      return '<div>' + weekday(e.iso) + ', ' + D.formatDatePT(e.iso) + ' · ' + App.Duty.hours(e.iso, e.shift) + (col.mixed || e.unit ? ' <small>' + App.Duty.shortLabel(e) + '</small>' : '') +
        (e.swap ? ' <small>⇄ troca</small>' : e.kind === 'extra' ? ' <small>extra</small>' : '') + '</div>';
    }).join('') + '</div>';
  }

  if (App.RichTips) App.RichTips.register('duty', totalsTip);

  function changesCard(r, stale) {
    var s = App.Store.getState();
    var inMonth = function (x) { return x.date >= r.from && x.date <= r.to; };
    var nm = function (id, name) { var m = id ? App.Store.getMemberById(id) : null; return esc(m ? m.name : name || 'Pessoa de fora do Serviço'); };
    var line = function (x, kind, what) {
      return { date: x.date, html: '<tr><td>' + D.formatDatePT(x.date) + '</td><td>' + App.Duty.serviceLabel(x) + ', ' + App.Duty.SHIFTS[x.shift].toLowerCase() + '</td><td>' + what + '</td><td>' + esc(x.notes || '') +
        '</td><td class="assign-actions"><button type="button" class="btn btn-ghost btn-sm" data-duty-edit="' + kind + '|' + esc(x.id) + '">Editar</button><button type="button" class="btn btn-ghost btn-sm" data-duty-del="' + kind + '|' + esc(x.id) + '">Apagar</button></td></tr>' };
    };
    var rows = s.dutySwaps.filter(inMonth).map(function (w) {
      return line(w, 'swap', 'Sai <strong>' + nm(w.outMemberId, w.outName) + '</strong>, entra <strong>' + nm(w.inMemberId, w.inName) + '</strong>' +
        (stale.indexOf(w) >= 0 ? ' <span class="badge badge-over" data-tooltip="Quem sai não está escalado neste turno. Pode ter mudado com uma nova importação: confirme e apague, se já não for precisa.">⚠ Sem efeito</span>' : ''));
    }).concat(s.dutyShifts.filter(function (x) { return x.service === 'externa' && inMonth(x); }).map(function (x) {
      return line(x, 'shift', 'Turno extra: <strong>' + nm(x.memberId, x.personName) + '</strong>');
    })).sort(function (a, b) { return a.date.localeCompare(b.date); });
    return '<div class="card"><div class="card-header"><h3 class="card-title">Trocas e Turnos Extra · ' + r.label + '</h3><div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-secondary btn-sm" id="duty-new-swap">Registar troca</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="duty-new-extra">Turno extra na Urg. Externa</button></div></div>' +
      (rows.length ? '<div class="table-wrap duty-sticky"><table class="data-table"><thead><tr><th>Data</th><th>Turno</th><th>Alteração</th><th>Notas</th><th></th></tr></thead><tbody>' + rows.map(function (x) { return x.html; }).join('') + '</tbody></table></div>'
        : '<div class="empty-state">Sem trocas nem turnos extra neste mês.</div>') + '</div>';
  }

  // ---------------------------------------------------------------------------
  // Folhas do Google ligadas às escalas (v2.28.0)
  // ---------------------------------------------------------------------------
  function timeText(iso) {
    var d = new Date(iso);
    var day = d.getFullYear() + '-' + D.pad2(d.getMonth() + 1) + '-' + D.pad2(d.getDate());
    return (day === D.todayISO() ? 'hoje' : D.formatDatePT(day)) + ' às ' + D.pad2(d.getHours()) + ':' + D.pad2(d.getMinutes());
  }

  function linkOf(unit, key) {
    return (App.Store.getState().dutyLinks || []).find(function (l) { return l.unit === unit && l.month === key; });
  }

  function refreshButton() {
    return App.Store.getState().mode === 'cloud' ? '<button type="button" class="btn btn-secondary btn-sm" id="duty-refresh" data-tooltip="Lê de novo as folhas do Google ligadas às escalas. A app também o faz sozinha, sempre que alguém a abre.">Atualizar agora</button>' : '';
  }

  // Nomes novos vindos das folhas, por confirmar: [{ name, count }].
  function unknownNames() {
    var by = {};
    App.Store.getState().dutyShifts.forEach(function (x) {
      if (!x.unconfirmed || x.memberId) return;
      var k = App.Duty.normalizeName(x.personName);
      (by[k] = by[k] || { name: x.personName, count: 0 }).count++;
    });
    return Object.keys(by).sort().map(function (k) { return by[k]; });
  }

  // Só para quem gere a escala: folhas que não se conseguiram ler, nomes por confirmar e estado das ligações deste mês.
  function sheetNotes() {
    var links = App.Duty.UNITS.map(function (u) { return linkOf(u.id, month()); }).filter(Boolean);
    var unknown = unknownNames();
    return links.filter(function (l) { return l.error; }).map(function (l) {
      return '<div class="banner banner-warning"><div><strong>⚠ A folha da ' + l.unit + ' não foi atualizada.</strong> ' + esc(l.error) + ' A última leitura foi ' + timeText(l.readAt) + ' e a escala mantém-se como estava.</div></div>';
    }).join('') +
      (unknown.length ? '<div class="banner banner-warning"><div><strong>Nomes novos nas folhas: falta confirmar quem são.</strong><div class="duty-names">' + unknown.map(function (n) {
        return '<button type="button" class="btn btn-secondary btn-sm" data-duty-name="' + esc(n.name) + '">' + esc(n.name) + ' (' + n.count + ')</button>';
      }).join('') + '</div></div></div>' : '') +
      (links.length ? '<p class="duty-legend duty-links">Folhas acompanhadas: ' + links.map(function (l) {
        return '<a href="' + esc(l.url.replace(/\/export\?format=xlsx&?/, '/edit?').replace(/\?$/, '')) + '" target="_blank" rel="noopener noreferrer">' + l.unit + '</a> (lida ' + timeText(l.readAt) + ')';
      }).join(' · ') + '</p>' : '');
  }

  // O que as folhas mudaram neste mês, do mais recente para o mais antigo.
  function sheetChangesCard(r) {
    var units = shownUnits().map(function (u) { return u.id; });
    var list = (App.Store.getState().dutySheetChanges || []).filter(function (c) { return c.date >= r.from && c.date <= r.to && units.indexOf(c.unit) >= 0; })
      .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt) || a.date.localeCompare(b.date); });
    if (!list.length) return '';
    var nm = function (id, name) { var m = id ? App.Store.getMemberById(id) : null; return m || name ? '<strong>' + esc(m ? m.name : name) + '</strong>' : ''; };
    return '<details class="card duty-sheet"><summary>Alterações vindas das folhas (' + list.length + ')</summary><div class="table-wrap"><table class="data-table"><thead><tr><th>Atualizado</th><th>Turno</th><th>Alteração</th></tr></thead><tbody>' + list.map(function (c) {
      var out = nm(c.outMemberId, c.outName);
      var into = nm(c.inMemberId, c.inName);
      return '<tr><td>' + timeText(c.createdAt) + '</td><td>' + c.unit + ', ' + App.Duty.SHIFTS[c.shift].toLowerCase() + ' de ' + D.formatDatePT(c.date) + ', ' + c.slot + '.º</td><td>' +
        [out ? 'sai ' + out : '', into ? 'entra ' + into : ''].filter(Boolean).join(', ') +
        (c.overrode ? ' <span class="badge badge-over" data-tooltip="Este turno tinha sido alterado na app. Como a folha mudou depois, ficou o que está na folha.">⚠ Substituiu uma alteração feita na app</span>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div></details>';
  }

  function openNameModal(name) {
    var guess = App.Duty.matchName(name);
    var root = openForm('Confirmar Quem É', '<p style="margin:0;font-size:13.5px;">A folha traz um nome que a app não reconhece: <strong>' + esc(name) + '</strong>.</p>' +
      '<div class="form-field"><label for="nm-person">Pessoa na app</label><select id="nm-person" class="input-select">' + peopleOptions(guess.memberId, 'É de fora do Serviço') + '</select></div>' +
      '<small style="color:var(--text-light);">Aplica-se a todos os turnos com este nome. A app lembra-se da escolha.</small>',
      'Confirmar', async function () {
        await App.Store.confirmDutyName(name, root.querySelector('#nm-person').value || null);
        App.Modals.closeModal();
        App.UI.toast('Nome confirmado.', 'success');
      });
  }

  // Quem só vê os seus turnos.
  function ownTable(entries, warn) {
    var many = App.Store.getCurrentUser().role === 'consulta';
    if (!entries.length) return '<div class="empty-state">Sem turnos de urgência neste mês.</div>';
    return '<div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Turno</th><th>Horário</th>' + (many ? '<th>Pessoa</th>' : '') + '<th></th></tr></thead><tbody>' + entries.map(function (e) {
      var texts = warn[e.memberId + '|' + e.iso + '|' + e.shift] || [];
      var me = App.Store.getCurrentUser().id;
      var left = e.swap && e.swap.outMemberId === me;
      return '<tr' + (texts.length ? ' class="row-over"' : '') + '><td>' + D.formatDatePT(e.iso) + ' <small>' + weekday(e.iso) + '</small></td><td>' + App.Duty.serviceLabel(e) + ', ' + App.Duty.SHIFTS[e.shift].toLowerCase() +
        (e.team ? ' (equipa ' + e.team + ')' : '') + '</td><td>' + App.Duty.hours(e.iso, e.shift) + '</td>' + (many ? '<td>' + esc(personLabel(e)) + '</td>' : '') + '<td>' + (left ? '<span class="badge">Trocado: não faz este turno</span> ' : '') + (e.swap ? esc(swapTip(e)) : '') + (e.kind === 'extra' ? 'Turno extra' : '') +
        texts.map(function (t) { return '<div><span class="over-mark">⚠</span> ' + esc(t) + '</div>'; }).join('') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  function unitCount(unit, key) {
    return App.Store.getState().dutyShifts.filter(function (x) { return x.service === 'interna' && x.unit === unit && x.date.slice(0, 7) === key; }).length;
  }

  function render() {
    var P = App.Store.Permissions;
    var s = App.Store.getState();
    var r = range();
    var all = P.canSeeAllDuty();
    var canManage = P.canManageDuty();
    var stale = [];
    var entries = App.Duty.list(r.from, r.to, stale);
    var warnings = App.Duty.warnings(r.from, r.to);
    var warn = warnIndex(warnings);
    var missing = shownUnits().filter(function (u) { return !unitCount(u.id, month()); }).map(function (u) { return u.id; });
    var hasInternal = App.Duty.UNITS.some(function (u) { return unitCount(u.id, month()); });
    var people = {};
    entries.forEach(function (e) { if (e.memberId) people[e.memberId] = e.name; });
    var opts = Object.keys(people).sort(function (a, b) { return people[a].localeCompare(people[b], 'pt'); });
    if (ui.person && !people[ui.person]) ui.person = '';
    var shown = warnings.filter(function (w) { return !ui.person || w.memberId === ui.person; });
    var tabs = [['escala', 'Escala do Mês']].concat(canManage ? [['trocas', 'Trocas e Turnos Extra']] : [], [['totais', 'Turnos por Pessoa']]);
    var tab = all && tabs.some(function (t) { return t[0] === ui.tab; }) ? ui.tab : 'escala';
    var bar = '<div class="duty-bar"><div class="duty-month">' +
      '<button type="button" class="btn btn-secondary btn-sm" id="duty-prev" aria-label="Mês anterior">◀</button>' + monthPicker() +
      '<button type="button" class="btn btn-secondary btn-sm" id="duty-next" aria-label="Mês seguinte">▶</button><button type="button" class="btn btn-secondary btn-sm" id="duty-today">Hoje</button></div>' +
      (all ? '<div class="inner-tabs" role="tablist">' + tabs.map(function (t) {
        return '<button type="button" role="tab" class="inner-tab' + (t[0] === tab ? ' active' : '') + '" data-duty-tab="' + t[0] + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + '</button>';
      }).join('') + '</div>' : '') + '</div>';
    if (!all) return '<div class="stack-md">' + bar + '<div class="card"><div class="card-header"><h3 class="card-title">Os Meus Turnos de ' + r.label + '</h3>' + refreshButton() + '</div>' + ownTable(entries, warn) + '</div></div>';
    if (tab === 'trocas') return '<div class="stack-md">' + bar + changesCard(r, stale) + '</div>';
    if (tab === 'totais') return '<div class="stack-md">' + bar + totalsTable(entries, warnings) + '</div>';
    return '<div class="stack-md">' + bar + '<div class="duty-tools"><div>' + unitFilter() + '<select id="duty-person" class="input-select" aria-label="Pessoa"><option value="">Todas as pessoas</option>' +
      opts.map(function (id) { return '<option value="' + esc(id) + '"' + (id === ui.person ? ' selected' : '') + '>' + esc(people[id]) + '</option>'; }).join('') + '</select></div>' +
      '<div>' + refreshButton() + '<button type="button" class="btn btn-secondary btn-sm" id="duty-teams">Equipas da Urg. Externa</button>' +
      (canManage ? (hasInternal ? '<button type="button" class="btn btn-ghost btn-sm" id="duty-clear">Apagar uma UI deste mês</button>' : '') +
        '<label class="btn btn-primary btn-sm" style="cursor:pointer;" data-tooltip="Escala da Urgência Interna, uma UI e um mês por ficheiro. Substitui a escala dessa UI nesse mês; as trocas mantêm-se.">Importar Excel<input type="file" id="duty-file" accept=".xlsx" class="hidden"></label><button type="button" class="btn btn-primary btn-sm" id="duty-link">Importar de ligação</button>' : '') + '</div></div>' +
      (canManage ? sheetNotes() : '') +
      (!s.dutyRotation ? '<div class="banner banner-warning"><div>Falta a rotação das equipas da Urgência Externa: enquanto não for carregada no Supabase, só aparecem os turnos extra.</div></div>' : '') +
      (s.dutyRotation && !s.dutyTeams.length ? '<div class="banner banner-info"><div>Ainda ninguém tem equipa da Urgência Externa. Indique-as em <strong>Equipas da Urg. Externa</strong> ou na ficha de cada pessoa.</div></div>' : '') +
      (missing.length ? '<div class="banner banner-info"><div>Ainda sem escala da Urgência Interna em ' + r.label.toLowerCase() + ': <strong>' + missing.join(', ') + '</strong>.' + (canManage ? ' Importe-a do Excel ou de uma ligação do Google Drive, ou preencha-a na tabela, com o botão +.' : '') + '</div></div>' : '') +
      (shown.length ? '<div class="card duty-warnings"><div class="card-header"><h3 class="card-title">⚠ Avisos (' + shown.length + ')</h3></div><ul>' + shown.map(function (w) {
        return '<li><strong>' + esc(w.name) + '</strong> · ' + esc(w.text) + '</li>';
      }).join('') + '</ul></div>' : '') + sheetChangesCard(r) +
      '<div class="card"><div class="card-header"><h3 class="card-title">Escala de ' + r.label + '</h3></div>' + monthTable(entries, warn, r, canManage) + '</div></div>';
  }

  // ---------------------------------------------------------------------------
  // Janelas
  // ---------------------------------------------------------------------------
  // Com «unit», as pessoas das enfermarias dessa UI surgem primeiro.
  function peopleOptions(selected, first, unit) {
    var list = App.Store.getActiveMembers().filter(function (m) { return (m.teamMember !== false && !App.isStudentCategory(m.category)) || m.id === selected; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'pt'); });
    var option = function (m) {
      return '<option value="' + esc(m.id) + '"' + (m.id === selected ? ' selected' : '') + '>' + esc(m.name) + ' (' + esc(m.sector) + ')</option>';
    };
    var u = App.Duty.UNITS.find(function (x) { return x.id === unit; });
    var own = function (m) { return u.wards.indexOf(m.sector) >= 0; };
    return '<option value="">' + esc(first) + '</option>' + (!u ? list.map(option).join('')
      : '<optgroup label="' + u.id + '">' + list.filter(own).map(option).join('') + '</optgroup><optgroup label="Outras enfermarias">' + list.filter(function (m) { return !own(m); }).map(option).join('') + '</optgroup>');
  }

  function choice(id, label, map, value) {
    return '<div class="form-field"><label for="' + id + '">' + label + '</label><select id="' + id + '" class="input-select">' + Object.keys(map).map(function (k) {
      return '<option value="' + k + '"' + (k === value ? ' selected' : '') + '>' + map[k] + '</option>';
    }).join('') + '</select></div>';
  }

  function openForm(title, body, saveLabel, onSave) {
    App.Modals.openModalHtml(title, body, '<div></div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="duty-close">Cancelar</button><button type="button" class="btn btn-primary" id="duty-save">' + saveLabel + '</button></div>');
    var root = document.getElementById('modal-root');
    root.querySelector('#duty-close').addEventListener('click', App.Modals.closeModal);
    App.Modals.onSave(root.querySelector('#duty-save'), async function () {
      try {
        await onSave(root);
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });
    return root;
  }

  // Avisos que uma alteração traria, só da pessoa que entra.
  function previewWarnings(box, memberId, date, shift, service, unit) {
    if (!memberId || !date) { box.innerHTML = ''; return; }
    var list = App.Duty.list(D.addDaysISO(date, -7), D.addDaysISO(date, 7));
    if (!list.some(function (e) { return e.memberId === memberId && e.iso === date && e.shift === shift && e.service === service && (e.unit || null) === (unit || null); })) {
      list.push({ iso: date, shift: shift, service: service, unit: unit || null, memberId: memberId, name: '' });
    }
    var found = App.Duty.warningsFor(list).filter(function (w) { return w.keys.indexOf(memberId + '|' + date + '|' + shift) >= 0; });
    box.innerHTML = found.map(function (w) { return '<div class="banner banner-warning"><div>⚠ ' + esc(w.text) + '. Pode gravar na mesma.</div></div>'; }).join('');
  }

  // Trocas: «x» é uma troca existente ou o turno em que se clicou.
  function openSwapModal(x) {
    x = x || { service: 'interna', unit: shownUnits()[0].id, date: D.todayISO(), shift: 'noite' };
    var services = {};
    App.Duty.UNITS.forEach(function (u) { services[u.id] = 'Urg. Interna ' + u.id; });
    services.externa = 'Urg. Externa';
    var root = openForm(x.id ? 'Editar Troca' : 'Registar Troca',
      '<div class="form-grid">' + choice('sw-service', 'Urgência', services, x.unit || x.service) + choice('sw-shift', 'Turno', App.Duty.SHIFTS, x.shift) +
      '<div class="form-field full"><label for="sw-date">Data</label><input type="date" id="sw-date" class="input" value="' + esc(x.date) + '"></div>' +
      '<div class="form-field full"><label for="sw-out">Quem sai</label><select id="sw-out" class="input-select"></select></div>' +
      '<div class="form-field full"><label for="sw-in">Quem entra</label><select id="sw-in" class="input-select">' + peopleOptions(x.inMemberId, 'Pessoa de fora do Serviço') + '</select></div>' +
      '<div class="form-field full" id="sw-name-wrap"><label for="sw-name">Nome de quem entra (opcional)</label><input type="text" id="sw-name" class="input" maxlength="120" value="' + esc(x.inName || '') + '"></div>' +
      '<div class="form-field full"><label for="sw-notes">Notas (opcional)</label><input type="text" id="sw-notes" class="input" maxlength="300" value="' + esc(x.notes || '') + '"></div></div><div id="sw-warn"></div>',
      'Guardar', async function (rt) {
        var out = rt.querySelector('#sw-out').value;
        if (!out) throw new Error('Escolha quem sai.');
        var inId = rt.querySelector('#sw-in').value || null;
        await App.Store.saveDuty('swap', { id: x.id, revision: x.revision, service: chosen().service, unit: chosen().unit, shift: q('#sw-shift').value, date: q('#sw-date').value,
          outMemberId: out.charAt(0) === '#' ? out.slice(1) : null, outName: out.charAt(0) === '#' ? '' : out.slice(1),
          inMemberId: inId, inName: inId ? '' : q('#sw-name').value.trim(), notes: q('#sw-notes').value.trim() });
        App.Modals.closeModal();
        App.UI.toast('Troca registada.', 'success');
      });
    var q = function (sel) { return root.querySelector(sel); };
    var chosen = function () { var v = q('#sw-service').value; return v === 'externa' ? { service: v, unit: null } : { service: 'interna', unit: v }; };
    var wanted = x.outMemberId ? '#' + x.outMemberId : x.outName ? '=' + x.outName : '';
    // Só pode sair quem está escalado nesse turno.
    function fillOut() {
      var date = q('#sw-date').value;
      var opts = {};
      if (date) App.Duty.list(date, date).forEach(function (e) {
        if (e.service !== chosen().service || (e.unit || null) !== chosen().unit || e.shift !== q('#sw-shift').value) return;
        var own = e.swap && x.id && e.swap.id === x.id;
        if (own) return;
        if (e.memberId || e.name) opts[e.memberId ? '#' + e.memberId : '=' + e.name] = e.name;
      });
      if (x.id && wanted && !opts[wanted]) opts[wanted] = wanted.charAt(0) === '#' ? (App.Store.getMemberById(x.outMemberId) || {}).name || '?' : x.outName;
      var keys = Object.keys(opts);
      q('#sw-out').innerHTML = '<option value="">' + (keys.length ? 'Escolha…' : 'Ninguém escalado neste turno') + '</option>' + keys.map(function (k) { return '<option value="' + esc(k) + '"' + (k === wanted ? ' selected' : '') + '>' + esc(opts[k]) + '</option>'; }).join('');
    }
    function sync() {
      q('#sw-name-wrap').style.display = q('#sw-in').value ? 'none' : '';
      previewWarnings(q('#sw-warn'), q('#sw-in').value, q('#sw-date').value, q('#sw-shift').value, chosen().service, chosen().unit);
    }
    ['#sw-service', '#sw-shift', '#sw-date'].forEach(function (sel) { q(sel).addEventListener('change', function () { fillOut(); sync(); }); });
    q('#sw-in').addEventListener('change', sync);
    fillOut();
    sync();
  }

  function openExtraModal(x) {
    x = x || { date: D.todayISO(), shift: 'noite' };
    var root = openForm(x.id ? 'Editar Turno Extra' : 'Turno Extra na Urgência Externa',
      '<div class="form-grid"><div class="form-field"><label for="ex-date">Data</label><input type="date" id="ex-date" class="input" value="' + esc(x.date) + '"></div>' + choice('ex-shift', 'Turno', App.Duty.SHIFTS, x.shift) +
      '<div class="form-field full"><label for="ex-person">Pessoa</label><select id="ex-person" class="input-select">' + peopleOptions(x.memberId, 'Escolha…') + '</select></div>' +
      '<div class="form-field full"><label for="ex-notes">Notas (opcional)</label><input type="text" id="ex-notes" class="input" maxlength="300" value="' + esc(x.notes || '') + '"></div></div><div id="ex-warn"></div>',
      'Guardar', async function () {
        var id = q('#ex-person').value || null;
        var m = id ? App.Store.getMemberById(id) : null;
        await App.Store.saveDuty('shift', { id: x.id, revision: x.revision, service: 'externa', date: q('#ex-date').value, shift: q('#ex-shift').value, memberId: id, personName: m ? m.name : '', notes: q('#ex-notes').value.trim() });
        App.Modals.closeModal();
        App.UI.toast('Turno extra registado.', 'success');
      });
    var q = function (sel) { return root.querySelector(sel); };
    var sync = function () { previewWarnings(q('#ex-warn'), q('#ex-person').value, q('#ex-date').value, q('#ex-shift').value, 'externa'); };
    ['#ex-date', '#ex-shift', '#ex-person'].forEach(function (sel) { q(sel).addEventListener('change', sync); });
    sync();
  }

  // Turno da Urgência Interna: acrescentar («x» sem id), alterar ou remover uma pessoa (v2.25.0).
  function openShiftModal(x) {
    var root = openForm(x.id ? 'Alterar Turno' : 'Acrescentar à Escala',
      '<p style="margin:0;font-size:13.5px;"><strong>Urgência Interna ' + x.unit + ', ' + App.Duty.SHIFTS[x.shift].toLowerCase() + ' de ' + D.formatDatePT(x.date) + '</strong> (' + App.Duty.hours(x.date, x.shift) + ') · ' + x.slot + '.º elemento</p>' +
      '<div class="form-grid"><div class="form-field full"><label for="sh-person">Pessoa</label><select id="sh-person" class="input-select">' + peopleOptions(x.memberId, 'Sem ficha na app', x.unit) + '</select></div>' +
      '<div class="form-field full" id="sh-name-wrap"><label for="sh-name">Nome</label><input type="text" id="sh-name" class="input" maxlength="120" value="' + esc(x.memberId ? '' : x.personName || '') + '"></div></div>' +
      (x.id ? '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-secondary btn-sm" id="sh-swap">Registar troca</button><button type="button" class="btn btn-danger btn-sm" id="sh-del">Remover da escala</button></div>' +
        '<small style="color:var(--text-light);">Altere aqui para corrigir a escala. Se a pessoa estava escalada e trocou com outra, use «Registar troca»: ficam visíveis quem saiu e quem entrou.</small>' : '') + '<div id="sh-warn"></div>',
      'Guardar', async function () {
        var m = App.Store.getMemberById(q('#sh-person').value);
        await App.Store.saveDuty('shift', { id: x.id, revision: x.revision, service: 'interna', unit: x.unit, date: x.date, shift: x.shift, slot: x.slot, memberId: m ? m.id : null, personName: m ? m.name : q('#sh-name').value.trim() });
        App.Modals.closeModal();
        App.UI.toast('Escala atualizada.', 'success');
      });
    var q = function (sel) { return root.querySelector(sel); };
    function sync() {
      q('#sh-name-wrap').style.display = q('#sh-person').value ? 'none' : '';
      previewWarnings(q('#sh-warn'), q('#sh-person').value, x.date, x.shift, 'interna', x.unit);
    }
    q('#sh-person').addEventListener('change', sync);
    sync();
    if (!x.id) return;
    q('#sh-swap').addEventListener('click', function () {
      openSwapModal({ service: 'interna', unit: x.unit, date: x.date, shift: x.shift, outMemberId: x.memberId, outName: x.memberId ? '' : x.personName });
    });
    App.Modals.onSave(q('#sh-del'), async function () {
      try {
        await App.Store.deleteDuty('shift', x.id);
        App.Modals.closeModal();
        App.UI.toast('Pessoa removida da escala.', 'info');
      } catch (err) { App.UI.toast(err.message, 'error'); }
    });
  }

  // Equipas da Urgência Externa de uma pessoa (na ficha) ou de todas (sem «memberId»).
  // «box.saveTyped» grava uma equipa já preenchida mas ainda não acrescentada (ao guardar a ficha ou fechar a janela).
  function renderTeams(box, memberId) {
    if (!box) return;
    box.saveTyped = null;
    var P = App.Store.Permissions;
    var today = D.todayISO();
    var list = App.Store.getState().dutyTeams.filter(function (t) { return (!memberId || t.memberId === memberId) && App.Store.getMemberById(t.memberId); }).sort(function (a, b) {
      return (memberId ? 0 : a.team - b.team) || a.startDate.localeCompare(b.startDate);
    });
    var canAdd = memberId ? P.canManageDutyTeams(memberId) : P.canManageDuty();
    if (memberId && !canAdd && !list.length) { box.innerHTML = ''; return; }
    var rows = list.map(function (t) {
      var ed = P.canManageDutyTeams(t.memberId, t.startDate, t.endDate);
      var now = t.startDate <= today && (!t.endDate || t.endDate >= today);
      return '<tr' + (now ? ' class="assign-current"' : '') + '><td><strong>Equipa ' + t.team + '</strong></td>' + (memberId ? '' : '<td>' + esc(App.Store.getMemberById(t.memberId).name) + '</td>') + '<td>' + D.formatDatePT(t.startDate) + '</td><td>' + (t.endDate ? D.formatDatePT(t.endDate) : '<em>em curso</em>') +
        '</td><td class="assign-actions">' + (ed ? (t.endDate ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-team-end="' + esc(t.id) + '">Terminar</button>') + '<button type="button" class="btn btn-ghost btn-sm" data-team-del="' + esc(t.id) + '">Apagar</button>' : '') + '</td></tr>';
    }).join('');
    box.innerHTML = '<h4 class="assign-title">Equipas da Urgência Externa</h4><div class="table-wrap"><table class="data-table assign-table"><thead><tr><th>Equipa</th>' + (memberId ? '' : '<th>Pessoa</th>') + '<th>Início</th><th>Fim</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5"><em>Sem equipa registada.</em></td></tr>') + '</tbody></table></div>' +
      (canAdd ? '<div class="assign-add">' + (memberId ? '' : '<div class="form-field"><label for="tm-person">Pessoa</label><select id="tm-person" class="input-select">' + peopleOptions('', 'Escolha…') + '</select></div>') +
        '<div class="form-field"><label for="tm-team">Equipa n.º</label><input type="number" id="tm-team" class="input" min="1" max="99" step="1"></div>' +
        '<div class="form-field"><label for="tm-start">Início</label><input type="date" id="tm-start" class="input" value="' + today + '"></div>' +
        '<div class="form-field"><label for="tm-end">Fim (opcional)</label><input type="date" id="tm-end" class="input"></div>' +
        '<div class="form-field"><label>&nbsp;</label><button type="button" class="btn btn-primary btn-sm" id="tm-add">Acrescentar equipa</button></div></div>' +
        '<small style="color:var(--text-light);">Pode pertencer a mais de uma equipa. Para mudar de equipa, termine a atual e acrescente a nova. «Terminar» usa a véspera da data de início acima.</small>' : '');
    var q = function (sel) { return box.querySelector(sel); };
    var act = async function (fn, message) {
      try {
        await fn();
        App.UI.toast(message, 'success');
        renderTeams(box, memberId);
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    };
    if (App.UI && App.UI.enhanceDateInputs) App.UI.enhanceDateInputs(box);
    if (q('#tm-add')) {
      var saveNew = function () {
        return App.Store.saveDuty('team', { memberId: memberId || q('#tm-person').value, team: Number(q('#tm-team').value), startDate: q('#tm-start').value, endDate: q('#tm-end').value || null });
      };
      q('#tm-add').addEventListener('click', function () { act(saveNew, 'Equipa acrescentada.'); });
      box.querySelector('.assign-add').addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT') return;
        ev.preventDefault();
        act(saveNew, 'Equipa acrescentada.');
      });
      box.saveTyped = async function () {
        if (!q('#tm-team').value && !(q('#tm-person') && q('#tm-person').value)) return;
        await saveNew();
        renderTeams(box, memberId);
      };
    }
    box.querySelectorAll('[data-team-end]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = list.find(function (x) { return x.id === b.getAttribute('data-team-end'); });
        var end = D.addDaysISO((q('#tm-start') && q('#tm-start').value) || today, -1);
        act(function () { return App.Store.saveDuty('team', Object.assign({}, t, { endDate: end < t.startDate ? t.startDate : end })); }, 'Equipa terminada.');
      });
    });
    box.querySelectorAll('[data-team-del]').forEach(function (b) {
      b.addEventListener('click', async function () {
        // Janela de confirmação simples: a ficha da pessoa continua aberta por baixo.
        if (!await App.Modals.openConfirmModal({ title: 'Apagar equipa', message: 'Apagar este registo? Os turnos desta equipa deixam de aparecer, também nos meses passados. Se a pessoa mudou de equipa, use «Terminar».', confirmLabel: 'Apagar', danger: true })) return;
        act(function () { return App.Store.deleteDuty('team', b.getAttribute('data-team-del')); }, 'Equipa apagada.');
      });
    });
  }

  function openTeamsModal() {
    App.Modals.openModalHtml('Equipas da Urgência Externa', '<div id="duty-teams-box" class="assign-section"></div>', '<div></div><button type="button" class="btn btn-primary" id="duty-close">Guardar e fechar</button>');
    var root = document.getElementById('modal-root');
    var box = root.querySelector('#duty-teams-box');
    App.Modals.onSave(root.querySelector('#duty-close'), async function () {
      try {
        if (box.saveTyped) await box.saveTyped();
        App.Modals.closeModal();
      } catch (err) { App.UI.toast(err.message, 'error'); }
    });
    renderTeams(box, null);
  }

  // Sem indicação no título: a UI da maioria das pessoas reconhecidas, pela enfermaria.
  function guessUnit(ids) {
    var votes = App.Duty.UNITS.map(function (u) {
      return { id: u.id, n: ids.filter(function (id) { var m = id && App.Store.getMemberById(id); return m && u.wards.indexOf(m.sector) >= 0; }).length };
    }).sort(function (a, b) { return b.n - a.n; });
    return votes[0].n > votes[1].n ? votes[0].id : '';
  }

  // Importação: confirma a correspondência entre os nomes do Excel e as pessoas da app antes de gravar.
  // Com «link», a escala passa a acompanhar essa folha.
  function openImportModal(parsed, link) {
    var key = parsed.year + '-' + D.pad2(parsed.month);
    var names = {};
    parsed.rows.forEach(function (x) {
      var k = App.Duty.normalizeName(x.personName);
      names[k] = names[k] || { name: x.personName, count: 0, match: App.Duty.matchName(x.personName) };
      names[k].count++;
    });
    var order = function (n) { return n.match.sure ? 2 : n.match.memberId ? 1 : 0; };
    var keys = Object.keys(names).sort(function (a, b) { return order(names[a]) - order(names[b]) || a.localeCompare(b); });
    var state = App.Store.getState();
    var suggested = parsed.unit || guessUnit(Object.keys(names).map(function (k) { return names[k].match.memberId; }));
    var title = D.MONTH_NAMES[parsed.month - 1] + ' de ' + parsed.year;
    var root = openForm('Importar Urgência Interna — ' + title,
      '<div class="banner banner-info"><div><strong>' + parsed.rows.length + ' turnos</strong> de ' + keys.length + ' pessoas.' +
      (parsed.missingDays ? ' Faltam ' + parsed.missingDays + ' dia(s) do mês no ficheiro.' : '') + '</div></div>' +
      unitChecks(suggested, 'A que escala pertence?') + '<div id="imp-prev"></div>' +
      '<p style="margin:0;font-size:13px;">Confirme quem é cada pessoa. Os nomes sem ficha ficam na escala, mas sem avisos. A app lembra-se das escolhas na próxima importação.</p>' +
      '<div class="table-wrap" style="max-height:300px;overflow:auto;"><table class="data-table" style="min-width:0;"><thead><tr><th>Nome no Excel</th><th class="num">Turnos</th><th>Pessoa na app</th><th></th></tr></thead><tbody>' + keys.map(function (k, i) {
        var n = names[k];
        return '<tr><td>' + esc(n.name) + '</td><td class="num">' + n.count + '</td><td><select class="input-select" style="width:100%;min-width:0;" data-imp="' + i + '" aria-label="Pessoa correspondente a ' + esc(n.name) + '">' + peopleOptions(n.match.memberId, 'Sem ficha na app') + '</select></td>' +
          '<td>' + (n.match.sure ? '' : '<span class="badge badge-status-pendente">' + (n.match.memberId ? 'Confirmar' : n.match.candidates.length ? 'Vários possíveis' : 'Não encontrado') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><div id="imp-warn"></div>',
      'Importar', async function () {
        var unit = readUnit(root);
        await App.Store.importDutyMonth(key, rows(), unit, link);
        ui.month = key;
        if (pickedUnits().length && pickedUnits().indexOf(unit) < 0) toggleUnit(unit);
        App.Modals.closeModal();
        App.UI.toast('Escala importada: ' + title.toLowerCase() + '.', 'success');
        App.Router.navigate('escalas');
      });
    function rows() {
      var ids = {};
      root.querySelectorAll('[data-imp]').forEach(function (el) { ids[keys[Number(el.getAttribute('data-imp'))]] = el.value || null; });
      return parsed.rows.map(function (x) { return Object.assign({}, x, { memberId: ids[App.Duty.normalizeName(x.personName)] || null }); });
    }
    // Avisos da escala tal como ficaria, com a urgência externa e as trocas já registadas.
    function preview() {
      var unit = readUnit(root);
      var previous = unit ? unitCount(unit, key) : 0;
      root.querySelector('#imp-prev').innerHTML = previous ? '<div class="banner banner-warning"><div>Substitui a escala da ' + unit + ' já registada neste mês (' + previous + ' turnos), incluindo o que tenha sido alterado à mão na app. As trocas registadas mantêm-se.' + (!link && linkOf(unit, key) ? ' <strong>Esta UI deixa de acompanhar a folha do Google.</strong>' : '') + '</div></div>' : '';
      var from = key + '-01';
      var to = key + '-' + D.pad2(new Date(Date.UTC(parsed.year, parsed.month, 0)).getUTCDate());
      var fresh = rows().map(function (x) { return { id: '', service: 'interna', unit: unit, date: x.date, shift: x.shift, slot: x.slot, memberId: x.memberId, personName: x.personName }; });
      var kept = state.dutyShifts;
      state.dutyShifts = kept.filter(function (x) { return x.service !== 'interna' || x.unit !== unit || x.date.slice(0, 7) !== key; }).concat(fresh);
      var found;
      try { found = App.Duty.warnings(from, to); } finally { state.dutyShifts = kept; }
      root.querySelector('#imp-warn').innerHTML = found.length
        ? '<div class="banner banner-warning"><div><strong>⚠ ' + found.length + ' aviso(s).</strong> Pode importar na mesma.<ul style="margin:6px 0 0 18px;padding:0;max-height:160px;overflow:auto;">' + found.map(function (w) { return '<li><strong>' + esc(w.name) + '</strong> · ' + esc(w.text) + '</li>'; }).join('') + '</ul></div></div>'
        : '<div class="banner banner-info"><div>Sem avisos.</div></div>';
    }
    bindUnitChecks(root, preview);
    root.querySelectorAll('[data-imp]').forEach(function (el) { el.addEventListener('change', preview); });
    preview();
  }

  function openClearModal() {
    var root = openForm('Apagar uma Escala de ' + range().label, unitChecks('', 'Que escala da Urgência Interna quer apagar?') +
      '<p style="margin:0;font-size:13px;">Apaga todos os turnos dessa UI neste mês, incluindo o que tenha sido alterado à mão. Pode voltar a importá-la. As trocas registadas mantêm-se.</p>',
      'Apagar', async function () {
        var unit = readUnit(root);
        if (!unit) throw new Error('Escolha a UI.');
        if (!unitCount(unit, month())) throw new Error('A ' + unit + ' não tem turnos neste mês.');
        await App.Store.importDutyMonth(month(), [], unit);
        App.Modals.closeModal();
        App.UI.toast('Escala apagada: ' + unit + '.', 'info');
      });
    root.querySelector('#duty-save').classList.replace('btn-primary', 'btn-danger');
    bindUnitChecks(root);
  }

  // Importação a partir da ligação de uma folha do Google (v2.25.0). A folha tem de estar partilhada por ligação.
  function openLinkModal() {
    var root = openForm('Importar de uma Ligação do Google Drive',
      '<div class="form-field"><label for="lk-url">Ligação da folha</label><input type="url" id="lk-url" class="input" placeholder="https://docs.google.com/spreadsheets/d/…" autocomplete="off"></div>' +
      '<div class="banner banner-info"><div>No Google Drive, a folha tem de estar partilhada com <strong>Qualquer pessoa com o link</strong>. Enquanto estiver, quem tiver a ligação consegue ler os nomes e os turnos.' + (App.Store.getState().mode === 'cloud' ? ' A app passa a acompanhar a folha: as alterações que nela fizer entram na escala quando alguém abre a app ou carrega em <strong>Atualizar agora</strong>. Se restringir o acesso, a escala fica como estava.' : '') + '</div></div>',
      'Continuar', async function () {
        var link = root.querySelector('#lk-url').value;
        openImportModal(await App.Duty.parseWorkbook(await App.Duty.fetchSheet(link)), App.Duty.sheetUrl(link));
      });
    root.querySelector('#lk-url').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); root.querySelector('#duty-save').click(); }
    });
    root.querySelector('#lk-url').focus();
  }

  // Títulos das colunas sempre visíveis: uma tabela que caiba na largura acompanha o scroll da página; as outras (telemóvel,
  // janelas estreitas) têm scroll próprio, porque um elemento com scroll horizontal não deixa fixar os títulos na página.
  function layout(container) {
    var bar = container.querySelector('.duty-bar');
    if (!bar || !bar.getBoundingClientRect) return;
    var topbar = document.querySelector('.topbar');
    var top = topbar ? Math.round(topbar.getBoundingClientRect().height) : 0;
    var pinned = global.innerWidth >= 1024 && global.innerHeight >= 620;
    bar.classList.toggle('pinned', pinned);
    container.style.setProperty('--duty-top', top + 'px');
    container.style.setProperty('--duty-head', top + (pinned ? Math.round(bar.getBoundingClientRect().height) : 0) + 'px');
    container.querySelectorAll('.duty-sticky').forEach(function (wrap) {
      var table = wrap.querySelector('table');
      wrap.classList.add('fits');
      wrap.classList.toggle('fits', table.offsetWidth <= wrap.clientWidth);
      table.style.setProperty('--duty-row', table.tHead.rows[0].getBoundingClientRect().height + 'px');
    });
  }
  if (global.addEventListener) global.addEventListener('resize', function () {
    var bar = document.querySelector('.duty-bar');
    if (bar) layout(bar.closest('.stack-md').parentNode);
  });

  function bind(container, redraw) {
    var q = function (sel) { return container.querySelector(sel); };
    var click = function (sel, fn) { if (q(sel)) q(sel).addEventListener('click', fn); };
    var state = App.Store.getState();
    click('#duty-prev', function () { shiftMonth(-1); redraw(); });
    click('#duty-next', function () { shiftMonth(1); redraw(); });
    click('#duty-today', function () { ui.month = null; redraw(); });
    ['#duty-month', '#duty-year'].forEach(function (sel) {
      if (q(sel)) q(sel).addEventListener('change', function () { ui.month = q('#duty-year').value + '-' + q('#duty-month').value; redraw(); });
    });
    var openTab = function (id) {
      ui.tab = id;
      redraw();
      if (global.scrollTo) global.scrollTo(0, 0);
    };
    container.querySelectorAll('[data-duty-tab]').forEach(function (b) { b.addEventListener('click', function () { openTab(b.getAttribute('data-duty-tab')); }); });
    container.querySelectorAll('[data-duty-sort]').forEach(function (th) {
      var by = th.getAttribute('data-duty-sort');
      var sort = function () {
        ui.sort = { by: by, desc: ui.sort.by === by ? !ui.sort.desc : by !== 'name' };
        redraw();
        var again = document.querySelector('[data-duty-sort="' + by + '"]');
        if (again) again.focus({ preventScroll: true });
      };
      th.addEventListener('click', sort);
      th.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); sort(); } });
    });
    container.querySelectorAll('[data-duty-unit]').forEach(function (b) { b.addEventListener('click', function () { toggleUnit(b.getAttribute('data-duty-unit')); redraw(); }); });
    layout(container);
    click('#duty-teams', openTeamsModal);
    click('#duty-refresh', async function () {
      q('#duty-refresh').disabled = true;
      try {
        var res = await App.Store.refreshDutySheets(true);
        App.UI.toast(res.changed ? 'Escalas atualizadas: ' + res.changed + (res.changed === 1 ? ' turno alterado.' : ' turnos alterados.')
          : res.failed ? 'Não foi possível ler ' + (res.failed === 1 ? 'uma das folhas' : res.failed + ' folhas') + '. A escala mantém-se como estava.' : 'As escalas estão atualizadas.', res.failed ? 'warning' : 'success');
      } catch (err) { App.UI.toast(err.message, 'error'); }
      if (q('#duty-refresh')) q('#duty-refresh').disabled = false;
    });
    container.querySelectorAll('[data-duty-name]').forEach(function (b) { b.addEventListener('click', function () { openNameModal(b.getAttribute('data-duty-name')); }); });
    App.Store.autoRefreshDutySheets();
    click('#duty-link', openLinkModal);
    click('#duty-new-swap', function () { openSwapModal(null); });
    click('#duty-new-extra', function () { openExtraModal(null); });
    click('#duty-clear', openClearModal);
    if (q('#duty-person')) q('#duty-person').addEventListener('change', function () { ui.person = q('#duty-person').value; redraw(); });
    if (q('#duty-file')) q('#duty-file').addEventListener('change', async function () {
      var file = q('#duty-file').files[0];
      if (!file) return;
      try {
        openImportModal(await App.Duty.parseWorkbook(await file.arrayBuffer()));
      } catch (err) { App.UI.toast(err.message, 'error'); }
      if (q('#duty-file')) q('#duty-file').value = '';
    });
    container.querySelectorAll('[data-duty-person]').forEach(function (b) {
      b.addEventListener('click', function () { ui.person = b.getAttribute('data-duty-person'); openTab('escala'); });
    });
    var find = function (kind, id) { return (kind === 'swap' ? state.dutySwaps : state.dutyShifts).find(function (x) { return x.id === id; }); };
    container.querySelectorAll('[data-duty]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-duty').split('~');
        var ref = p.slice(3).join('~');
        if (ref.charAt(0) === 'S') return openSwapModal(find('swap', ref.slice(1)));
        if (ref.charAt(0) === 'X') return openExtraModal(find('shift', ref.slice(1)));
        if (ref.charAt(0) === 'I') return openShiftModal(find('shift', ref.slice(1)));
        var cut = ref.indexOf('|');
        openSwapModal({ service: p[0], date: p[1], shift: p[2], outMemberId: ref.slice(1, cut) || null, outName: ref.slice(1, cut) ? '' : ref.slice(cut + 1) });
      });
    });
    container.querySelectorAll('[data-duty-add]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-duty-add').split('~');
        openShiftModal({ date: p[0], shift: p[1], slot: Number(p[2]), unit: p[3] });
      });
    });
    container.querySelectorAll('[data-duty-edit]').forEach(function (b) {
      b.addEventListener('click', function () { var p = b.getAttribute('data-duty-edit').split('|'); (p[0] === 'swap' ? openSwapModal : openExtraModal)(find(p[0], p[1])); });
    });
    container.querySelectorAll('[data-duty-del]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var p = b.getAttribute('data-duty-del').split('|');
        if (!await App.Modals.openConfirmModal({ title: p[0] === 'swap' ? 'Apagar troca' : 'Apagar turno extra', message: p[0] === 'swap' ? 'Apagar esta troca? A escala volta a mostrar quem lá estava.' : 'Apagar este turno extra?', confirmLabel: 'Apagar', danger: true })) return;
        try {
          await App.Store.deleteDuty(p[0], p[1]);
          App.UI.toast('Apagado.', 'info');
        } catch (err) { App.UI.toast(err.message, 'error'); }
      });
    });
  }

  // Cartão do dia, na vista Diário dos Calendários.
  function dayCard(iso) {
    if (!App.Store.Permissions.canViewDuty()) return '';
    var entries = App.Duty.list(iso, iso);
    var warn = warnIndex(App.Duty.warnings(iso, iso));
    if (!entries.length) return '';
    var groups = {};
    entries.forEach(function (e) { var k = (e.unit || e.service) + e.shift; (groups[k] = groups[k] || { e: e, items: [] }).items.push(e); });
    return '<div class="card"><div class="card-header"><h3 class="card-title">Urgência</h3></div><div class="duty-day">' + Object.keys(groups).map(function (k) {
      var g = groups[k];
      return '<div><strong>' + App.Duty.serviceLabel(g.e) + ' · ' + App.Duty.SHIFTS[g.e.shift] + '</strong> <small>' + App.Duty.hours(iso, g.e.shift) + '</small><div>' + g.items.map(function (e) { return chip(e, warn, false); }).join(' ') + '</div></div>';
    }).join('') + '</div></div>';
  }

  App.Views.Escalas = { newSwap: function () { openSwapModal(null); }, showMonth: function (key, tab) { ui.month = key; if (tab) ui.tab = tab; }, render: render, bind: bind, dayCard: dayCard, unknownNames: unknownNames, renderTeams: renderTeams, openImportModal: openImportModal };
})(typeof window !== 'undefined' ? window : this);
