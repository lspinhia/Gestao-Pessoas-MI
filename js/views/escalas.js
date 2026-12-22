// Separador «Escalas» (v2.23.0): urgências interna e externa de cada mês, avisos, trocas, turnos extra, equipas e importação.
// O cálculo está em App.Duty (js/duty.js) e as gravações em App.Store.
(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  App.Views = App.Views || {};
  var D = App.Dates;
  var esc = function (s) { return App.escapeHtml(s); };
  var ui = { month: null, person: '' };
  var WEEK = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

  function month() {
    if (!ui.month) ui.month = D.todayISO().slice(0, 7);
    return ui.month;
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

  function personLabel(e) {
    return e.name || 'Pessoa de fora do Serviço';
  }

  function swapTip(e) {
    return e.swap ? 'Troca: sai ' + e.outName + ', entra ' + personLabel(e) + (e.swap.notes ? ' (' + e.swap.notes + ')' : '') : '';
  }

  // Um nome na escala, com a marca de aviso (⚠), de troca (⇄) ou de turno extra (+).
  function chip(e, warn, canManage) {
    var texts = (warn[e.memberId + '|' + e.iso + '|' + e.shift] || []).slice();
    var tip = texts.map(function (t) { return '⚠ ' + t; }).concat(e.swap ? ['⇄ ' + swapTip(e)] : []).concat(e.kind === 'extra' ? ['Turno extra' + (e.notes ? ': ' + e.notes : '')] : []).join(' · ');
    var dim = ui.person && e.memberId !== ui.person;
    var cls = 'duty-chip' + (texts.length ? ' duty-warn' : '') + (e.swap ? ' duty-swap' : '') + (!e.memberId ? ' duty-out' : '') + (dim ? ' duty-dim' : '');
    var inner = esc(personLabel(e)) + (e.kind === 'extra' ? ' <small>extra</small>' : '') + (e.swap ? ' ⇄' : '') + (texts.length ? ' <span class="over-mark">⚠</span>' : '');
    var attrs = ' class="' + cls + '"' + (tip ? ' data-tooltip="' + esc(tip) + '"' : '');
    if (!canManage || e.kind === 'troca') return '<span' + attrs + '>' + inner + '</span>';
    return '<button type="button"' + attrs + ' data-duty="' + esc([e.service, e.iso, e.shift, e.swap ? 'S' + e.swap.id : e.shiftId && e.kind === 'extra' ? 'X' + e.shiftId : 'P' + (e.memberId || '') + '|' + e.name].join('~')) + '">' + inner + '</button>';
  }

  function warnIndex(list) {
    var idx = {};
    list.forEach(function (w) { w.keys.forEach(function (k) { (idx[k] = idx[k] || []).push(w.text); }); });
    return idx;
  }

  function monthTable(entries, warn, r, canManage) {
    var slots = entries.reduce(function (n, e) { return e.service === 'interna' ? Math.max(n, e.slot || 0) : n; }, 3);
    var today = D.todayISO();
    var by = {};
    entries.forEach(function (e) { var k = e.iso + e.service + e.shift; (by[k] = by[k] || []).push(e); });
    var rows = D.eachDayBetween(r.from, r.to).map(function (iso) {
      var teams = App.Duty.teamsOn(iso);
      var work = App.Duty.isWorkday(iso);
      var hol = D.getHoliday(iso, App.Store.getState().settings.customHolidays || []);
      var internal = function (shift) {
        var list = by[iso + 'interna' + shift] || [];
        var cells = '';
        for (var n = 1; n <= slots; n++) {
          var e = list.find(function (x) { return x.slot === n; });
          cells += '<td' + (n === 1 ? ' class="duty-first"' : '') + '>' + (e ? chip(e, warn, canManage) : '') + '</td>';
        }
        return cells;
      };
      var external = function (shift) {
        var list = by[iso + 'externa' + shift] || [];
        return '<td class="duty-first">' + (teams && teams[shift] ? '<span class="duty-team">Equipa ' + teams[shift] + '</span> ' : (shift === 'dia' && work ? '<span class="duty-none">—</span>' : '')) +
          list.map(function (e) { return chip(e, warn, canManage); }).join(' ') + '</td>';
      };
      return '<tr class="' + (work ? '' : 'duty-off') + (iso === today ? ' duty-today' : '') + '"><th scope="row"' + (hol ? ' data-tooltip="' + esc(hol.name) + '"' : '') + '>' + Number(iso.slice(8)) + ' <small>' +
        WEEK[(new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7] + (hol ? ' ★' : '') + '</small></th>' + internal('dia') + internal('noite') + external('dia') + external('noite') + '</tr>';
    }).join('');
    var nums = function () { var h = ''; for (var n = 1; n <= slots; n++) h += '<th' + (n === 1 ? ' class="duty-first"' : '') + '>' + n + '.º</th>'; return h; };
    return '<div class="table-wrap duty-wrap"><table class="data-table duty-table"><thead><tr><th rowspan="2">Dia</th><th colspan="' + slots + '" class="duty-first">Interna · Dia</th><th colspan="' + slots + '" class="duty-first">Interna · Noite</th>' +
      '<th rowspan="2" class="duty-first">Externa · Dia</th><th rowspan="2" class="duty-first">Externa · Noite</th></tr><tr>' + nums() + nums() + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="duty-legend">Dia: 14-20h nos dias úteis; 8-20h nos fins de semana, feriados e tolerâncias. Noite: 20-8h. ★ feriado · ⇄ troca · ⚠ aviso' + (canManage ? ' · Clique num nome para registar uma troca.' : '') + '</p>';
  }

  // Turnos de cada pessoa no mês.
  function totalsTable(entries, warnings) {
    var by = {};
    entries.forEach(function (e) {
      if (!e.memberId) return;
      var t = by[e.memberId] = by[e.memberId] || { id: e.memberId, name: e.name, internadia: 0, internanoite: 0, externadia: 0, externanoite: 0, off: 0, total: 0, warn: 0 };
      t[e.service + e.shift]++;
      t.total++;
      if (!App.Duty.isWorkday(e.iso)) t.off++;
    });
    warnings.forEach(function (w) { if (by[w.memberId]) by[w.memberId].warn++; });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'pt'); });
    if (!list.length) return '';
    return '<div class="card"><div class="card-header"><h3 class="card-title">Turnos por Pessoa</h3></div><div class="table-wrap" style="max-height:420px;overflow:auto;"><table class="data-table"><thead><tr><th>Pessoa</th>' +
      '<th class="num">Interna, dia</th><th class="num">Interna, noite</th><th class="num">Externa, dia</th><th class="num">Externa, noite</th><th class="num">Em dias não úteis</th><th class="num">Total</th><th class="num">Avisos</th></tr></thead><tbody>' +
      list.map(function (t) {
        return '<tr' + (t.warn ? ' class="row-over"' : '') + '><td><button type="button" class="member-name-link" data-duty-person="' + esc(t.id) + '">' + esc(t.name) + '</button></td><td class="num">' + [t.internadia, t.internanoite, t.externadia, t.externanoite, t.off].join('</td><td class="num">') +
          '</td><td class="num"><strong>' + t.total + '</strong></td><td class="num">' + (t.warn ? '<span class="badge badge-over">⚠ ' + t.warn + '</span>' : '0') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function changesCard(r, stale) {
    var s = App.Store.getState();
    var inMonth = function (x) { return x.date >= r.from && x.date <= r.to; };
    var nm = function (id, name) { var m = id ? App.Store.getMemberById(id) : null; return esc(m ? m.name : name || 'Pessoa de fora do Serviço'); };
    var line = function (x, kind, what) {
      return { date: x.date, html: '<tr><td>' + D.formatDatePT(x.date) + '</td><td>' + App.Duty.SERVICES[x.service] + ', ' + App.Duty.SHIFTS[x.shift].toLowerCase() + '</td><td>' + what + '</td><td>' + esc(x.notes || '') +
        '</td><td class="assign-actions"><button type="button" class="btn btn-ghost btn-sm" data-duty-edit="' + kind + '|' + esc(x.id) + '">Editar</button><button type="button" class="btn btn-ghost btn-sm" data-duty-del="' + kind + '|' + esc(x.id) + '">Apagar</button></td></tr>' };
    };
    var rows = s.dutySwaps.filter(inMonth).map(function (w) {
      return line(w, 'swap', 'Sai <strong>' + nm(w.outMemberId, w.outName) + '</strong>, entra <strong>' + nm(w.inMemberId, w.inName) + '</strong>' +
        (stale.indexOf(w) >= 0 ? ' <span class="badge badge-over" data-tooltip="Quem sai não está escalado neste turno. Pode ter mudado com uma nova importação: confirme e apague, se já não for precisa.">⚠ Sem efeito</span>' : ''));
    }).concat(s.dutyShifts.filter(function (x) { return x.service === 'externa' && inMonth(x); }).map(function (x) {
      return line(x, 'shift', 'Turno extra: <strong>' + nm(x.memberId, x.personName) + '</strong>');
    })).sort(function (a, b) { return a.date.localeCompare(b.date); });
    return '<div class="card"><div class="card-header"><h3 class="card-title">Trocas e Turnos Extra</h3><div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-secondary btn-sm" id="duty-new-swap">Registar troca</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="duty-new-extra">Turno extra na externa</button></div></div>' +
      (rows.length ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Turno</th><th>Alteração</th><th>Notas</th><th></th></tr></thead><tbody>' + rows.map(function (x) { return x.html; }).join('') + '</tbody></table></div>'
        : '<div class="empty-state">Sem trocas nem turnos extra neste mês.</div>') + '</div>';
  }

  // Quem só vê os seus turnos.
  function ownTable(entries, warn) {
    var many = App.Store.getCurrentUser().role === 'consulta';
    if (!entries.length) return '<div class="empty-state">Sem turnos de urgência neste mês.</div>';
    return '<div class="table-wrap"><table class="data-table"><thead><tr><th>Data</th><th>Turno</th><th>Horário</th>' + (many ? '<th>Pessoa</th>' : '') + '<th></th></tr></thead><tbody>' + entries.map(function (e) {
      var texts = warn[e.memberId + '|' + e.iso + '|' + e.shift] || [];
      var me = App.Store.getCurrentUser().id;
      var left = e.swap && e.swap.outMemberId === me;
      return '<tr' + (texts.length ? ' class="row-over"' : '') + '><td>' + D.formatDatePT(e.iso) + ' <small>' + WEEK[(new Date(e.iso + 'T00:00:00Z').getUTCDay() + 6) % 7] + '</small></td><td>' + App.Duty.SERVICES[e.service] + ', ' + App.Duty.SHIFTS[e.shift].toLowerCase() +
        (e.team ? ' (equipa ' + e.team + ')' : '') + '</td><td>' + App.Duty.hours(e.iso, e.shift) + '</td>' + (many ? '<td>' + esc(personLabel(e)) + '</td>' : '') + '<td>' + (left ? '<span class="badge">Trocado: não faz este turno</span> ' : '') + (e.swap ? esc(swapTip(e)) : '') + (e.kind === 'extra' ? 'Turno extra' : '') +
        texts.map(function (t) { return '<div><span class="over-mark">⚠</span> ' + esc(t) + '</div>'; }).join('') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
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
    var hasInternal = s.dutyShifts.some(function (x) { return x.service === 'interna' && x.date.slice(0, 7) === month(); });
    var people = {};
    entries.forEach(function (e) { if (e.memberId) people[e.memberId] = e.name; });
    var opts = Object.keys(people).sort(function (a, b) { return people[a].localeCompare(people[b], 'pt'); });
    if (ui.person && !people[ui.person]) ui.person = '';
    var shown = warnings.filter(function (w) { return !ui.person || w.memberId === ui.person; });
    return '<div class="stack-md"><div class="card"><div class="card-header" style="margin-bottom:0;"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<button type="button" class="btn btn-secondary btn-sm" id="duty-prev" aria-label="Mês anterior">◀</button><strong style="min-width:140px;text-align:center;">' + r.label + '</strong><button type="button" class="btn btn-secondary btn-sm" id="duty-next" aria-label="Mês seguinte">▶</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="duty-today">Hoje</button>' +
      (all ? '<select id="duty-person" class="input-select" aria-label="Pessoa"><option value="">Todas as pessoas</option>' + opts.map(function (id) { return '<option value="' + esc(id) + '"' + (id === ui.person ? ' selected' : '') + '>' + esc(people[id]) + '</option>'; }).join('') + '</select>' : '') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + (all ? '<button type="button" class="btn btn-secondary btn-sm" id="duty-teams">Equipas da externa</button>' : '') +
      (canManage ? (hasInternal ? '<button type="button" class="btn btn-ghost btn-sm" id="duty-clear">Apagar a interna deste mês</button>' : '') +
        '<label class="btn btn-primary btn-sm" style="cursor:pointer;" data-tooltip="Escala da Urgência Interna, um mês por ficheiro. Substitui a escala desse mês; as trocas mantêm-se.">Importar Excel<input type="file" id="duty-file" accept=".xlsx" class="hidden"></label>' : '') + '</div></div></div>' +
      (all && !s.dutyRotation ? '<div class="banner banner-warning"><div>Falta a rotação das equipas da Urgência Externa: enquanto não for carregada no Supabase, só aparecem os turnos extra.</div></div>' : '') +
      (all && s.dutyRotation && !s.dutyTeams.length ? '<div class="banner banner-info"><div>Ainda ninguém tem equipa da Urgência Externa. Indique-as em <strong>Equipas da externa</strong> ou na ficha de cada pessoa.</div></div>' : '') +
      (all && !hasInternal ? '<div class="banner banner-info"><div>A escala da Urgência Interna de ' + r.label.toLowerCase() + ' ainda não foi importada.</div></div>' : '') +
      (all && shown.length ? '<div class="card duty-warnings"><div class="card-header"><h3 class="card-title">⚠ Avisos (' + shown.length + ')</h3></div><ul>' + shown.map(function (w) {
        return '<li><strong>' + esc(w.name) + '</strong> · ' + esc(w.text) + '</li>';
      }).join('') + '</ul></div>' : '') +
      '<div class="card"><div class="card-header"><h3 class="card-title">' + (all ? 'Escala de ' : 'Os Meus Turnos de ') + r.label + '</h3></div>' + (all ? monthTable(entries, warn, r, canManage) : ownTable(entries, warn)) + '</div>' +
      (canManage ? changesCard(r, stale) : '') + (all ? totalsTable(entries, shown) : '') + '</div>';
  }

  // ---------------------------------------------------------------------------
  // Janelas
  // ---------------------------------------------------------------------------
  function peopleOptions(selected, first) {
    var list = App.Store.getActiveMembers().filter(function (m) { return (m.teamMember !== false && !App.isStudentCategory(m.category)) || m.id === selected; })
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'pt'); });
    return '<option value="">' + esc(first) + '</option>' + list.map(function (m) {
      return '<option value="' + esc(m.id) + '"' + (m.id === selected ? ' selected' : '') + '>' + esc(m.name) + ' (' + esc(m.sector) + ')</option>';
    }).join('');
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
  function previewWarnings(box, memberId, date, shift, service) {
    if (!memberId || !date) { box.innerHTML = ''; return; }
    var list = App.Duty.list(D.addDaysISO(date, -7), D.addDaysISO(date, 7));
    if (!list.some(function (e) { return e.memberId === memberId && e.iso === date && e.shift === shift && e.service === service; })) {
      list.push({ iso: date, shift: shift, service: service, memberId: memberId, name: '' });
    }
    var found = App.Duty.warningsFor(list).filter(function (w) { return w.keys.indexOf(memberId + '|' + date + '|' + shift) >= 0; });
    box.innerHTML = found.map(function (w) { return '<div class="banner banner-warning"><div>⚠ ' + esc(w.text) + '. Pode gravar na mesma.</div></div>'; }).join('');
  }

  // Trocas: «x» é uma troca existente ou o turno em que se clicou.
  function openSwapModal(x) {
    x = x || { service: 'interna', date: D.todayISO(), shift: 'noite' };
    var root = openForm(x.id ? 'Editar Troca' : 'Registar Troca',
      '<div class="form-grid">' + choice('sw-service', 'Urgência', { interna: 'Interna', externa: 'Externa' }, x.service) + choice('sw-shift', 'Turno', App.Duty.SHIFTS, x.shift) +
      '<div class="form-field full"><label for="sw-date">Data</label><input type="date" id="sw-date" class="input" value="' + esc(x.date) + '"></div>' +
      '<div class="form-field full"><label for="sw-out">Quem sai</label><select id="sw-out" class="input-select"></select></div>' +
      '<div class="form-field full"><label for="sw-in">Quem entra</label><select id="sw-in" class="input-select">' + peopleOptions(x.inMemberId, 'Pessoa de fora do Serviço') + '</select></div>' +
      '<div class="form-field full" id="sw-name-wrap"><label for="sw-name">Nome de quem entra (opcional)</label><input type="text" id="sw-name" class="input" maxlength="120" value="' + esc(x.inName || '') + '"></div>' +
      '<div class="form-field full"><label for="sw-notes">Notas (opcional)</label><input type="text" id="sw-notes" class="input" maxlength="300" value="' + esc(x.notes || '') + '"></div></div><div id="sw-warn"></div>',
      'Guardar', async function (rt) {
        var out = rt.querySelector('#sw-out').value;
        if (!out) throw new Error('Escolha quem sai.');
        var inId = rt.querySelector('#sw-in').value || null;
        await App.Store.saveDuty('swap', { id: x.id, revision: x.revision, service: q('#sw-service').value, shift: q('#sw-shift').value, date: q('#sw-date').value,
          outMemberId: out.charAt(0) === '#' ? out.slice(1) : null, outName: out.charAt(0) === '#' ? '' : out.slice(1),
          inMemberId: inId, inName: inId ? '' : q('#sw-name').value.trim(), notes: q('#sw-notes').value.trim() });
        App.Modals.closeModal();
        App.UI.toast('Troca registada.', 'success');
      });
    var q = function (sel) { return root.querySelector(sel); };
    var wanted = x.outMemberId ? '#' + x.outMemberId : x.outName ? '=' + x.outName : '';
    // Só pode sair quem está escalado nesse turno.
    function fillOut() {
      var date = q('#sw-date').value;
      var opts = {};
      if (date) App.Duty.list(date, date).forEach(function (e) {
        if (e.service !== q('#sw-service').value || e.shift !== q('#sw-shift').value) return;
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
      previewWarnings(q('#sw-warn'), q('#sw-in').value, q('#sw-date').value, q('#sw-shift').value, q('#sw-service').value);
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

  // Equipas da Urgência Externa de uma pessoa (na ficha) ou de todas (sem «memberId»).
  function renderTeams(box, memberId) {
    if (!box) return;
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
    if (q('#tm-add')) q('#tm-add').addEventListener('click', function () {
      act(function () {
        return App.Store.saveDuty('team', { memberId: memberId || q('#tm-person').value, team: Number(q('#tm-team').value), startDate: q('#tm-start').value, endDate: q('#tm-end').value || null });
      }, 'Equipa acrescentada.');
    });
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
    App.Modals.openModalHtml('Equipas da Urgência Externa', '<div id="duty-teams-box" class="assign-section"></div>', '<div></div><button type="button" class="btn btn-secondary" id="duty-close">Fechar</button>');
    var root = document.getElementById('modal-root');
    root.querySelector('#duty-close').addEventListener('click', App.Modals.closeModal);
    renderTeams(root.querySelector('#duty-teams-box'), null);
  }

  // Importação: confirma a correspondência entre os nomes do Excel e as pessoas da app antes de gravar.
  function openImportModal(parsed) {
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
    var previous = state.dutyShifts.filter(function (x) { return x.service === 'interna' && x.date.slice(0, 7) === key; }).length;
    var title = D.MONTH_NAMES[parsed.month - 1] + ' de ' + parsed.year;
    var root = openForm('Importar Urgência Interna — ' + title,
      '<div class="banner banner-info"><div><strong>' + parsed.rows.length + ' turnos</strong> de ' + keys.length + ' pessoas.' + (previous ? ' Substitui a escala deste mês já importada (' + previous + ' turnos). As trocas registadas mantêm-se.' : '') +
      (parsed.missingDays ? ' Faltam ' + parsed.missingDays + ' dia(s) do mês no ficheiro.' : '') + '</div></div>' +
      '<p style="margin:0;font-size:13px;">Confirme quem é cada pessoa. Os nomes sem ficha ficam na escala, mas sem avisos. A app lembra-se das escolhas na próxima importação.</p>' +
      '<div class="table-wrap" style="max-height:300px;overflow:auto;"><table class="data-table" style="min-width:0;"><thead><tr><th>Nome no Excel</th><th class="num">Turnos</th><th>Pessoa na app</th><th></th></tr></thead><tbody>' + keys.map(function (k, i) {
        var n = names[k];
        return '<tr><td>' + esc(n.name) + '</td><td class="num">' + n.count + '</td><td><select class="input-select" style="width:100%;min-width:0;" data-imp="' + i + '" aria-label="Pessoa correspondente a ' + esc(n.name) + '">' + peopleOptions(n.match.memberId, 'Sem ficha na app') + '</select></td>' +
          '<td>' + (n.match.sure ? '' : '<span class="badge badge-status-pendente">' + (n.match.memberId ? 'Confirmar' : n.match.candidates.length ? 'Vários possíveis' : 'Não encontrado') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><div id="imp-warn"></div>',
      'Importar', async function () {
        await App.Store.importDutyMonth(key, rows());
        ui.month = key;
        App.Modals.closeModal();
        App.UI.toast('Escala de ' + title.toLowerCase() + ' importada.', 'success');
        App.Router.navigate('escalas');
      });
    function rows() {
      var ids = {};
      root.querySelectorAll('[data-imp]').forEach(function (el) { ids[keys[Number(el.getAttribute('data-imp'))]] = el.value || null; });
      return parsed.rows.map(function (x) { return Object.assign({}, x, { memberId: ids[App.Duty.normalizeName(x.personName)] || null }); });
    }
    // Avisos da escala tal como ficaria, com a urgência externa e as trocas já registadas.
    function preview() {
      var from = key + '-01';
      var to = key + '-' + D.pad2(new Date(Date.UTC(parsed.year, parsed.month, 0)).getUTCDate());
      var fresh = rows().map(function (x) { return { id: '', service: 'interna', date: x.date, shift: x.shift, slot: x.slot, memberId: x.memberId, personName: x.personName }; });
      var kept = state.dutyShifts;
      state.dutyShifts = kept.filter(function (x) { return x.service !== 'interna' || x.date.slice(0, 7) !== key; }).concat(fresh);
      var found;
      try { found = App.Duty.warnings(from, to); } finally { state.dutyShifts = kept; }
      root.querySelector('#imp-warn').innerHTML = found.length
        ? '<div class="banner banner-warning"><div><strong>⚠ ' + found.length + ' aviso(s).</strong> Pode importar na mesma.<ul style="margin:6px 0 0 18px;padding:0;max-height:160px;overflow:auto;">' + found.map(function (w) { return '<li><strong>' + esc(w.name) + '</strong> · ' + esc(w.text) + '</li>'; }).join('') + '</ul></div></div>'
        : '<div class="banner banner-info"><div>Sem avisos.</div></div>';
    }
    root.querySelectorAll('[data-imp]').forEach(function (el) { el.addEventListener('change', preview); });
    preview();
  }

  function bind(container, redraw) {
    var q = function (sel) { return container.querySelector(sel); };
    var click = function (sel, fn) { if (q(sel)) q(sel).addEventListener('click', fn); };
    var state = App.Store.getState();
    click('#duty-prev', function () { shiftMonth(-1); redraw(); });
    click('#duty-next', function () { shiftMonth(1); redraw(); });
    click('#duty-today', function () { ui.month = null; redraw(); });
    click('#duty-teams', openTeamsModal);
    click('#duty-new-swap', function () { openSwapModal(null); });
    click('#duty-new-extra', function () { openExtraModal(null); });
    click('#duty-clear', async function () {
      if (!await App.Modals.openConfirmModal({ title: 'Apagar a escala', message: 'Apagar a escala da Urgência Interna de ' + range().label.toLowerCase() + '? Pode voltar a importá-la do Excel. As trocas registadas mantêm-se.', confirmLabel: 'Apagar', danger: true })) return;
      try {
        await App.Store.importDutyMonth(month(), []);
        App.UI.toast('Escala apagada.', 'info');
      } catch (err) { App.UI.toast(err.message, 'error'); }
    });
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
      b.addEventListener('click', function () { var id = b.getAttribute('data-duty-person'); ui.person = ui.person === id ? '' : id; redraw(); });
    });
    var find = function (kind, id) { return (kind === 'swap' ? state.dutySwaps : state.dutyShifts).find(function (x) { return x.id === id; }); };
    container.querySelectorAll('[data-duty]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-duty').split('~');
        var ref = p.slice(3).join('~');
        if (ref.charAt(0) === 'S') return openSwapModal(find('swap', ref.slice(1)));
        if (ref.charAt(0) === 'X') return openExtraModal(find('shift', ref.slice(1)));
        var cut = ref.indexOf('|');
        openSwapModal({ service: p[0], date: p[1], shift: p[2], outMemberId: ref.slice(1, cut) || null, outName: ref.slice(1, cut) ? '' : ref.slice(cut + 1) });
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
    entries.forEach(function (e) { var k = e.service + e.shift; (groups[k] = groups[k] || { e: e, items: [] }).items.push(e); });
    return '<div class="card"><div class="card-header"><h3 class="card-title">Urgência</h3></div><div class="duty-day">' + Object.keys(groups).map(function (k) {
      var g = groups[k];
      return '<div><strong>' + App.Duty.SERVICES[g.e.service] + ' · ' + App.Duty.SHIFTS[g.e.shift] + '</strong> <small>' + App.Duty.hours(iso, g.e.shift) + '</small><div>' + g.items.map(function (e) { return chip(e, warn, false); }).join(' ') + '</div></div>';
    }).join('') + '</div></div>';
  }

  App.Views.Escalas = { showMonth: function (key) { ui.month = key; }, render: render, bind: bind, dayCard: dayCard, renderTeams: renderTeams, openImportModal: openImportModal };
})(typeof window !== 'undefined' ? window : this);
