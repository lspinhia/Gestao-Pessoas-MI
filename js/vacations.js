// Férias por ano e pedidos sobre ausências aprovadas: janelas e cartões (v2.22.0).
// Os cálculos e as gravações estão em App.Store; este ficheiro só desenha e liga os botões.
(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;
  var esc = function (s) { return App.escapeHtml(s); };
  var num = function (v) { return D.formatNumberPT(v); };
  var tableYear = null; // ano escolhido no quadro «Férias por Ano»

  function thisYear() {
    return D.parseISO(D.todayISO()).getFullYear();
  }

  // Dias gozados a mais no ano anterior (v2.23.0): só um aviso, não se descontam.
  function previousBadge(vac) {
    return vac.previousExcess > 0
      ? '<span class="badge badge-over" data-tooltip="Em ' + (vac.year - 1) + ' gozou mais dias do que tinha. Não são descontados em ' + vac.year + '.">⚠ ' + num(vac.previousExcess) + 'd a mais em ' + (vac.year - 1) + '</span>'
      : '';
  }

  function overBadge(vac) {
    return (vac.excessDays > 0
      ? '<span class="badge badge-over" data-tooltip="As férias aprovadas e pendentes de ' + vac.year + ' excedem os dias disponíveis.">⚠ Excede em ' + num(vac.excessDays) + 'd</span> '
      : '') + previousBadge(vac);
  }

  function periodText(start, end, period) {
    var p = App.CONFIG.PERIODS[period] || App.CONFIG.PERIODS.full;
    return D.formatDatePT(start) + (start === end ? '' : ' a ' + D.formatDatePT(end)) + (p.short ? ' (' + p.label + ')' : '');
  }

  // Descrição de um pedido para cancelar ou alterar uma ausência aprovada.
  function changeText(a) {
    if (!a.change) return '';
    return a.change.type === 'cancelar'
      ? 'Pede para cancelar'
      : 'Pede para alterar para ' + periodText(a.change.start, a.change.end, a.change.period);
  }

  // ---------------------------------------------------------------------------
  // Dias de férias de uma pessoa, ano a ano
  // ---------------------------------------------------------------------------
  function openDaysModal(memberId, year) {
    var S = App.Store;
    var member = S.getMemberById(memberId);
    if (!member) return;
    var isSelf = S.getCurrentUser().id === memberId;
    var now = thisYear();
    var first = Math.min(now, S.getVacationSettings().startYear);
    var years = [];
    for (var y = first; y <= now + 2; y++) years.push(y);
    if (!year || years.indexOf(year) < 0) year = now;

    function rowsHtml() {
      return years.map(function (yy) {
        var v = S.getMemberVacationBalance(memberId, yy);
        return '<tr' + (yy === year ? ' class="assign-current"' : '') + '>' +
          '<td><button type="button" class="member-name-link" data-vac-year="' + yy + '">' + yy + '</button></td>' +
          '<td class="num">' + num(v.baseDays) + (v.isDefault ? ' <small style="color:var(--text-light);">(habitual)</small>' : '') + '</td>' +
          '<td class="num">' + num(v.carriedDays) + (v.expiredDays > 0 ? ' <small style="color:var(--warning);">(' + num(v.expiredDays) + ' fora de prazo)</small>' : '') + '</td>' +
          '<td class="num">' + num(v.usedDays) + '</td><td class="num">' + num(v.pendingDays) + '</td>' +
          '<td class="num"><strong>' + num(v.remainingDays) + '</strong></td>' +
          '<td>' + (v.proposal ? '<span class="badge badge-status-pendente">Por validar: ' + num(v.proposal.days) + 'd' + (v.proposal.carried != null ? ' + ' + num(v.proposal.carried) + 'd' : '') + '</span> ' : '') + overBadge(v) + '</td></tr>';
      }).join('');
    }

    function formHtml() {
      var ent = S.getVacationEntitlement(memberId, year);
      var v = S.getMemberVacationBalance(memberId, year);
      var canManage = S.Permissions.canManageVacationDays(memberId, year);
      var p = v.proposal;
      var days = !canManage && p ? p.days : v.baseDays;
      var carried = !canManage && p ? p.carried : (ent ? ent.carried : null);
      if (!canManage && !isSelf) return '<div class="banner banner-info"><div>Só para consulta: os dias são definidos pelos Administradores e pelo Coordenador da área.</div></div>';
      return (p && canManage ? '<div class="banner banner-warning"><div><strong>Preenchido pelo próprio, por validar:</strong> ' + num(p.days) + ' dias do ano' +
          (p.carried != null ? ' e ' + num(p.carried) + ' de anos anteriores' : '') + (p.note ? '<br>' + esc(p.note) : '') +
          '<div style="margin-top:8px;display:flex;gap:8px;"><button type="button" class="btn btn-success btn-xs" id="vac-accept">Validar</button><button type="button" class="btn btn-danger btn-xs" id="vac-refuse">Recusar</button></div></div></div>' : '') +
        (isSelf && ent && ent.decisionNote ? '<div class="banner banner-info"><div><strong>Nota da decisão:</strong> ' + esc(ent.decisionNote) + '</div></div>' : '') +
        '<div class="form-grid">' +
        '  <div class="form-field"><label for="vac-days">Dias de férias de ' + year + '</label><input type="number" id="vac-days" class="input" min="0" max="200" step="0.5" value="' + days + '"></div>' +
        '  <div class="form-field"><label for="vac-carried"><span class="tip-label" data-tooltip="Deixe vazio para a app calcular a partir do saldo do ano anterior. Preencha se souber o número certo, por exemplo o dos anos anteriores à app.">Dias de anos anteriores</span></label>' +
        '    <input type="number" id="vac-carried" class="input" min="0" max="400" step="0.5" placeholder="Automático: ' + num(S.getAutomaticCarry(memberId, year)) + '" value="' + (carried != null ? carried : '') + '"></div>' +
        (canManage ? '' : '  <div class="form-field full"><label for="vac-note">Nota para quem valida (opcional)</label><input type="text" id="vac-note" class="input" maxlength="500" value="' + esc(p ? p.note : '') + '"></div>') +
        '</div>' +
        (canManage ? '' : '<p style="margin:0;font-size:12px;color:var(--text-light);">Os dias que preencher ficam a aguardar a validação de um Administrador ou do Coordenador da sua área. Até lá, contam os valores do quadro.</p>');
    }

    function draw() {
      var canManage = S.Permissions.canManageVacationDays(memberId, year);
      var v = S.getMemberVacationBalance(memberId, year);
      App.Modals.openModalHtml('Dias de Férias — ' + App.formatMemberName(member),
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Ano</th><th class="num">Dias do ano</th><th class="num">Anos anteriores</th><th class="num">Aprovadas</th><th class="num">Pendentes</th><th class="num">Disponíveis</th><th></th></tr></thead><tbody>' + rowsHtml() + '</tbody></table></div>' +
        '<small style="color:var(--text-light);">Escolha o ano no quadro. ' + esc(S.vacationCarryText()) + '</small>' + formHtml(),
        '<div>' + (!canManage && isSelf && v.proposal ? '<button type="button" class="btn btn-secondary btn-sm" id="vac-withdraw">Retirar o que preenchi</button>' : '') + '</div>' +
        '<div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="vac-close">Fechar</button>' +
        (canManage || isSelf ? '<button type="button" class="btn btn-primary" id="vac-save">' + (canManage ? 'Guardar' : 'Enviar para validação') + '</button>' : '') + '</div>');
      var root = document.getElementById('modal-root');
      var q = function (sel) { return root.querySelector(sel); };
      var run = function (sel, action, message) {
        if (!q(sel)) return;
        App.Modals.onSave(q(sel), async function () {
          try {
            if (await action() === false) return;
            App.UI.toast(message, 'success');
            draw();
          } catch (err) {
            App.UI.toast(err.message, 'error');
          }
        });
      };
      q('#vac-close').addEventListener('click', App.Modals.closeModal);
      root.querySelectorAll('[data-vac-year]').forEach(function (b) {
        b.addEventListener('click', function () { year = Number(b.getAttribute('data-vac-year')); draw(); });
      });
      var ent = S.getVacationEntitlement(memberId, year);
      run('#vac-save', function () {
        var payload = { memberId: memberId, year: year, days: q('#vac-days').value, carried: q('#vac-carried').value, note: q('#vac-note') ? q('#vac-note').value : '', revision: ent ? ent.revision : 0 };
        return canManage ? S.saveVacationDays(payload) : S.proposeVacationDays(payload);
      }, canManage ? 'Dias de férias guardados.' : 'Enviado para validação.');
      run('#vac-withdraw', function () { return S.proposeVacationDays({ year: year, days: null }); }, 'Retirado.');
      run('#vac-accept', function () { return S.decideVacationDays(ent.id, true, ''); }, 'Dias de férias validados.');
      run('#vac-refuse', function () { return refuseDays(ent.id); }, 'Recusado.');
    }
    draw();
  }

  async function refuseDays(id) {
    var note = await App.Modals.openPromptModal({ title: 'Recusar os dias preenchidos', message: 'Indique o motivo (opcional):', confirmLabel: 'Recusar', danger: true });
    if (note === null) return false;
    await App.Store.decideVacationDays(id, false, note);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Pedir para cancelar ou alterar uma ausência aprovada
  // ---------------------------------------------------------------------------
  function openChangeModal(absenceId) {
    var S = App.Store;
    var a = S.getState().absences.find(function (x) { return x.id === absenceId; });
    if (!a || !S.Permissions.canRequestChange(a)) return;
    var c = a.change;
    var isCancel = !!c && c.type === 'cancelar';
    App.Modals.openModalHtml('Pedir Cancelamento ou Alteração',
      '<div class="banner banner-info"><div><strong>' + esc(a.reason) + ':</strong> ' + periodText(a.startDate, a.endDate, a.period) + '. A ausência mantém-se como está até o pedido ser decidido.</div></div>' +
      '<div class="form-grid">' +
      '  <div class="form-field full"><label for="chg-type">Pretendo</label><select id="chg-type" class="input-select"><option value="alterar">Alterar as datas</option><option value="cancelar"' + (isCancel ? ' selected' : '') + '>Cancelar a ausência</option></select></div>' +
      '  <div class="form-field chg-dates"><label for="chg-start">Novo início</label><input type="date" id="chg-start" class="input" value="' + ((c && c.start) || a.startDate) + '"></div>' +
      '  <div class="form-field chg-dates"><label for="chg-end">Novo fim</label><input type="date" id="chg-end" class="input" value="' + ((c && c.end) || a.endDate) + '"></div>' +
      '  <div class="form-field chg-dates"><label for="chg-period">Período</label><select id="chg-period" class="input-select">' + Object.keys(App.CONFIG.PERIODS).map(function (k) {
        return '<option value="' + k + '"' + (k === ((c && c.period) || a.period) ? ' selected' : '') + '>' + esc(App.CONFIG.PERIODS[k].label) + '</option>';
      }).join('') + '</select></div>' +
      '  <div class="form-field full"><label for="chg-note">Motivo (opcional)</label><textarea id="chg-note" class="textarea" maxlength="500">' + esc(c ? c.note : '') + '</textarea></div>' +
      '</div>',
      '<div>' + (c ? '<button type="button" class="btn btn-secondary btn-sm" id="chg-withdraw">Retirar o pedido</button>' : '') + '</div>' +
      '<div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="chg-close">Fechar</button><button type="button" class="btn btn-primary" id="chg-save">Enviar pedido</button></div>');
    var root = document.getElementById('modal-root');
    var q = function (sel) { return root.querySelector(sel); };
    function sync() {
      root.querySelectorAll('.chg-dates').forEach(function (el) { el.style.display = q('#chg-type').value === 'cancelar' ? 'none' : ''; });
    }
    sync();
    q('#chg-type').addEventListener('change', sync);
    q('#chg-close').addEventListener('click', App.Modals.closeModal);
    var send = function (sel, payload, message) {
      if (!q(sel)) return;
      App.Modals.onSave(q(sel), async function () {
        try {
          await S.requestAbsenceChange(a.id, payload());
          App.Modals.closeModal();
          App.UI.toast(message, 'success');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    };
    send('#chg-save', function () {
      return { type: q('#chg-type').value, start: q('#chg-start').value, end: q('#chg-end').value, period: q('#chg-period').value, note: q('#chg-note').value };
    }, 'Pedido enviado. A ausência mantém-se até haver decisão.');
    send('#chg-withdraw', function () { return null; }, 'Pedido retirado.');
  }

  // Decidir um pedido de cancelamento ou alteração. Devolve false se o utilizador desistir.
  async function decideChange(id, accept) {
    var note = '';
    if (!accept) {
      note = await App.Modals.openPromptModal({ title: 'Recusar o pedido', message: 'A ausência mantém-se como foi aprovada. Indique o motivo (opcional):', confirmLabel: 'Recusar', danger: true });
      if (note === null) return false;
    }
    await App.Store.decideAbsenceChange(id, accept, note);
    App.UI.toast(accept ? 'Pedido aceite.' : 'Pedido recusado: a ausência mantém-se.', accept ? 'success' : 'warning');
    return true;
  }

  // ---------------------------------------------------------------------------
  // Cartões do separador «Aprovações»
  // ---------------------------------------------------------------------------
  function cardHtml(member, tag, body, acceptAttr, refuseAttr, acceptLabel) {
    return '<div class="card"><div class="card-header" style="margin-bottom:8px;"><div>' + App.renderMemberLink(member) +
      '<span class="badge badge-sector" style="margin-left:6px;">' + esc(member.sector) + '</span><span class="badge badge-status-pendente" style="margin-left:6px;">' + tag + '</span></div>' +
      '<div style="display:flex;gap:8px;"><button type="button" class="btn btn-success btn-sm" ' + acceptAttr + '>' + acceptLabel + '</button><button type="button" class="btn btn-danger btn-sm" ' + refuseAttr + '>Recusar</button></div></div>' +
      '<div style="font-size:13px;color:var(--text-muted);">' + body + '</div></div>';
  }

  function renderPending(allowed) {
    var S = App.Store;
    var p = S.getPendingVacationWork();
    var changes = p.changes.filter(function (a) { return allowed(a.memberId); }).map(function (a) {
      return cardHtml(S.getMemberById(a.memberId), a.change.type === 'cancelar' ? 'Cancelamento' : 'Alteração',
        '<strong>' + esc(a.reason) + ' (ausência aprovada):</strong> ' + periodText(a.startDate, a.endDate, a.period) + '<br><strong>' + esc(changeText(a)) + '</strong>' + (a.change.note ? '<br><strong>Motivo:</strong> ' + esc(a.change.note) : ''),
        'data-change-ok="' + esc(a.id) + '"', 'data-change-no="' + esc(a.id) + '"', 'Aceitar');
    });
    var days = p.proposals.filter(function (e) { return allowed(e.memberId); }).map(function (e) {
      var v = S.getMemberVacationBalance(e.memberId, e.year);
      return cardHtml(S.getMemberById(e.memberId), 'Dias de férias de ' + e.year,
        '<strong>Preenchido pelo próprio:</strong> ' + num(e.proposedDays) + ' dias do ano' + (e.proposedCarried != null ? ' e ' + num(e.proposedCarried) + ' de anos anteriores' : '') +
        '<br>Valores atuais: ' + num(v.baseDays) + ' dias do ano e ' + num(v.carriedDays) + ' de anos anteriores' + (e.proposedNote ? '<br><strong>Nota:</strong> ' + esc(e.proposedNote) : ''),
        'data-days-ok="' + esc(e.id) + '"', 'data-days-no="' + esc(e.id) + '"', 'Validar');
    });
    // Férias com uma baixa nos mesmos dias (v3.1.0).
    var sick = S.getSickVacationsToFix().filter(function (x) { return allowed(x.vacation.memberId); }).map(function (x) {
      var m = S.getMemberById(x.vacation.memberId);
      return '<div class="card"><div class="card-header" style="margin-bottom:8px;"><div>' + App.renderMemberLink(m) + '<span class="badge badge-sector" style="margin-left:6px;">' + esc(m.sector) + '</span><span class="badge badge-over" style="margin-left:6px;">⚠ Férias por corrigir</span></div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-sick-fix="' + esc(x.vacation.id + '|' + x.sick.id) + '">' + (x.canFix ? 'Corrigir férias' : 'Abrir as férias') + '</button></div>' +
        '<div style="font-size:13px;color:var(--text-muted);"><strong>Férias:</strong> ' + periodText(x.vacation.startDate, x.vacation.endDate, x.vacation.period) + '<br><strong>' + esc(x.sick.reason) + ':</strong> ' + periodText(x.sick.startDate, x.sick.endDate, x.sick.period) + '</div></div>';
    });
    var list = sick.concat(changes, days);
    return list.length ? '<div class="card-header" style="margin-bottom:0;"><h3 class="card-title">Alterações, Correções e Dias de Férias por Decidir (' + list.length + ')</h3></div>' + list.join('') : '';
  }

  // Quadro «Férias por Ano» de quem aprova.
  function renderYearTable(allowed) {
    var S = App.Store;
    var year = tableYear || thisYear();
    var members = S.filterMembers({}, { start: year + '-01-01', end: year + '-12-31' }).filter(function (m) {
      return m.teamMember !== false && !App.isStudentCategory(m.category) && allowed(m.id);
    }).sort(function (a, b) { return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt'); });
    var years = [];
    for (var y = Math.min(thisYear(), S.getVacationSettings().startYear); y <= thisYear() + 2; y++) years.push(y);
    var rows = members.map(function (m) {
      var v = S.getMemberVacationBalance(m.id, year);
      return '<tr' + (v.excessDays > 0 ? ' class="row-over"' : '') + '><td>' + App.renderMemberLink(m) + '</td><td>' + esc(m.sector) + '</td>' +
        '<td class="num">' + num(v.baseDays) + (v.isDefault ? ' <small style="color:var(--text-light);">(habitual)</small>' : '') + '</td><td class="num">' + num(v.carriedDays) + '</td>' +
        '<td class="num">' + num(v.usedDays) + '</td><td class="num">' + num(v.pendingDays) + '</td><td class="num"><strong>' + num(v.remainingDays) + '</strong></td>' +
        '<td>' + overBadge(v) + '</td><td class="no-print"><button type="button" class="btn btn-secondary btn-xs" data-vacation-days="' + esc(m.id) + '" data-vacation-year="' + year + '">' + (S.Permissions.canManageVacationDays(m.id, year) ? 'Definir dias' : 'Ver') + '</button></td></tr>';
    }).join('');
    return '<div class="card"><div class="card-header"><h3 class="card-title">Férias por Ano</h3><div style="display:flex;gap:8px;align-items:center;">' +
      '<select id="vac-table-year" class="input-select" aria-label="Ano">' + years.map(function (yy) { return '<option' + (yy === year ? ' selected' : '') + '>' + yy + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-vacation-days="' + esc(S.getCurrentUser().id) + '">Os meus dias</button></div></div>' +
      '<div class="table-wrap" style="max-height:420px;overflow:auto;"><table class="data-table cards"><thead><tr><th>Pessoa</th><th>Enfermaria</th><th class="num">Dias do ano</th><th class="num">Anos anteriores</th><th class="num">Aprovadas</th><th class="num">Pendentes</th><th class="num">Disponíveis</th><th></th><th class="no-print"></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="9" class="empty-state">Sem pessoas para os filtros atuais.</td></tr>') + '</tbody></table></div></div>';
  }

  // Liga os botões de férias e pedidos existentes numa vista.
  function bind(container, redraw) {
    var on = function (attr, fn) {
      container.querySelectorAll('[' + attr + ']').forEach(function (b) {
        App.Modals.onSave(b, async function () {
          try { await fn(b.getAttribute(attr), b); } catch (err) { App.UI.toast(err.message, 'error'); }
        });
      });
    };
    on('data-vacation-days', function (id, b) { openDaysModal(id, Number(b.getAttribute('data-vacation-year')) || null); });
    on('data-sick-fix', function (ids) { return App.Modals.fixSickVacation(ids.split('|')[0], ids.split('|')[1]); });
    on('data-request-change', function (id) { openChangeModal(id); });
    on('data-change-ok', function (id) { return decideChange(id, true); });
    on('data-change-no', function (id) { return decideChange(id, false); });
    on('data-days-ok', async function (id) { await App.Store.decideVacationDays(id, true, ''); App.UI.toast('Dias de férias validados.', 'success'); });
    on('data-days-no', function (id) { return refuseDays(id); });
    var sel = container.querySelector('#vac-table-year');
    if (sel) sel.addEventListener('change', function () { tableYear = Number(sel.value); redraw(); });
  }

  App.Vacations = {
    openDaysModal: openDaysModal,
    openChangeModal: openChangeModal,
    decideChange: decideChange,
    changeText: changeText,
    overBadge: overBadge,
    previousBadge: previousBadge,
    renderPending: renderPending,
    renderYearTable: renderYearTable,
    bind: bind
  };
})(typeof window !== 'undefined' ? window : this);
