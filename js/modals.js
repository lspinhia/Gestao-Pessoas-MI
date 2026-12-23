(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var activeDialogResolve = null;
  var activeDialogCancelVal = false;

  function getRoot() {
    return document.getElementById('modal-root');
  }

  function getDialogRoot() {
    var el = document.getElementById('dialog-root');
    if (!el && document.body) {
      el = document.createElement('div');
      el.id = 'dialog-root';
      el.className = 'modal-root dialog-root hidden';
      el.setAttribute('role', 'alertdialog');
      el.setAttribute('aria-modal', 'true');
      document.body.appendChild(el);
    }
    return el;
  }

  function isDialogOpen() {
    var el = document.getElementById('dialog-root');
    return !!(el && !el.classList.contains('hidden'));
  }

  function finishDialog(value) {
    var el = document.getElementById('dialog-root');
    if (el) {
      el.classList.add('hidden');
      el.innerHTML = '';
    }
    var resolve = activeDialogResolve;
    activeDialogResolve = null;
    if (typeof resolve === 'function') {
      resolve(value);
    }
  }

  function closeDialog() {
    if (activeDialogResolve) {
      finishDialog(activeDialogCancelVal);
    }
  }

  function openConfirmModal(opts) {
    opts = opts || {};
    if (activeDialogResolve) closeDialog();
    return new Promise(function (resolve) {
      activeDialogResolve = resolve;
      activeDialogCancelVal = false;
      var dRoot = getDialogRoot();
      if (!dRoot) {
        activeDialogResolve = null;
        resolve(false);
        return;
      }
      var title = opts.title || 'Confirmar ação';
      var message = opts.message || '';
      var confirmLabel = opts.confirmLabel || 'Confirmar';
      var cancelLabel = opts.cancelLabel || 'Cancelar';
      var confirmCls = opts.danger ? 'btn-danger' : 'btn-primary';
      var msgHtml = App.escapeHtml(message).replace(/\n/g, '<br>');

      dRoot.innerHTML = (
        '<div class="modal-card" style="max-width:440px;">' +
        '  <div class="modal-header"><h3>' + App.escapeHtml(title) + '</h3><button type="button" class="icon-btn" id="dlg-close-x" aria-label="Fechar">✕</button></div>' +
        '  <div class="modal-body"><p style="margin:0;color:var(--text);font-size:13.5px;line-height:1.55;">' + msgHtml + '</p></div>' +
        '  <div class="modal-footer" style="justify-content:flex-end;">' +
        '    <button type="button" class="btn btn-secondary" id="dlg-cancel">' + App.escapeHtml(cancelLabel) + '</button>' +
        (opts.altLabel ? '    <button type="button" class="btn btn-danger" id="dlg-alt">' + App.escapeHtml(opts.altLabel) + '</button>' : '') +
        '    <button type="button" class="btn ' + confirmCls + '" id="dlg-confirm">' + App.escapeHtml(confirmLabel) + '</button>' +
        '  </div>' +
        '</div>'
      );
      dRoot.classList.remove('hidden');
      if (opts.altLabel) dRoot.querySelector('#dlg-alt').addEventListener('click', function () { finishDialog('alt'); });
      dRoot.querySelector('#dlg-close-x').addEventListener('click', function () { finishDialog(false); });
      dRoot.querySelector('#dlg-cancel').addEventListener('click', function () { finishDialog(false); });
      var okBtn = dRoot.querySelector('#dlg-confirm');
      okBtn.addEventListener('click', function () { finishDialog(true); });
      dRoot.onclick = function (e) { if (e.target === dRoot) finishDialog(false); };
      // Numa ação que apaga ou perde dados, a tecla Enter não pode confirmar por engano: o foco fica em «Cancelar».
      setTimeout(function () {
        var first = opts.danger ? dRoot.querySelector('#dlg-cancel') : okBtn;
        if (first && first.focus) first.focus();
      }, 0);
    });
  }

  function openPromptModal(opts) {
    opts = opts || {};
    if (activeDialogResolve) closeDialog();
    return new Promise(function (resolve) {
      activeDialogResolve = resolve;
      activeDialogCancelVal = null;
      var dRoot = getDialogRoot();
      if (!dRoot) {
        activeDialogResolve = null;
        resolve(null);
        return;
      }
      var title = opts.title || 'Introduzir texto';
      var message = opts.message || '';
      var placeholder = opts.placeholder || '';
      var initialValue = opts.initialValue || '';
      var confirmLabel = opts.confirmLabel || 'Confirmar';
      var cancelLabel = opts.cancelLabel || 'Cancelar';
      var confirmCls = opts.danger ? 'btn-danger' : 'btn-primary';

      dRoot.innerHTML = (
        '<div class="modal-card" style="max-width:460px;">' +
        '  <div class="modal-header"><h3>' + App.escapeHtml(title) + '</h3><button type="button" class="icon-btn" id="dlg-close-x" aria-label="Fechar">✕</button></div>' +
        '  <div class="modal-body">' +
        (message ? '<p style="margin:0;color:var(--text-muted);font-size:13px;">' + App.escapeHtml(message) + '</p>' : '') +
        '    <input type="text" class="input" id="dlg-prompt-input" placeholder="' + App.escapeHtml(placeholder) + '" value="' + App.escapeHtml(initialValue) + '" style="width:100%;" />' +
        '  </div>' +
        '  <div class="modal-footer" style="justify-content:flex-end;">' +
        '    <button type="button" class="btn btn-secondary" id="dlg-cancel">' + App.escapeHtml(cancelLabel) + '</button>' +
        '    <button type="button" class="btn ' + confirmCls + '" id="dlg-confirm">' + App.escapeHtml(confirmLabel) + '</button>' +
        '  </div>' +
        '</div>'
      );
      dRoot.classList.remove('hidden');
      var inp = dRoot.querySelector('#dlg-prompt-input');
      dRoot.querySelector('#dlg-close-x').addEventListener('click', function () { finishDialog(null); });
      dRoot.querySelector('#dlg-cancel').addEventListener('click', function () { finishDialog(null); });
      dRoot.querySelector('#dlg-confirm').addEventListener('click', function () { finishDialog(inp ? inp.value : ''); });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          finishDialog(inp.value);
        }
      });
      dRoot.onclick = function (e) { if (e.target === dRoot) finishDialog(null); };
      setTimeout(function () {
        if (inp && inp.focus) {
          inp.focus();
          inp.select();
        }
      }, 0);
    });
  }

  var openedFrom = null; // o elemento que tinha o foco antes de abrir a janela

  function closeModal() {
    var root = getRoot();
    if (!root) return;
    root.classList.add('hidden');
    root.innerHTML = '';
    if (openedFrom && document.contains(openedFrom) && openedFrom.focus) openedFrom.focus();
    openedFrom = null;
  }

  // Há dados escritos pelo utilizador e ainda por gravar? Só interessa nas janelas com botão de gravar.
  function hasUnsavedInput() {
    var root = getRoot();
    if (!root || root.classList.contains('hidden') || !root.querySelector('[id$="-save"]')) return false;
    return Array.prototype.some.call(root.querySelectorAll('input,select,textarea'), function (el) {
      if (!el.userTouched || el.type === 'search') return false;
      if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
      if (el.tagName === 'SELECT') {
        var had = Array.prototype.some.call(el.options, function (o) { return o.defaultSelected; });
        return Array.prototype.some.call(el.options, function (o, i) { return o.selected !== (had ? o.defaultSelected : i === 0); });
      }
      return el.value !== el.defaultValue;
    });
  }

  // Fechar com Escape, com o ✕ ou com um clique fora da janela (v3.1.0): se houver dados por gravar, pergunta primeiro.
  async function requestClose() {
    if (hasUnsavedInput() && !await openConfirmModal({
      title: 'Fechar sem gravar?', message: 'Há alterações por gravar nesta janela. Se a fechar agora, perdem-se.',
      confirmLabel: 'Fechar sem gravar', cancelLabel: 'Continuar a editar', danger: true
    })) return;
    closeModal();
  }

  // O teclado não sai da janela aberta (Tab e Shift+Tab).
  function trapTab(e) {
    if (e.key !== 'Tab') return;
    var box = e.currentTarget;
    var items = Array.prototype.filter.call(box.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])'), function (el) {
      return !el.disabled && el.getClientRects().length;
    });
    if (!items.length) return;
    var edge = e.shiftKey ? items[0] : items[items.length - 1];
    if (document.activeElement === edge || !box.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? items[items.length - 1] : items[0]).focus();
    }
  }

  // Remover uma pessoa (v3.1.0). A sugestão é desativar, que preserva o histórico. Usado nas fichas e nas listas da Equipa, Internos e Alunos.
  async function removeMember(member) {
    var S = App.Store;
    var st = S.getState();
    var count = function (list) { return (list || []).filter(function (x) { return x.memberId === member.id; }).length; };
    var parts = [[count(st.absences), 'ausência(s)'], [count(st.internRotations), 'estágio(s)'], [count(st.internEvaluations) + count(st.studentEvaluations), 'avaliação(ões)']]
      .filter(function (x) { return x[0]; }).map(function (x) { return x[0] + ' ' + x[1]; });
    var name = '«' + App.formatMemberName(member) + '»';
    var lost = 'Eliminar apaga a ficha' + (parts.length ? ' e, com ela, ' + parts.join(', ') : '') + '. Só se recupera repondo uma cópia de segurança.';
    var active = member.active !== false;
    var choice = await openConfirmModal(active ? {
      title: 'Desativar ou eliminar?',
      message: 'Recomenda-se desativar ' + name + ': deixa de contar nas presenças e de poder entrar na app, mas o histórico mantém-se e a ficha pode ser reativada a qualquer momento.\n\n' + lost,
      confirmLabel: 'Desativar (recomendado)', altLabel: 'Eliminar'
    } : { title: 'Eliminar definitivamente', message: 'A ficha de ' + name + ' já está inativa.\n\n' + lost, confirmLabel: 'Eliminar', danger: true });
    if (!choice) return false;
    var remove = !active || choice === 'alt';
    if (active && remove && !await openConfirmModal({ title: 'Eliminar definitivamente', message: 'Tem a certeza de que pretende eliminar ' + name + '?\n\n' + lost, confirmLabel: 'Eliminar', danger: true })) return false;
    try {
      if (remove) await S.deleteMember(member.id);
      else await S.saveMember(Object.assign({}, member, { active: false }));
      App.UI.toast(remove ? 'Ficha eliminada.' : 'Pessoa desativada. O histórico mantém-se.', remove ? 'info' : 'success');
      return true;
    } catch (err) {
      App.UI.toast(err.message, 'error');
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Baixa durante as férias (v3.1.0)
  // ---------------------------------------------------------------------------
  function datesText(a) { return D.formatDatePT(a.startDate) + (a.endDate !== a.startDate ? ' a ' + D.formatDatePT(a.endDate) : ''); }

  function sickFixText(x) {
    var parts = App.Store.vacationWithoutSick(x.vacation, x.sick);
    return parts.length ? 'As férias passam a ser de ' + parts.map(function (p) { return datesText({ startDate: p.start, endDate: p.end }); }).join(' e de ') + '.'
      : 'As férias ficam canceladas, porque a baixa abrange todos os dias.';
  }

  // Pergunta se se corrigem já as férias. Sem correção automática possível (meio dia, por aprovar), abre o registo das férias.
  async function fixSickVacation(vacationId, sickId) {
    var x = App.Store.getSickVacations().find(function (y) { return y.vacation.id === vacationId && y.sick.id === sickId; });
    if (!x) return false;
    if (!x.canFix) {
      openAbsenceModal({ absenceId: vacationId });
      return false;
    }
    var m = App.Store.getMemberById(x.vacation.memberId);
    if (!await openConfirmModal({
      title: 'Corrigir as férias', confirmLabel: 'Corrigir férias', cancelLabel: 'Agora não',
      message: (m ? App.formatMemberName(m) : 'Esta pessoa') + ' tem férias de ' + datesText(x.vacation) + ' e «' + x.sick.reason + '» de ' + datesText(x.sick) + '.\n\n' + sickFixText(x) + ' Os dias de férias não gozados voltam ao saldo.'
    })) return false;
    try {
      await App.Store.correctSickVacation(vacationId, sickId);
      App.UI.toast('Férias corrigidas.', 'success');
      return true;
    } catch (err) {
      App.UI.toast(err.message, 'error');
      return false;
    }
  }

  // Depois de gravar ou aprovar uma baixa: há férias nesses dias que o utilizador possa corrigir já?
  async function offerSickFix(absenceId) {
    var list = App.Store.getSickVacationsToFix().filter(function (x) { return x.canFix && (x.sick.id === absenceId || x.vacation.id === absenceId); });
    for (var i = 0; i < list.length; i++) await fixSickVacation(list[i].vacation.id, list[i].sick.id);
  }

  // Botão de gravar: ignora novos cliques enquanto a gravação anterior não termina (v2.21.0).
  function onSave(btn, save) {
    var busy = false;
    btn.addEventListener('click', async function () {
      if (busy) return;
      busy = true;
      btn.disabled = true;
      try {
        await save();
      } finally {
        busy = false;
        btn.disabled = false;
      }
    });
  }

  function openModalHtml(title, bodyHtml, footerHtml) {
    var root = getRoot();
    if (root.classList.contains('hidden')) openedFrom = document.activeElement;
    root.innerHTML = (
      '<div class="modal-card">' +
      '  <div class="modal-header"><h3>' + App.escapeHtml(title) + '</h3><button type="button" class="icon-btn" id="modal-close-x" aria-label="Fechar">✕</button></div>' +
      '  <div class="modal-body">' + bodyHtml + '</div>' +
      (footerHtml ? '<div class="modal-footer">' + footerHtml + '</div>' : '') +
      '</div>'
    );
    root.classList.remove('hidden');
    var closeBtn = root.querySelector('#modal-close-x');
    if (closeBtn) closeBtn.addEventListener('click', requestClose);
    // Só conta o clique que começa e acaba fora da janela: selecionar texto e largar o rato cá fora não a fecha.
    var pressed = null;
    root.onmousedown = function (e) { pressed = e.target; };
    root.onclick = function (e) {
      if (e.target === root && (!pressed || pressed === root)) requestClose();
    };
    root.oninput = root.onchange = function (e) { if (e.isTrusted) e.target.userTouched = true; };
    root.onkeydown = trapTab;
    if (App.UI && App.UI.enhanceDateInputs) {
      App.UI.enhanceDateInputs(root);
    }
    // Em ecrãs táteis não se põe o cursor num campo, para não abrir logo o teclado.
    var touch = global.matchMedia && global.matchMedia('(pointer: coarse)').matches;
    var first = root.querySelector(touch ? '#modal-close-x' : '.modal-body input:not([disabled]):not([type="hidden"]), .modal-body select:not([disabled]), .modal-body textarea:not([disabled]), #modal-close-x');
    if (first && first.focus) first.focus({ preventScroll: true });
  }

  function openAbsenceModal(opts) {
    opts = opts || {};
    if (String(opts.absenceId || '').indexOf('descanso:') === 0) {
      App.UI.toast('Descanso após uma noite de urgência: vem das Escalas e não é uma ausência registada.', 'info', 6000);
      return;
    }
    var state = App.Store.getState();
    var user = App.Store.getCurrentUser();
    var existing = opts.absenceId ? state.absences.find(function (a) { return a.id === opts.absenceId; }) : null;
    var isNew = !existing;

    if (isNew && !App.Store.Permissions.canCreateAbsence()) {
      App.UI.toast('O perfil Consulta não permite registar ausências.', 'warning');
      return;
    }

    var canEdit = isNew ? true : App.Store.Permissions.canEditAbsence(existing);
    var canDelete = existing ? App.Store.Permissions.canDeleteAbsence(existing) : false;
    var canApprove = existing ? App.Store.Permissions.canApproveAbsence(existing) : false;
    // (v3.0.2) A ausência de um estágio externo altera-se no próprio estágio.
    var rotation = existing ? App.Store.getAbsenceRotation(existing.id) : null;
    var canOpenRotation = !!rotation && App.Store.Permissions.canManageRotation(rotation.memberId);

    var allowedMembers = isNew ? App.Store.Permissions.getAllowedTargetMembers() : App.Store.getActiveMembers();
    if (isNew && allowedMembers.length === 0) {
      App.UI.toast('Adicione primeiro os membros na aba Equipa (ou importe um ficheiro XLSX).', 'warning');
      return;
    }
    var defaultMemberId = existing
      ? existing.memberId
      : (opts.memberId && App.Store.Permissions.canCreateForMember(opts.memberId) ? opts.memberId : (allowedMembers[0] ? allowedMembers[0].id : user.id));

    var startVal = existing ? existing.startDate : (opts.startDate || D.todayISO());
    var endVal = existing ? existing.endDate : (opts.endDate || startVal);
    var periodVal = existing ? existing.period : 'full';
    var reasonVal = existing ? existing.reason : 'Férias';
    var notesVal = existing ? (existing.notes || '') : '';
    var statusVal = existing ? existing.status : (App.isLeadershipRole(user.role) ? 'aprovada' : 'pendente');

    var memberOptions = allowedMembers.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + (m.id === defaultMemberId ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(m.sector) + ' · ' + App.escapeHtml(App.getCategoryMeta(m.category).short) + ')</option>';
    }).join('');

    var reasonOptions = App.CONFIG.ABSENCE_REASONS.map(function (r) {
      return '<option value="' + App.escapeHtml(r.id) + '"' + (r.id === reasonVal ? ' selected' : '') + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');

    var periodOptions = Object.keys(App.CONFIG.PERIODS).map(function (k) {
      var p = App.CONFIG.PERIODS[k];
      return '<option value="' + k + '"' + (k === periodVal ? ' selected' : '') + '>' + App.escapeHtml(p.label) + '</option>';
    }).join('');

    var sickFixes = existing ? App.Store.getSickVacations(existing.memberId).filter(function (x) { return x.vacation.id === existing.id || x.sick.id === existing.id; }) : [];
    var disableMemberSelect = !canEdit || (isNew && App.isMemberRole(user.role)) || !isNew;
    var dis = canEdit ? '' : ' disabled';

    var bodyHtml = (
      '<form id="abs-form" class="form-grid">' +
      '  <div class="form-field full">' +
      '    <label for="abs-member">Pessoa</label>' +
      '    <select id="abs-member" class="input-select"' + (disableMemberSelect ? ' disabled' : '') + '>' + memberOptions + '</select>' +
      '  </div>' +
      '  <div class="form-field"><label for="abs-start">Data Início</label><input type="date" id="abs-start" class="input" value="' + App.escapeHtml(startVal) + '"' + dis + '></div>' +
      '  <div class="form-field"><label for="abs-end">Data Fim</label><input type="date" id="abs-end" class="input" value="' + App.escapeHtml(endVal) + '"' + dis + '></div>' +
      '  <div class="form-field"><label for="abs-reason"><span class="tip-label" data-tooltip="Apenas a razão Férias desconta no plafond anual de férias do membro.">Razão da Ausência</span></label><select id="abs-reason" class="input-select"' + dis + '>' + reasonOptions + '</select></div>' +
      '  <div class="form-field"><label for="abs-period"><span class="tip-label" data-tooltip="Dia completo conta 1,0 dia útil; Manhã ou Tarde conta 0,5 dia útil.">Período</span></label><select id="abs-period" class="input-select"' + dis + '>' + periodOptions + '</select></div>' +
      (App.isLeadershipRole(user.role) && canEdit ? (
        '<div class="form-field full"><label for="abs-status">Estado</label><select id="abs-status" class="input-select">' +
        '<option value="aprovada"' + (statusVal === 'aprovada' ? ' selected' : '') + '>Aprovada</option>' +
        '<option value="pendente"' + (statusVal === 'pendente' ? ' selected' : '') + '>Pendente</option>' +
        '<option value="rejeitada"' + (statusVal === 'rejeitada' ? ' selected' : '') + '>Rejeitada</option>' +
        '</select></div>'
      ) : '') +
      '  <div class="form-field full"><label for="abs-notes">Observações</label><textarea id="abs-notes" class="textarea" placeholder="Notas opcionais..."' + dis + '>' + App.escapeHtml(notesVal) + '</textarea></div>' +
      '</form>' +
      (canOpenRotation ? '<div class="banner banner-info"><div>Esta ausência pertence ao estágio «' + App.escapeHtml(rotation.title) + '». Para mudar as datas ou eliminá-la, abra o estágio.</div></div>' : '') +
      (existing && existing.change ? '<div class="banner banner-warning"><div><strong>' + App.escapeHtml(App.Vacations.changeText(existing)) + '.</strong>' + (existing.change.note ? ' Motivo: ' + App.escapeHtml(existing.change.note) : '') +
        (App.Store.Permissions.canDecideChange(existing) ? '<div style="margin-top:8px;display:flex;gap:8px;"><button type="button" class="btn btn-success btn-xs" id="abs-change-ok">Aceitar</button><button type="button" class="btn btn-danger btn-xs" id="abs-change-no">Recusar</button></div>' : '') + '</div></div>' : '') +
      sickFixes.map(function (x, i) {
        return '<div class="banner banner-warning"><div><strong>⚠ Férias por corrigir.</strong> Férias de ' + datesText(x.vacation) + ' e «' + App.escapeHtml(x.sick.reason) + '» de ' + datesText(x.sick) + (x.sick.status === 'pendente' ? ' (por aprovar)' : '') + '. ' +
          (x.canFix ? sickFixText(x) + '<div style="margin-top:8px;"><button type="button" class="btn btn-primary btn-xs" data-sick-fix="' + i + '">Corrigir férias</button></div>'
            : (App.Store.Permissions.canEditAbsence(x.vacation) ? 'Corrija as datas das férias no respetivo registo.' : 'A correção é feita por quem aprova as férias.')) + '</div></div>';
      }).join('') +
      '<div id="abs-preview-box" class="stack-md"></div>'
    );

    var leftBtns = [];
    if (canDelete) leftBtns.push('<button type="button" class="btn btn-danger btn-sm" id="abs-delete">Eliminar</button>');
    if (canApprove) {
      leftBtns.push('<button type="button" class="btn btn-success btn-sm" id="abs-approve">Aprovar</button>');
      leftBtns.push('<button type="button" class="btn btn-secondary btn-sm" id="abs-reject">Rejeitar</button>');
    }

    var rightBtns = ['<button type="button" class="btn btn-secondary" id="abs-cancel">Fechar</button>'];
    if (existing && App.Store.Permissions.canRequestChange(existing)) {
      rightBtns.push('<button type="button" class="btn btn-primary" id="abs-request-change">' + (existing.change ? 'Ver o meu pedido' : 'Pedir cancelamento ou alteração') + '</button>');
    }
    if (canOpenRotation) rightBtns.push('<button type="button" class="btn btn-primary" id="abs-open-rotation">Abrir o estágio</button>');
    if (canEdit) {
      var saveLabel = isNew && App.isMemberRole(user.role) ? 'Submeter Pedido' : 'Guardar';
      rightBtns.push('<button type="button" class="btn btn-primary" id="abs-save">' + saveLabel + '</button>');
    }

    var footerHtml = '<div style="display:flex;gap:8px;">' + leftBtns.join('') + '</div><div style="display:flex;gap:8px;">' + rightBtns.join('') + '</div>';

    openModalHtml(isNew ? 'Nova Ausência / Pedido' : (canEdit ? 'Editar Ausência' : 'Detalhes da Ausência'), bodyHtml, footerHtml);

    var root = getRoot();
    function updatePreview() {
      var mId = root.querySelector('#abs-member').value;
      var sDate = root.querySelector('#abs-start').value;
      var eDate = root.querySelector('#abs-end').value;
      var per = root.querySelector('#abs-period').value;
      var reas = root.querySelector('#abs-reason').value;
      var box = root.querySelector('#abs-preview-box');

      if (!sDate || !eDate || sDate > eDate) {
        box.innerHTML = '<div class="banner banner-danger"><div>A data de fim deve ser igual ou posterior à data de início.</div></div>';
        return;
      }

      var customHolidays = App.Store.getState().settings.customHolidays || [];
      var calc = D.calculateAbsenceDays({ startDate: sDate, endDate: eDate, period: per }, customHolidays);
      var vacInfo = '';
      var overHtml = '';
      if (reas === 'Férias' && !(existing && existing.isMasked)) {
        // O saldo é calculado como ficaria com este registo, ano a ano (v2.22.0): editar não conta os dias duas vezes.
        for (var vy = Number(sDate.slice(0, 4)); vy <= Number(eDate.slice(0, 4)); vy++) {
          var vac = App.Store.getMemberVacationBalance(mId, vy, { id: existing ? existing.id : 'tmp-preview', memberId: mId, startDate: sDate, endDate: eDate, period: per, reason: reas, status: 'aprovada' });
          vacInfo += '<br><strong>Férias (' + vy + '):</strong> ' + D.formatNumberPT(vac.quota) + ' dias (' + D.formatNumberPT(vac.baseDays) + ' do ano e ' + D.formatNumberPT(vac.carriedDays) + ' de anos anteriores) · Disponíveis com este registo: <strong>' + D.formatNumberPT(vac.remainingDays) + 'd</strong>';
          if (vac.previousExcess > 0) overHtml += '<div class="banner banner-warning"><div>⚠ Em ' + (vy - 1) + ' foram gozados mais ' + D.formatNumberPT(vac.previousExcess) + ' dia(s) de férias do que os disponíveis. Não são descontados em ' + vy + '.</div></div>';
          if (vac.excessDays > 0) overHtml += '<div class="banner banner-danger"><div><strong>⚠ Excede o saldo de férias de ' + vy + ' em ' + D.formatNumberPT(vac.excessDays) + ' dia(s).</strong> Pode gravar na mesma: o excesso fica assinalado nos calendários, mapas e tabelas.</div></div>';
        }
      }

      var simAlerts = App.Store.simulateAbsenceAlerts({
        id: existing ? existing.id : 'tmp-preview',
        memberId: mId,
        startDate: sDate,
        endDate: eDate,
        period: per,
        reason: reas,
        status: 'aprovada'
      });

      var alertHtml = simAlerts.length > 0
        ? '<div class="banner banner-warning"><div><strong>⚠ Alerta de Cobertura Mínima (' + simAlerts.length + '):</strong> ' +
          simAlerts.slice(0, 3).map(function (al) {
            return D.formatDatePT(al.date) + ' · ' + al.sector + ' (' + (al.category === 'TOTAL' ? 'Total' : al.category) + ': ' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
          }).join('; ') + (simAlerts.length > 3 ? '...' : '') + '</div></div>'
        : '';

      var clash = canEdit ? App.Store.findOverlappingAbsence({ id: existing ? existing.id : 'tmp-preview', memberId: mId, startDate: sDate, endDate: eDate, period: per, reason: reas, status: statusVal }) : null;
      var clashHtml = clash ? '<div class="banner banner-danger"><div>' + App.escapeHtml(App.Store.overlapMessage(clash)) + '</div></div>' : '';

      // Já está escalado para a urgência nesses dias? (v2.23.0; só avisa)
      var duties = App.Duty.clashesWithAbsence({ memberId: mId, startDate: sDate, endDate: eDate, period: per, reason: reas });
      var dutyHtml = duties.length ? '<div class="banner banner-warning"><div><strong>⚠ Tem ' + duties.length + ' turno(s) de urgência nestas datas:</strong> ' +
        duties.slice(0, 4).map(function (e) { return App.escapeHtml(App.Duty.shiftText(e)); }).join('; ') + (duties.length > 4 ? '…' : '') + '</div></div>' : '';

      // Baixa sobre férias, ou férias já com uma baixa nesses dias (v3.1.0): regista-se e pede-se a correção.
      var sickHtml = '';
      if ((App.CONFIG.SICKNESS_REASONS || []).indexOf(reas) >= 0) {
        var over = App.Store.getState().absences.filter(function (a) {
          return a.memberId === mId && a.reason === 'Férias' && a.status !== 'rejeitada' && a.startDate <= eDate && a.endDate >= sDate;
        });
        if (over.length) sickHtml = '<div class="banner banner-warning"><div><strong>⚠ Há férias marcadas nestes dias:</strong> ' + over.map(datesText).join('; ') + '. A baixa pode ser registada, mas as férias têm de ser corrigidas para devolver os dias. ' +
          (over.some(function (a) { return App.Store.Permissions.canEditAbsence(a); }) ? 'A app propõe a correção depois de gravar e aprovar a baixa.' : 'A app pede a correção a quem aprova as suas férias.') + '</div></div>';
      }

      box.innerHTML = clashHtml + sickHtml + (
        '<div class="banner banner-info"><div>' +
        '<strong>Duração calculada:</strong> ' + D.formatNumberPT(calc.workingDays) + ' dia(s) útil(eis) (' + D.formatNumberPT(calc.calendarDays) + ' de calendário, excluindo fins-de-semana e feriados PT).' +
        vacInfo +
        '</div></div>' + overHtml + dutyHtml + alertHtml
      );
    }

    ['#abs-member', '#abs-start', '#abs-end', '#abs-period', '#abs-reason'].forEach(function (sel) {
      var el = root.querySelector(sel);
      if (el) el.addEventListener('change', updatePreview);
    });
    updatePreview();

    root.querySelector('#abs-cancel').addEventListener('click', closeModal);
    Array.prototype.forEach.call(root.querySelectorAll('[data-sick-fix]'), function (btn) {
      onSave(btn, async function () {
        var x = sickFixes[Number(btn.getAttribute('data-sick-fix'))];
        if (await fixSickVacation(x.vacation.id, x.sick.id)) closeModal();
      });
    });

    var rotBtn = root.querySelector('#abs-open-rotation');
    if (rotBtn) rotBtn.addEventListener('click', function () { openRotationModal({ rotationId: rotation.id }); });

    var chgBtn = root.querySelector('#abs-request-change');
    if (chgBtn) chgBtn.addEventListener('click', function () { App.Vacations.openChangeModal(existing.id); });
    [['#abs-change-ok', true], ['#abs-change-no', false]].forEach(function (x) {
      var btn = root.querySelector(x[0]);
      if (!btn) return;
      onSave(btn, async function () {
        try {
          if (await App.Vacations.decideChange(existing.id, x[1])) closeModal();
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var saveBtn = root.querySelector('#abs-save');
    if (saveBtn) {
      onSave(saveBtn, async function () {
        var statusEl = root.querySelector('#abs-status');
        try {
          var savedAbsence = await App.Store.saveAbsence({
            id: existing ? existing.id : null,
            revision: existing ? existing.revision : 0,
            memberId: root.querySelector('#abs-member').value,
            startDate: root.querySelector('#abs-start').value,
            endDate: root.querySelector('#abs-end').value,
            period: root.querySelector('#abs-period').value,
            reason: root.querySelector('#abs-reason').value,
            notes: root.querySelector('#abs-notes').value,
            status: statusEl ? statusEl.value : undefined
          });
          closeModal();
          App.UI.toast(isNew ? 'Ausência registada com sucesso.' : 'Ausência atualizada.', 'success');
          if (savedAbsence) offerSickFix(savedAbsence.id);
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }

    var delBtn = root.querySelector('#abs-delete');
    if (delBtn) {
      delBtn.addEventListener('click', async function () {
        var confirmed = await openConfirmModal({
          title: 'Eliminar registo',
          message: 'Tem a certeza que pretende eliminar este registo?',
          confirmLabel: 'Eliminar',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteAbsence(existing.id);
          closeModal();
          App.UI.toast('Registo eliminado.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }

    var appBtn = root.querySelector('#abs-approve');
    if (appBtn) {
      appBtn.addEventListener('click', async function () {
        try {
          await App.Store.decideAbsence(existing.id, 'aprovada', '');
          closeModal();
          App.UI.toast('Pedido aprovado.', 'success');
          offerSickFix(existing.id);
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }

    var rejBtn = root.querySelector('#abs-reject');
    if (rejBtn) {
      rejBtn.addEventListener('click', async function () {
        var note = await openPromptModal({
          title: 'Rejeitar pedido',
          message: 'Indique o motivo da rejeição (opcional):',
          placeholder: 'Motivo da rejeição...',
          confirmLabel: 'Rejeitar pedido',
          danger: true
        });
        if (note === null) return;
        try {
          await App.Store.decideAbsence(existing.id, 'rejeitada', note);
          closeModal();
          App.UI.toast('Pedido rejeitado.', 'warning');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }
  }

  // Histórico de colocações (área/enfermaria por período) dentro da ficha da pessoa.
  function renderAssignmentSection(container, memberId) {
    if (!container) return;
    var Perm = App.Store.Permissions;
    var D = App.Dates;
    var member = App.Store.getMemberById(memberId);
    var list = App.Store.getMemberAssignments(memberId);
    var canEdit = Perm.canManageAssignments(member);
    var today = D.todayISO();
    var rows = list.length ? list.slice().reverse().map(function (a) {
      var sec = App.getSectorMeta(a.sectorId);
      var area = App.getAreaMeta(App.getSectorArea(a.sectorId));
      var isCurrent = a.startDate <= today && (!a.endDate || a.endDate >= today);
      var editable = canEdit && (Perm.isAdmin() || Perm.hasArea(App.getSectorArea(a.sectorId)));
      return '<tr' + (isCurrent ? ' class="assign-current"' : '') + '>' +
        '<td><span class="assign-area" style="background:' + App.escapeHtml(area.color || '#64748b') + ';" title="' + App.escapeHtml(area.name) + '">' + App.escapeHtml(area.id || 'Dir.') + '</span></td>' +
        '<td>' + App.escapeHtml(sec.label) + '</td>' +
        '<td>' + D.formatDatePT(a.startDate) + '</td>' +
        '<td>' + (a.endDate ? D.formatDatePT(a.endDate) : '<em>em curso</em>') + '</td>' +
        '<td>' + App.escapeHtml(a.notes || '') + '</td>' +
        '<td class="assign-actions">' + (editable
          ? (a.endDate ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-assign-end="' + App.escapeHtml(a.id) + '">Terminar</button>') +
            '<button type="button" class="btn btn-ghost btn-sm" data-assign-del="' + App.escapeHtml(a.id) + '">Apagar</button>'
          : '') + '</td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="6"><em>Sem histórico: considera-se a enfermaria actual (' + App.escapeHtml(App.getSectorMeta(member.sector).label) + ').</em></td></tr>';

    var addForm = canEdit ? (
      '<div class="assign-add">' +
      '  <div class="form-field"><label for="as-sector">Nova enfermaria</label><select id="as-sector" class="input-select">' +
           buildSectorOptionsByArea(App.CONFIG.SECTORS, '') + '</select></div>' +
      '  <div class="form-field"><label for="as-start">Início</label><input type="date" id="as-start" class="input" value="' + today + '"></div>' +
      '  <div class="form-field"><label for="as-end">Fim (opcional)</label><input type="date" id="as-end" class="input"></div>' +
      '  <div class="form-field"><label for="as-notes">Notas</label><input type="text" id="as-notes" class="input" placeholder="Ex.: rotação de internato"></div>' +
      '  <div class="form-field"><label>&nbsp;</label><button type="button" class="btn btn-primary btn-sm" id="as-add">Registar colocação</button></div>' +
      '</div>' +
      '<small style="color:var(--text-light);">Para mudar de área: termine a colocação actual (último dia na área) e registe a nova com início no dia seguinte.</small>'
    ) : '';

    container.innerHTML =
      '<h4 class="assign-title">Histórico de colocações</h4>' +
      '<div class="table-wrap"><table class="data-table assign-table"><thead><tr><th>Área</th><th>Enfermaria</th><th>Início</th><th>Fim</th><th>Notas</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' + addForm;

    function rerender() { renderAssignmentSection(container, memberId); }
    if (App.UI && App.UI.enhanceDateInputs) App.UI.enhanceDateInputs(container);

    var addBtn = container.querySelector('#as-add');
    if (addBtn) {
      addBtn.addEventListener('click', async function () {
        try {
          var startVal = container.querySelector('#as-start').value;
          // Sem histórico: cria primeiro a colocação actual até à véspera da nova.
          if (!App.Store.getMemberAssignments(memberId).length && startVal) {
            await App.Store.saveAssignment({ memberId: memberId, sectorId: member.sector,
              startDate: member.stayStartDate && member.stayStartDate < startVal ? member.stayStartDate : D.addDaysISO(startVal, -365),
              endDate: D.addDaysISO(startVal, -1), notes: 'Colocação anterior' });
          }
          await App.Store.saveAssignment({
            memberId: memberId,
            sectorId: container.querySelector('#as-sector').value,
            startDate: startVal,
            endDate: container.querySelector('#as-end').value || null,
            notes: container.querySelector('#as-notes').value
          });
          App.UI.toast('Colocação registada.', 'success');
          rerender();
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }
    Array.prototype.forEach.call(container.querySelectorAll('[data-assign-end]'), function (btn) {
      btn.addEventListener('click', async function () {
        var a = list.find(function (x) { return x.id === btn.getAttribute('data-assign-end'); });
        var endVal = container.querySelector('#as-start') ? D.addDaysISO(container.querySelector('#as-start').value || today, -1) : today;
        try {
          await App.Store.saveAssignment(Object.assign({}, a, { endDate: endVal < a.startDate ? a.startDate : endVal }));
          App.UI.toast('Colocação terminada em ' + D.formatDatePT(endVal < a.startDate ? a.startDate : endVal) + '.', 'info');
          rerender();
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });
    Array.prototype.forEach.call(container.querySelectorAll('[data-assign-del]'), function (btn) {
      btn.addEventListener('click', async function () {
        var ok = await openConfirmModal({ title: 'Apagar colocação', message: 'Apagar esta colocação do histórico?', confirmLabel: 'Apagar', danger: true });
        if (!ok) return;
        try {
          await App.Store.deleteAssignment(btn.getAttribute('data-assign-del'));
          App.UI.toast('Colocação apagada.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
        rerender();
      });
    });
  }

  // Opções de enfermaria agrupadas por área (optgroup). sectors: lista de CONFIG.SECTORS.
  // Enfermarias que o utilizador pode atribuir (mais a actual da pessoa, se for outra).
  function sectorsForPerson(m) {
    var list = App.Store.Permissions.getAssignableSectors().slice();
    if (m && m.sector && !list.some(function (s) { return s.id === m.sector; })) {
      list.push(App.getSectorMeta(m.sector));
    }
    return list;
  }

  // Enfermaria por omissão para uma pessoa nova: a primeira enfermaria (não de coordenação) que o utilizador pode atribuir.
  function defaultWardForNew() {
    var list = App.Store.Permissions.getAssignableSectors();
    var ward = list.find(function (s) { return !s.isCoordination && s.areaId; }) || list[0];
    return ward ? ward.id : '';
  }

  function buildSectorOptionsByArea(sectors, selectedId) {
    var groups = [];
    var byKey = {};
    sectors.forEach(function (sx) {
      var key = sx.areaId || '';
      if (!byKey[key]) {
        byKey[key] = { label: App.getAreaMeta(sx.areaId).name, items: [] };
        groups.push(byKey[key]);
      }
      byKey[key].items.push(sx);
    });
    return groups.map(function (g) {
      return '<optgroup label="' + App.escapeHtml(g.label) + '">' + g.items.map(function (sx) {
        return '<option value="' + App.escapeHtml(sx.id) + '"' + (selectedId === sx.id ? ' selected' : '') + '>' + App.escapeHtml(sx.label) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }

  function openMemberModal(memberId, opts) {
    opts = opts || {};
    var existing = memberId ? App.Store.getMemberById(memberId) : null;
    var isNew = !existing;
    // Equipas da Urgência Externa na ficha (v2.23.0): pessoas das áreas com escalas, ou que já tenham equipa.
    var hasDuty = !isNew && existing.teamMember !== false && !App.isStudentCategory(existing.category) &&
      (App.Store.getDutyAreas().indexOf(App.getSectorArea(existing.sector)) >= 0 || App.Store.getState().dutyTeams.some(function (t) { return t.memberId === existing.id; }));
    var Perm = App.Store.Permissions;
    var me = App.Store.getCurrentUser();
    var editingSelf = !isNew && existing.id === me.id;
    if (existing && !editingSelf && !Perm.canManageMember(existing)) {
      if (App.UI && App.UI.toast) App.UI.toast('Só pode consultar esta pessoa: pertence a outra área ou tem um perfil de gestão.', 'warning');
      return;
    }
    var assignableSectors = Perm.getAssignableSectors();
    if (!assignableSectors.length) assignableSectors = App.CONFIG.SECTORS.slice();
    var defaultSector = (assignableSectors.find(function (sx) { return !sx.isCoordination; }) || assignableSectors[0] || {}).id || '';
    var m = existing || {
      title: '',
      name: '',
      email: '',
      sector: defaultSector,
      category: opts.nonTeam ? 'Outro' : 'Especialista',
      specialty: App.CONFIG.DEFAULT_SPECIALTY,
      mecanografico: '',
      omNumber: '',
      medicalSchool: App.CONFIG.DEFAULT_MEDICAL_SCHOOL,
      studentNumber: '',
      curricularYear: App.CONFIG.DEFAULT_STUDENT_YEAR,
      role: 'membro',
      vacationQuota: 22,
      stayStartDate: '',
      stayEndDate: '',
      teamMember: !opts.nonTeam,
      jobTitle: '',
      accessScopes: [],
      active: true
    };

    var currentTitle = m.title != null ? m.title : '';
    var titleOpts = App.CONFIG.TITLES.map(function (t) {
      var lbl = t === '' ? '(Sem título)' : t;
      return '<option value="' + App.escapeHtml(t) + '"' + (currentTitle === t ? ' selected' : '') + '>' + App.escapeHtml(lbl) + '</option>';
    }).join('');
    var sectorChoices = editingSelf && !Perm.isAdmin()
      ? App.CONFIG.SECTORS.filter(function (sx) { return sx.areaId === App.getSectorArea(existing.sector); })
      : assignableSectors.slice();
    if (m.sector && !sectorChoices.some(function (sx) { return sx.id === m.sector; })) {
      sectorChoices.unshift(App.getSectorMeta(m.sector));
    }
    var sectorOpts = buildSectorOptionsByArea(sectorChoices, m.sector);
    var catOpts = App.CONFIG.CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c.id) + '"' + (m.category === c.id ? ' selected' : '') + '>' + App.escapeHtml(c.label) + '</option>';
    }).join('');
    var currentSpec = m.specialty || App.CONFIG.DEFAULT_SPECIALTY;
    var specList = App.CONFIG.MEDICAL_SPECIALTIES.slice();
    if (specList.indexOf(currentSpec) < 0) specList.unshift(currentSpec);
    var specOpts = specList.map(function (sp) {
      return '<option value="' + App.escapeHtml(sp) + '"' + (currentSpec === sp ? ' selected' : '') + '>' + App.escapeHtml(sp) + '</option>';
    }).join('');
    var roleKeys = editingSelf && !Perm.isAdmin() ? [m.role] : Perm.getAssignableRoles().slice();
    if (m.role && roleKeys.indexOf(m.role) < 0) roleKeys.unshift(m.role);
    var roleOpts = roleKeys.map(function (k) {
      var r = App.CONFIG.ROLES[k] || { label: k };
      return '<option value="' + k + '"' + (m.role === k ? ' selected' : '') + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');
    var schoolDatalist = '<datalist id="mem-school-list">' + (App.CONFIG.MEDICAL_SCHOOLS || []).map(function (sc) {
      return '<option value="' + App.escapeHtml(sc) + '">';
    }).join('') + '</datalist>';
    var stuYearDatalist = '<datalist id="mem-student-year-list">' + (App.CONFIG.STUDENT_CURRICULAR_YEARS || []).map(function (yr) {
      return '<option value="' + App.escapeHtml(yr) + '">';
    }).join('') + '</datalist>';
    var currentSchool = (m.medicalSchool && String(m.medicalSchool).trim()) ? m.medicalSchool : App.CONFIG.DEFAULT_MEDICAL_SCHOOL;
    var currentStudentYear = (m.curricularYear && String(m.curricularYear).trim()) ? m.curricularYear : App.CONFIG.DEFAULT_STUDENT_YEAR;

    // Conta de acesso e convite por e-mail (Administradores, com Cloud; v2.9.0)
    var canInvite = Perm.isAdmin() && App.Store.getState().mode === 'cloud';
    var accStatus = isNew ? 'none' : App.Store.getAccountStatus(existing);
    var accountSectionHtml = '';
    if (canInvite) {
      var accText = accStatus === 'linked'
        ? '<span class="badge badge-success">Conta ativa</span> A pessoa já entra na app com o seu e-mail.'
        : accStatus === 'invited'
          ? '<span class="badge badge-warning">Convite por aceitar</span> Enviado em ' + App.escapeHtml(D.formatDatePT(String(existing.invitedAt).slice(0, 10))) + '.'
          : '<span class="badge">Sem conta</span> A pessoa ainda não tem acesso à app.';
      var accAction = '';
      if (isNew) {
        accAction = '<label class="checkbox-label" style="margin-top:6px;"><input type="checkbox" id="mem-invite" checked> Enviar convite por e-mail ao guardar</label>' +
          '<small style="color:var(--text-light);display:block;">A pessoa recebe um e-mail para definir a sua palavra-passe; a conta fica logo ligada a esta ficha, com o perfil, a área e a enfermaria escolhidos acima.</small>';
      } else if (accStatus === 'none') {
        accAction = '<button type="button" class="btn btn-secondary btn-sm" id="mem-invite-btn" style="margin-top:6px;">Guardar e enviar convite</button>';
      } else if (accStatus === 'invited') {
        accAction = '<button type="button" class="btn btn-secondary btn-sm" id="mem-invite-btn" data-resend="1" style="margin-top:6px;">Reenviar convite</button>';
      }
      accountSectionHtml = '<div class="assign-section account-section"><h4 style="margin:0 0 6px;">Conta de acesso</h4><div style="font-size:13px;">' + accText + '</div>' + accAction + '</div>';
    }

    // Tipo de utilizador, função e âmbitos de acesso (só Administradores; v2.9.0)
    var isAdminUser = Perm.isAdmin();
    var isTeam = m.teamMember !== false;
    var curScopes = Array.isArray(m.accessScopes) ? m.accessScopes : [];
    var typeHtml = '';
    var scopesHtml = '';
    if (isAdminUser) {
      typeHtml =
        '  <div class="form-field full"><label>Tipo de utilizador</label><div class="segmented" id="mem-kind">' +
        '<button type="button" class="segmented-btn' + (isTeam ? ' active' : '') + '" data-kind="team">Membro da equipa</button>' +
        '<button type="button" class="segmented-btn' + (!isTeam ? ' active' : '') + '" data-kind="user">Utilizador fora da equipa</button></div>' +
        '<small style="color:var(--text-light);">Um utilizador fora da equipa (p. ex. Secretariado) tem conta e perfil, mas não aparece nas listas, calendários, contagens, cobertura nem análises, e não regista ausências.</small></div>' +
        '  <div class="form-field full nonteam-only"><label for="mem-job">Função</label><input type="text" id="mem-job" class="input" list="mem-job-list" value="' + App.escapeHtml(m.jobTitle || '') + '" placeholder="Ex.: Secretariado"></div>' +
        '<datalist id="mem-job-list"><option value="Secretariado"><option value="Recursos Humanos"><option value="Direção Clínica"><option value="Auditoria"></datalist>';
      var areasList = (App.CONFIG.AREAS || []).filter(function (a) { return a.active !== false; });
      var boxes = '<label class="checkbox-label scope-dir"><input type="checkbox" class="mem-scope" value="dir"' + (curScopes.indexOf('dir') >= 0 ? ' checked' : '') + '> <strong>Direção e Coordenações</strong></label>';
      areasList.forEach(function (a) {
        var key = 'area:' + a.id;
        var wards = App.CONFIG.SECTORS.filter(function (x) { return x.areaId === a.id && x.active !== false; });
        boxes += '<div class="scope-area"><label class="checkbox-label"><input type="checkbox" class="mem-scope mem-scope-area" data-area="' + App.escapeHtml(a.id) + '" value="' + App.escapeHtml(key) + '"' + (curScopes.indexOf(key) >= 0 ? ' checked' : '') + '> <strong>' + App.escapeHtml(a.name) + '</strong> <small>(toda a área)</small></label>' +
          '<div class="scope-wards">' + wards.map(function (w) {
            var wk = 'sector:' + w.id;
            return '<label class="checkbox-label"><input type="checkbox" class="mem-scope" data-in-area="' + App.escapeHtml(a.id) + '" value="' + App.escapeHtml(wk) + '"' + (curScopes.indexOf(wk) >= 0 ? ' checked' : '') + '> ' + App.escapeHtml(w.label) + '</label>';
          }).join('') + '</div></div>';
      });
      scopesHtml = '<div class="assign-section scope-section"><h4 style="margin:0 0 4px;"><span class="nonteam-only">Âmbitos de acesso</span><span class="team-only">Âmbitos de acesso adicionais (opcional)</span></h4>' +
        '<p style="margin:0 0 8px;font-size:12px;color:var(--text-light);">O perfil escolhido aplica-se em cada área ou enfermaria marcada. <span class="team-only">Para um membro da equipa, a sua enfermaria (e área) já está incluída; marque aqui apenas o que acrescenta.</span><span class="nonteam-only">Marque pelo menos um âmbito (excepto para Administradores, que vêem todo o Serviço).</span></p>' +
        '<div class="scope-grid">' + boxes + '</div></div>';
    }

    var bodyHtml = (
      '<form class="form-grid">' +
      typeHtml +
      '  <div class="form-field"><label for="mem-title">Título</label><select id="mem-title" class="input-select">' + titleOpts + '</select></div>' +
      '  <div class="form-field"><label for="mem-name">Nome</label><input type="text" id="mem-name" class="input" value="' + App.escapeHtml(m.name) + '" placeholder="Ex.: Ana Silva"></div>' +
      '  <div class="form-field full"><label for="mem-email"><span class="tip-label" data-tooltip="Usado para associar automaticamente a conta quando o membro inicia sessão na Cloud.">Email (para login na Cloud)</span></label><input type="email" id="mem-email" class="input" value="' + App.escapeHtml(m.email || '') + '" placeholder="ana.silva@equipa.pt"></div>' +
      '  <div class="form-field team-only"><label for="mem-sector"><span class="tip-label" data-tooltip="Enfermaria actual. Ao mudá-la, indique se é uma correção ou uma mudança a partir de uma data; tudo fica no Histórico de colocações abaixo.">Enfermaria (Sector)</span></label><select id="mem-sector" class="input-select">' + sectorOpts + '</select></div>' +
      renderSectorChangeBox('mem', existing) +
      '  <div class="form-field team-only"><label for="mem-category">Categoria</label><select id="mem-category" class="input-select">' + catOpts + '</select></div>' +
      '  <div class="form-field" id="mem-mecanografico-wrap"><label for="mem-mecanografico">Nº Mecanográfico</label><input type="text" id="mem-mecanografico" class="input" value="' + App.escapeHtml(m.mecanografico || '') + '" placeholder="Ex.: 12345"></div>' +
      '  <div class="form-field" id="mem-om-wrap"><label for="mem-om-number">Nº OM</label><input type="text" id="mem-om-number" class="input" value="' + App.escapeHtml(m.omNumber || '') + '" placeholder="Ex.: 54321"></div>' +
      '  <div class="form-field" id="mem-school-wrap"><label for="mem-medical-school">Faculdade de Origem</label><input type="text" id="mem-medical-school" class="input" list="mem-school-list" value="' + App.escapeHtml(currentSchool) + '" placeholder="Ex.: FMUL"></div>' +
      '  <div class="form-field" id="mem-student-num-wrap"><label for="mem-student-number">Nº de Aluno</label><input type="text" id="mem-student-number" class="input" value="' + App.escapeHtml(m.studentNumber || '') + '" placeholder="Ex.: 20261234"></div>' +
      '  <div class="form-field full" id="mem-curricular-year-wrap"><label for="mem-curricular-year">Ano Curricular / UC</label><input type="text" id="mem-curricular-year" class="input" list="mem-student-year-list" value="' + App.escapeHtml(currentStudentYear) + '" placeholder="Ex.: 6.º Ano"></div>' +
      '  <div class="form-field full team-only"><label for="mem-specialty">Especialidade (Ordem dos Médicos)</label><select id="mem-specialty" class="input-select">' + specOpts + '</select></div>' +
      '  <div class="form-field"><label for="mem-role"><span class="tip-label" data-tooltip="Define o âmbito de permissões: Administrador (todo o Serviço), Coordenador de Área (a sua área), Gestor de Sector (gere a enfermaria), Membro Plus (vê os nomes da enfermaria), Membro Clássico (dados próprios + números), Consulta (leitura) ou Sem Acesso (bloqueado).">Perfil de Acesso</span></label><select id="mem-role" class="input-select">' + roleOpts + '</select></div>' +
      '  <div class="form-field team-only"><label for="mem-quota"><span class="tip-label" data-tooltip="Dias úteis de férias habituais por ano (predefinição: 22; Alunos: 0). Valem nos anos sem um número próprio; para definir os dias de um ano, use Aprovações › Férias por Ano.">Plafond Anual Férias (dias)</span></label><input type="number" id="mem-quota" class="input" min="0" max="60" value="' + Number(m.vacationQuota != null ? m.vacationQuota : 22) + '"></div>' +
      '  <div class="form-field team-only"><label for="mem-stay-start"><span class="tip-label" data-tooltip="Para colocações temporárias (ex.: internos em estágio). Deixar vazio se elemento permanente.">Permanência — Data Início</span></label><input type="date" id="mem-stay-start" class="input" value="' + App.escapeHtml(m.stayStartDate || '') + '"></div>' +
      '  <div class="form-field team-only"><label for="mem-stay-end"><span class="tip-label" data-tooltip="Último dia da colocação temporária na equipa. Deixar vazio se permanente.">Permanência — Data Fim</span></label><input type="date" id="mem-stay-end" class="input" value="' + App.escapeHtml(m.stayEndDate || '') + '"></div>' +
      '  <div class="form-field full team-only"><small style="color:var(--text-light);">Deixe as datas de permanência vazias para elementos permanentes; preencha apenas para colocações temporárias no sector.</small></div>' +
      '  <div class="form-field full"><label class="checkbox-label"><input type="checkbox" id="mem-active"' + (m.active !== false ? ' checked' : '') + '> Membro ativo</label></div>' +
      '</form>' +
      scopesHtml +
      accountSectionHtml +
      (isNew ? '' : '<div id="mem-assign-section" class="assign-section team-only"></div>') +
      (isNew || !hasDuty ? '' : '<div id="mem-duty-section" class="assign-section team-only"></div>') +
      schoolDatalist + stuYearDatalist
    );

    var canDeleteMember = !isNew && Perm.canManageTeam() && !editingSelf && Perm.canManageMember(existing);
    var leftFooter = canDeleteMember
      ? '<button type="button" class="btn btn-danger btn-sm" id="mem-delete">Remover</button>'
      : '';
    var footerHtml = '<div>' + leftFooter + '</div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="mem-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="mem-save">Guardar</button></div>';

    openModalHtml(isNew ? 'Adicionar Pessoa ou Utilizador' : (isTeam ? 'Editar Membro' : 'Editar Utilizador'), bodyHtml, footerHtml);

    var root = getRoot();
    if (existing) bindSectorChangeBox(root, 'mem', existing);
    var kindTeam = isTeam;
    var modalBox = root.querySelector('.modal-card') || root;
    function syncKind() {
      modalBox.classList.toggle('is-nonteam', !kindTeam);
      Array.prototype.forEach.call(root.querySelectorAll('#mem-kind [data-kind]'), function (b) {
        b.classList.toggle('active', (b.getAttribute('data-kind') === 'team') === kindTeam);
      });
      var catSelK = root.querySelector('#mem-category');
      if (!kindTeam && catSelK) catSelK.value = 'Outro';
      if (typeof syncCategoryFields === 'function' && kindTeam) syncCategoryFields();
      if (!kindTeam) {
        ['#mem-mecanografico-wrap', '#mem-om-wrap', '#mem-school-wrap', '#mem-student-num-wrap', '#mem-curricular-year-wrap'].forEach(function (sel) {
          var el = root.querySelector(sel);
          if (el) el.classList.add('hidden');
        });
      }
    }
    Array.prototype.forEach.call(root.querySelectorAll('#mem-kind [data-kind]'), function (b) {
      b.addEventListener('click', function () { kindTeam = b.getAttribute('data-kind') === 'team'; syncKind(); });
    });
    // Marcar uma área inteira torna redundantes as suas enfermarias.
    function syncScopeBoxes() {
      Array.prototype.forEach.call(root.querySelectorAll('.mem-scope-area'), function (ab) {
        Array.prototype.forEach.call(root.querySelectorAll('.mem-scope[data-in-area="' + ab.getAttribute('data-area') + '"]'), function (wb) {
          wb.disabled = ab.checked;
          if (ab.checked) wb.checked = false;
        });
      });
    }
    Array.prototype.forEach.call(root.querySelectorAll('.mem-scope-area'), function (ab) { ab.addEventListener('change', syncScopeBoxes); });
    syncScopeBoxes();
    function readScopes() {
      return Array.prototype.filter.call(root.querySelectorAll('.mem-scope'), function (c) { return c.checked && !c.disabled; }).map(function (c) { return c.value; });
    }
    // Enfermaria de referência de um utilizador fora da equipa (exigida pela base de dados; não define o acesso).
    function referenceSectorFor(scopes) {
      for (var i = 0; i < scopes.length; i++) {
        if (scopes[i].indexOf('sector:') === 0) return scopes[i].slice(7);
      }
      for (var j = 0; j < scopes.length; j++) {
        if (scopes[j].indexOf('area:') === 0) {
          var aId = scopes[j].slice(5);
          var w = App.CONFIG.SECTORS.find(function (x) { return x.areaId === aId && !x.isCoordination && x.active !== false; });
          if (w) return w.id;
        }
      }
      return (App.CONFIG.SECTORS.find(function (x) { return !x.areaId; }) || App.CONFIG.SECTORS[0]).id;
    }
    if (!isNew) renderAssignmentSection(root.querySelector('#mem-assign-section'), existing.id);
    if (!isNew && hasDuty) App.Views.Escalas.renderTeams(root.querySelector('#mem-duty-section'), existing.id);
    var catSel = root.querySelector('#mem-category');
    var mecWrap = root.querySelector('#mem-mecanografico-wrap');
    var omWrap = root.querySelector('#mem-om-wrap');
    var schoolWrap = root.querySelector('#mem-school-wrap');
    var stuNumWrap = root.querySelector('#mem-student-num-wrap');
    var stuYearWrap = root.querySelector('#mem-curricular-year-wrap');
    var schoolInp = root.querySelector('#mem-medical-school');
    var stuYearInp = root.querySelector('#mem-curricular-year');
    var specSel = root.querySelector('#mem-specialty');
    var roleSel = root.querySelector('#mem-role');
    var quotaInp = root.querySelector('#mem-quota');

    function syncCategoryFields() {
      var cat = catSel ? catSel.value : '';
      var isMed = App.isMedicalCategory(cat);
      var isStu = App.isStudentCategory(cat);
      if (mecWrap) mecWrap.classList.toggle('hidden', !isMed);
      if (omWrap) omWrap.classList.toggle('hidden', !isMed);
      if (schoolWrap) schoolWrap.classList.toggle('hidden', !isStu);
      if (stuNumWrap) stuNumWrap.classList.toggle('hidden', !isStu);
      if (stuYearWrap) stuYearWrap.classList.toggle('hidden', !isStu);
      if (isStu) {
        if (schoolInp && !schoolInp.value.trim()) {
          schoolInp.value = App.CONFIG.DEFAULT_MEDICAL_SCHOOL;
        }
        if (stuYearInp && !stuYearInp.value.trim()) {
          stuYearInp.value = App.CONFIG.DEFAULT_STUDENT_YEAR;
        }
        if (isNew) {
          if (specSel && specSel.value === 'Medicina Interna') specSel.value = 'Não aplicável / Outra';
          if (roleSel && roleSel.value === 'membro') roleSel.value = 'sem_acesso';
          if (quotaInp && Number(quotaInp.value) === 22) quotaInp.value = '0';
        }
      } else if (isMed && isNew) {
        if (specSel && specSel.value === 'Não aplicável / Outra') specSel.value = App.CONFIG.DEFAULT_SPECIALTY;
        if (roleSel && roleSel.value === 'sem_acesso') roleSel.value = 'membro';
        if (quotaInp && Number(quotaInp.value) === 0) quotaInp.value = '22';
      }
    }

    if (catSel) catSel.addEventListener('change', syncCategoryFields);
    syncCategoryFields();
    syncKind();
    // Sem e-mail ou com «Sem acesso» não há convite a enviar.
    var inviteChk = root.querySelector('#mem-invite');
    function syncInviteChk() {
      if (!inviteChk) return;
      var emailOk = !!root.querySelector('#mem-email').value.trim();
      var roleOk = roleSel && roleSel.value !== 'sem_acesso';
      inviteChk.disabled = !emailOk || !roleOk;
      if (inviteChk.disabled) inviteChk.checked = false;
      else if (!inviteChk.dataset.touched) inviteChk.checked = true;
    }
    if (inviteChk) {
      inviteChk.addEventListener('change', function () { inviteChk.dataset.touched = '1'; });
      root.querySelector('#mem-email').addEventListener('input', syncInviteChk);
      if (roleSel) roleSel.addEventListener('change', syncInviteChk);
      if (catSel) catSel.addEventListener('change', syncInviteChk);
      syncInviteChk();
    }

    root.querySelector('#mem-cancel').addEventListener('click', closeModal);
    var delMemberBtn = root.querySelector('#mem-delete');
    if (delMemberBtn) {
      delMemberBtn.addEventListener('click', async function () { if (await removeMember(existing)) closeModal(); });
    }
    async function doSave(inviteMode) {
      try {
        // Uma equipa da Urgência Externa já escrita também fica gravada (v2.25.0).
        var teamsBox = root.querySelector('#mem-duty-section');
        if (teamsBox && teamsBox.saveTyped) await teamsBox.saveTyped();
        var catVal = root.querySelector('#mem-category').value;
        var isMed = App.isMedicalCategory(catVal);
        var isStu = App.isStudentCategory(catVal);
        var memSectorVal = (isAdminUser && !kindTeam) ? (existing && existing.teamMember === false && !readScopes().length ? existing.sector : referenceSectorFor(readScopes())) : root.querySelector('#mem-sector').value;
        var memSectorChange = (isAdminUser && !kindTeam) ? null : readSectorChange(root, 'mem', existing, memSectorVal);
        var savedRecord = await App.Store.saveMember({
          sectorChange: memSectorChange,
          id: existing ? existing.id : null,
          revision: existing ? existing.revision : 0,
          userId: existing ? existing.userId : null,
          title: root.querySelector('#mem-title').value,
          name: root.querySelector('#mem-name').value,
          email: root.querySelector('#mem-email').value,
          sector: memSectorVal,
          category: catVal,
          specialty: root.querySelector('#mem-specialty').value,
          mecanografico: isMed ? root.querySelector('#mem-mecanografico').value : '',
          omNumber: isMed ? root.querySelector('#mem-om-number').value : '',
          medicalSchool: isStu ? (root.querySelector('#mem-medical-school').value.trim() || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) : '',
          studentNumber: isStu ? root.querySelector('#mem-student-number').value : '',
          curricularYear: isStu ? (root.querySelector('#mem-curricular-year').value.trim() || App.CONFIG.DEFAULT_STUDENT_YEAR) : '',
          role: root.querySelector('#mem-role').value,
          vacationQuota: Number(root.querySelector('#mem-quota').value),
          stayStartDate: root.querySelector('#mem-stay-start').value || null,
          stayEndDate: root.querySelector('#mem-stay-end').value || null,
          teamMember: isAdminUser ? kindTeam : undefined,
          jobTitle: isAdminUser ? (kindTeam ? '' : (root.querySelector('#mem-job').value || '')) : undefined,
          accessScopes: isAdminUser ? readScopes() : undefined,
          active: root.querySelector('#mem-active').checked
        });
        closeModal();
        App.UI.toast(isNew ? 'Membro adicionado.' : 'Dados do membro atualizados.', 'success');
      } catch (err) {
        App.UI.toast(err.message, 'error');
        return;
      }
      if (!inviteMode) return;
      var saved = savedRecord;
      try {
        var res = await App.Store.inviteMember(saved.id, inviteMode === 'resend');
        App.UI.toast(res.status === 'linked'
          ? 'Já existia uma conta com este e-mail; ficou ligada a ' + App.formatMemberName(saved) + '.'
          : 'Convite enviado para ' + saved.email + '.', 'success', 7000);
      } catch (err2) {
        App.UI.toast('A ficha foi guardada, mas o convite não foi enviado: ' + err2.message, 'error', 10000);
      }
    }
    onSave(root.querySelector('#mem-save'), function () {
      var invChk = root.querySelector('#mem-invite');
      return doSave(invChk && invChk.checked ? 'invite' : null);
    });
    var invBtn = root.querySelector('#mem-invite-btn');
    if (invBtn) {
      invBtn.addEventListener('click', function () {
        doSave(invBtn.getAttribute('data-resend') ? 'resend' : 'invite');
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Mudança de enfermaria na ficha (Equipa, Internos, Alunos): correção ou mudança com data (v2.15.1).
  function canChooseSectorChange(existing) {
    return !!existing && !!App.Store.Permissions.canManageAssignments && App.Store.Permissions.canManageAssignments(existing);
  }
  function renderSectorChangeBox(prefix, existing) {
    if (!canChooseSectorChange(existing)) return '';
    var today = D.todayISO();
    return (
      '<div class="form-field full sector-change-box" id="' + prefix + '-secchg" style="display:none;">' +
      '  <label>Como registar a alteração de enfermaria?</label>' +
      '  <label class="checkbox-label"><input type="radio" name="' + prefix + '-secchg-mode" value="correction"> ' +
      '<span><strong>Correção</strong>: a enfermaria anterior estava errada; a pessoa esteve sempre nesta (corrige a colocação actual desde o seu início).</span></label>' +
      '  <label class="checkbox-label"><input type="radio" name="' + prefix + '-secchg-mode" value="move"> ' +
      '<span><strong>Mudança</strong>: a pessoa passa para esta enfermaria a partir de </span>' +
      '<input type="date" class="input" id="' + prefix + '-secchg-date" value="' + today + '" style="max-width:170px;margin-left:6px;"></label>' +
      '  <small style="color:var(--text-light);">Fica registado no Histórico de colocações e conta nas matrizes e totais de cada dia.</small>' +
      '</div>'
    );
  }
  function bindSectorChangeBox(root, prefix, existing) {
    var box = root.querySelector('#' + prefix + '-secchg');
    var sel = root.querySelector('#' + prefix + '-sector');
    if (!box || !sel) return;
    // Quem estava «Por atribuir» nunca esteve noutra enfermaria: por omissão, é uma correção (v2.29.0).
    if (existing.sector === App.UNASSIGNED.sectorId) {
      root.querySelector('input[name="' + prefix + '-secchg-mode"][value="correction"]').checked = true;
    }
    function sync() { box.style.display = sel.value !== existing.sector ? '' : 'none'; }
    sel.addEventListener('change', sync);
    sync();
    var dateEl = root.querySelector('#' + prefix + '-secchg-date');
    if (dateEl) {
      dateEl.addEventListener('focus', function () {
        var mv = root.querySelector('input[name="' + prefix + '-secchg-mode"][value="move"]');
        if (mv) mv.checked = true;
      });
    }
  }
  // Devolve { mode, date } ou null; lança erro se a enfermaria mudou e não se escolheu o tipo.
  function readSectorChange(root, prefix, existing, newSector) {
    if (!canChooseSectorChange(existing) || !existing.sector || newSector === existing.sector) return null;
    var picked = root.querySelector('input[name="' + prefix + '-secchg-mode"]:checked');
    if (!picked) throw new Error('Indique se a alteração de enfermaria é uma correção ou uma mudança a partir de uma data.');
    var dateEl = root.querySelector('#' + prefix + '-secchg-date');
    var date = dateEl && dateEl.value ? dateEl.value : D.todayISO();
    return { mode: picked.value, date: date };
  }

  var UNLINKED_ACCOUNT_MESSAGE = 'Sessão iniciada, mas esta conta não está associada a nenhum membro ativo da equipa. ' +
    'Peça ao Coordenador que confirme, na aba Equipa, que o seu registo usa exatamente este email e tem um perfil com acesso.';

  var recoveryModalOpen = false;

  // Definir nova palavra-passe após abrir o link de recuperação recebido por email.
  function openPasswordRecoveryModal() {
    if (recoveryModalOpen) return;
    recoveryModalOpen = true;
    var isInvite = App.Cloud && typeof App.Cloud.getRecoveryKind === 'function' && App.Cloud.getRecoveryKind() === 'invite';
    var bodyHtml = (
      '<p style="margin:0;font-size:13px;">' + (isInvite
        ? 'Bem-vindo(a) à Gestão de Pessoas MI. Para concluir o convite, escolha a sua palavra-passe; nas próximas vezes entra com o seu e-mail e esta palavra-passe.'
        : 'Escolha a sua nova palavra-passe.') + '</p>' +
      '<div class="form-grid">' +
      '  <div class="form-field full"><label for="rec-pass">Nova palavra-passe</label><input type="password" id="rec-pass" class="input" placeholder="Mínimo ' + App.MIN_PASSWORD + ' caracteres" autocomplete="new-password"></div>' +
      '  <div class="form-field full"><label for="rec-pass2">Repetir nova palavra-passe</label><input type="password" id="rec-pass2" class="input" autocomplete="new-password"></div>' +
      (App.Store.getState().mfaPendingUser ? mfaCodeFieldHtml('rec-code') : '') +
      '</div>'
    );
    var footerHtml = '<div></div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="rec-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="rec-submit">Guardar nova palavra-passe</button></div>';
    openModalHtml(isInvite ? 'Definir a sua Palavra-passe' : 'Definir Nova Palavra-passe', bodyHtml, footerHtml);
    var root = getRoot();
    var saveBtn = root.querySelector('#rec-submit');
    var busy = false;
    root.querySelector('#rec-cancel').addEventListener('click', function () {
      recoveryModalOpen = false;
      closeModal();
    });
    saveBtn.addEventListener('click', async function () {
      if (busy) return;
      var p1 = root.querySelector('#rec-pass').value;
      var p2 = root.querySelector('#rec-pass2').value;
      if (!p1 || p1.length < App.MIN_PASSWORD) {
        App.UI.toast('A palavra-passe deve ter pelo menos ' + App.MIN_PASSWORD + ' caracteres.', 'warning');
        return;
      }
      if (p1 !== p2) {
        App.UI.toast('As duas palavras-passe não coincidem.', 'warning');
        return;
      }
      busy = true;
      saveBtn.disabled = true;
      try {
        var mfaUser = App.Store.getState().mfaPendingUser;
        if (mfaUser) await App.Cloud.verifyMfa(root.querySelector('#rec-code').value);
        await App.Cloud.updatePassword(p1);
        if (mfaUser) await App.Store.activateCloudSession(mfaUser);
        recoveryModalOpen = false;
        closeModal();
        App.UI.toast(isInvite ? 'Palavra-passe definida. Bem-vindo(a)!' : 'Palavra-passe alterada com sucesso.', 'success');
      } catch (err) {
        App.UI.toast('Não foi possível alterar a palavra-passe: ' + App.Cloud.translateAuthError(err), 'error');
        busy = false;
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    });
  }

  // Mudar a palavra-passe com a sessão iniciada (menu da conta; v2.10.0).
  // Pede a palavra-passe actual para confirmar que é a própria pessoa.
  async function openChangePasswordModal() {
    var st = App.Store.getState();
    var email = st.cloudUser && st.cloudUser.email;
    if (st.mode !== 'cloud' || !email) {
      App.UI.toast('Para mudar a palavra-passe, inicie primeiro sessão na Cloud.', 'warning');
      return;
    }
    var hasMfa = await App.Cloud.hasMfa().catch(function () { return false; });
    var bodyHtml = (
      '<p style="margin:0;font-size:13px;">Conta: <strong>' + App.escapeHtml(email) + '</strong></p>' +
      '<div class="form-grid">' +
      '  <div class="form-field full"><label for="cp-current">Palavra-passe actual</label><input type="password" id="cp-current" class="input" autocomplete="current-password"></div>' +
      '  <div class="form-field full"><label for="cp-new">Nova palavra-passe</label><input type="password" id="cp-new" class="input" placeholder="Mínimo ' + App.MIN_PASSWORD + ' caracteres" autocomplete="new-password"></div>' +
      '  <div class="form-field full"><label for="cp-new2">Repetir nova palavra-passe</label><input type="password" id="cp-new2" class="input" autocomplete="new-password"></div>' +
      (hasMfa ? mfaCodeFieldHtml('cp-code') : '') +
      '</div>' +
      '<p style="margin:0;font-size:12px;color:var(--text-light);">Não se lembra da actual? Termine a sessão e, no ecrã de entrada, use «Esqueci-me da palavra-passe».</p>'
    );
    var footerHtml = '<div></div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="cp-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="cp-save">Mudar palavra-passe</button></div>';
    openModalHtml('Mudar Palavra-passe', bodyHtml, footerHtml);
    var root = getRoot();
    var saveBtn = root.querySelector('#cp-save');
    var busy = false;
    root.querySelector('#cp-cancel').addEventListener('click', closeModal);
    var cur = root.querySelector('#cp-current');
    if (cur) cur.focus();
    saveBtn.addEventListener('click', async function () {
      if (busy) return;
      var current = root.querySelector('#cp-current').value;
      var p1 = root.querySelector('#cp-new').value;
      var p2 = root.querySelector('#cp-new2').value;
      if (!current) { App.UI.toast('Escreva a palavra-passe actual.', 'warning'); return; }
      if (!p1 || p1.length < App.MIN_PASSWORD) { App.UI.toast('A nova palavra-passe deve ter pelo menos ' + App.MIN_PASSWORD + ' caracteres.', 'warning'); return; }
      if (p1 !== p2) { App.UI.toast('As duas palavras-passe novas não coincidem.', 'warning'); return; }
      if (p1 === current) { App.UI.toast('A nova palavra-passe tem de ser diferente da actual.', 'warning'); return; }
      busy = true;
      saveBtn.disabled = true;
      try {
        try {
          await App.Cloud.signIn(email, current);
        } catch (errCur) {
          throw new Error('A palavra-passe actual não está correcta.');
        }
        // Confirmar a palavra-passe abre uma sessão nova, que também precisa do código.
        if (hasMfa) await App.Cloud.verifyMfa(root.querySelector('#cp-code').value);
        await App.Cloud.updatePassword(p1);
        closeModal();
        App.UI.toast('Palavra-passe alterada com sucesso.', 'success');
      } catch (err) {
        App.UI.toast('Não foi possível mudar a palavra-passe: ' + (App.Cloud.translateAuthError ? App.Cloud.translateAuthError(err) : err.message), 'error');
        busy = false;
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Verificação em dois passos (facultativa; v2.21.0)
  // ---------------------------------------------------------------------------
  function mfaCodeFieldHtml(id) {
    return '<div class="form-field full"><label for="' + id + '">Código de 6 algarismos da sua aplicação de códigos</label>' +
      '<input type="text" id="' + id + '" class="input" inputmode="numeric" autocomplete="one-time-code" maxlength="7"></div>';
  }

  // Segundo passo da entrada. Cancelar termina a sessão: sem o código não há acesso aos dados.
  function openMfaChallengeModal(user) {
    openModalHtml('Verificação em Dois Passos',
      '<p style="margin:0;font-size:13px;">Abra no telemóvel a aplicação de códigos que associou a esta conta e escreva o código que ela mostra.</p>' +
      '<div class="form-grid">' + mfaCodeFieldHtml('mfa-code') + '</div>' +
      '<p style="margin:0;font-size:12px;color:var(--text-light);">Ficou sem o telemóvel? Contacte um Administrador do Serviço.</p>',
      '<div></div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="mfa-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="mfa-ok">Entrar</button></div>');
    var root = getRoot();
    var input = root.querySelector('#mfa-code');
    var okBtn = root.querySelector('#mfa-ok');
    var cancel = async function () {
      closeModal();
      App.Store.getState().mfaPendingUser = null;
      try { await App.Cloud.signOut(); } catch (e) { /* ignorar */ }
    };
    root.querySelector('#mfa-cancel').addEventListener('click', cancel);
    root.querySelector('#modal-close-x').addEventListener('click', cancel);
    onSave(okBtn, async function () {
      try {
        await App.Cloud.verifyMfa(input.value);
        await App.Store.activateCloudSession(user);
        closeModal();
        App.UI.toast(App.Store.isCloudProfileLinked() ? 'Sessão iniciada na Cloud!' : UNLINKED_ACCOUNT_MESSAGE, App.Store.isCloudProfileLinked() ? 'success' : 'warning');
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') okBtn.click(); });
    input.focus();
  }

  // Activar ou desactivar a verificação em dois passos (menu da conta).
  async function openMfaSettingsModal() {
    var active;
    var setup;
    try {
      active = await App.Cloud.hasMfa();
      if (!active) setup = await App.Cloud.startMfa();
    } catch (err) {
      App.UI.toast('Não foi possível abrir a verificação em dois passos: ' + App.Cloud.translateAuthError(err), 'error');
      return;
    }
    var close = '<button type="button" class="btn btn-secondary" id="mfa-close">Fechar</button>';
    if (active) {
      openModalHtml('Verificação em Dois Passos',
        '<div class="banner banner-success"><div>A verificação em dois passos está <strong>ativa</strong> nesta conta.</div></div>' +
        '<p style="margin:0;font-size:13px;">Para mudar de telemóvel, desative-a e volte a ativá-la no telemóvel novo.</p>',
        '<button type="button" class="btn btn-danger" id="mfa-off">Desativar</button>' + close);
    } else {
      openModalHtml('Ativar a Verificação em Dois Passos',
        '<p style="margin:0;font-size:13px;">Além da palavra-passe, a entrada passa a pedir um código que só o seu telemóvel mostra. Recomendada a Administradores e Coordenadores.</p>' +
        '<ol style="margin:0;padding-left:20px;font-size:13px;line-height:1.6;"><li>Instale no telemóvel uma aplicação de códigos, como o Google Authenticator ou o Microsoft Authenticator.</li>' +
        '<li>Nessa aplicação, acrescente uma conta e aponte a câmara a este quadrado:</li></ol>' +
        '<div style="text-align:center;"><img alt="Código QR para a aplicação de códigos" width="180" height="180" style="background:#fff;padding:8px;border-radius:8px;" src="' + App.escapeHtml(setup.qr) + '">' +
        '<div style="font-size:12px;color:var(--text-light);">Sem câmara, escreva esta chave: <code style="word-break:break-all;">' + App.escapeHtml(setup.secret) + '</code></div></div>' +
        '<div class="form-grid">' + mfaCodeFieldHtml('mfa-new-code') + '</div>',
        close + '<button type="button" class="btn btn-primary" id="mfa-on">Ativar</button>');
    }
    var root = getRoot();
    root.querySelector('#mfa-close').addEventListener('click', closeModal);
    var onBtn = root.querySelector('#mfa-on');
    if (onBtn) {
      onSave(onBtn, async function () {
        try {
          await App.Cloud.confirmMfa(setup.factorId, root.querySelector('#mfa-new-code').value);
          closeModal();
          App.UI.toast('Verificação em dois passos ativada. Na próxima entrada, tenha o telemóvel consigo.', 'success', 8000);
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }
    var offBtn = root.querySelector('#mfa-off');
    if (offBtn) {
      onSave(offBtn, async function () {
        var ok = await openConfirmModal({ title: 'Desativar a verificação em dois passos', message: 'A entrada volta a pedir apenas a palavra-passe. Continuar?', confirmLabel: 'Desativar', danger: true });
        if (!ok) return;
        try {
          await App.Cloud.removeMfa();
          closeModal();
          App.UI.toast('Verificação em dois passos desativada.', 'info');
        } catch (err) {
          App.UI.toast('Não foi possível desativar: ' + App.Cloud.translateAuthError(err), 'error');
        }
      });
    }
  }

  function openAuthModal(initialMode) {
    var mode = initialMode === 'signup' ? 'signup' : 'login';
    function renderBody() {
      var isLogin = mode === 'login';
      var bodyHtml = (
        '<div class="segmented" style="align-self:flex-start;">' +
        '  <button type="button" class="segmented-btn' + (isLogin ? ' active' : '') + '" id="auth-tab-login">Entrar</button>' +
        '  <button type="button" class="segmented-btn' + (!isLogin ? ' active' : '') + '" id="auth-tab-signup">Criar Conta</button>' +
        '</div>' +
        '<div class="form-grid">' +
        '  <div class="form-field full"><label for="auth-email">Email</label><input type="email" id="auth-email" class="input" placeholder="nome@equipa.pt"></div>' +
        '  <div class="form-field full"><label for="auth-pass">Palavra-passe</label><input type="password" id="auth-pass" class="input" placeholder="' + (isLogin ? '' : 'Mínimo ' + App.MIN_PASSWORD + ' caracteres') + '"></div>' +
        '</div>' +
        (isLogin ? '<div><button type="button" class="btn btn-link btn-sm" id="auth-forgot" style="padding:0;">Esqueci-me da palavra-passe</button></div>' : '') +
        '<p style="margin:0;font-size:12px;color:#64748b;">' + (isLogin
          ? 'Ao iniciar sessão, a sua conta é associada automaticamente ao seu perfil de membro pelo email.'
          : 'Só é possível criar conta com o email registado por um Administrador ou Coordenador de Área na aba Equipa. Depois de criar a conta, confirme-a através do email que irá receber.') + '</p>'
      );
      var footerHtml = '<div></div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="auth-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="auth-submit">' + (isLogin ? 'Entrar' : 'Criar Conta') + '</button></div>';
      openModalHtml('Autenticação na Cloud (Supabase)', bodyHtml, footerHtml);

      var root = getRoot();
      root.querySelector('#auth-tab-login').addEventListener('click', function () { mode = 'login'; renderBody(); });
      root.querySelector('#auth-tab-signup').addEventListener('click', function () { mode = 'signup'; renderBody(); });
      root.querySelector('#auth-cancel').addEventListener('click', closeModal);
      var submitBtn = root.querySelector('#auth-submit');
      var submitting = false;
      var forgotBtn = root.querySelector('#auth-forgot');
      if (forgotBtn) {
        forgotBtn.addEventListener('click', async function () {
          if (submitting) return;
          var forgotEmail = root.querySelector('#auth-email').value.trim();
          if (!forgotEmail) {
            App.UI.toast('Escreva primeiro o seu email no campo Email e volte a carregar em "Esqueci-me da palavra-passe".', 'warning');
            return;
          }
          submitting = true;
          forgotBtn.disabled = true;
          try {
            await App.Cloud.resetPassword(forgotEmail);
            closeModal();
            App.UI.toast('Se este email estiver registado, receberá dentro de minutos uma mensagem com um link para definir nova palavra-passe (verifique também o Spam).', 'info', 9000);
          } catch (err) {
            App.UI.toast('Não foi possível enviar o email: ' + App.Cloud.translateAuthError(err), 'error');
            submitting = false;
            if (forgotBtn.isConnected) forgotBtn.disabled = false;
          }
        });
      }
      submitBtn.addEventListener('click', async function () {
        // Evita pedidos (e emails de confirmação) duplicados por duplo clique.
        if (submitting) return;
        var email = root.querySelector('#auth-email').value.trim();
        var pass = root.querySelector('#auth-pass').value;
        if (!email || !pass) {
          App.UI.toast('Preencha email e palavra-passe.', 'warning');
          return;
        }
        submitting = true;
        submitBtn.disabled = true;
        var originalLabel = submitBtn.textContent;
        submitBtn.textContent = 'A processar…';
        try {
          if (mode === 'signup' && pass.length < App.MIN_PASSWORD) {
            throw new Error('A palavra-passe deve ter pelo menos ' + App.MIN_PASSWORD + ' caracteres.');
          }
          if (mode === 'login') {
            var res = await App.Cloud.signIn(email, pass);
            if (await App.Cloud.needsMfa()) {
              openMfaChallengeModal(res.user);
              return;
            }
            await App.Store.activateCloudSession(res.user);
            closeModal();
            if (App.Store.isCloudProfileLinked()) {
              App.UI.toast('Sessão iniciada na Cloud!', 'success');
            } else {
              App.UI.toast(UNLINKED_ACCOUNT_MESSAGE, 'warning', 12000);
            }
          } else {
            var resUp = await App.Cloud.signUp(email, pass);
            if (resUp.session && resUp.user) {
              await App.Store.activateCloudSession(resUp.user);
              closeModal();
              if (App.Store.isCloudProfileLinked()) {
                App.UI.toast('Conta criada e ligada com sucesso!', 'success');
              } else {
                App.UI.toast(UNLINKED_ACCOUNT_MESSAGE, 'warning', 12000);
              }
            } else {
              closeModal();
              App.UI.toast('Conta criada! Abra o email de confirmação (verifique também o Spam) e clique no link. Não volte a carregar em Criar Conta.', 'info');
            }
          }
        } catch (err) {
          var friendly = (App.Cloud && typeof App.Cloud.translateAuthError === 'function')
            ? App.Cloud.translateAuthError(err)
            : (err && err.message);
          App.UI.toast('Erro de autenticação: ' + friendly, 'error');
          submitting = false;
          if (submitBtn.isConnected) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalLabel;
          }
        }
      });
    }
    renderBody();
  }

  function openTeamExportModal(initialFilters) {
    var flt = Object.assign({
      sector: 'ALL',
      category: 'ALL',
      role: 'ALL',
      specialty: 'ALL',
      status: 'ALL'
    }, initialFilters || {});

    var state = App.Store.getState();
    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var effSec = visibleSectors.length === 1 ? visibleSectors[0].id : flt.sector;
    var sectorOpts = visibleSectors.length === 1
      ? '<option value="' + App.escapeHtml(visibleSectors[0].id) + '" selected>' + App.escapeHtml(visibleSectors[0].label) + '</option>'
      : '<option value="ALL">Todos os Sectores</option>' + visibleSectors.map(function (s) {
          return '<option value="' + App.escapeHtml(s.id) + '"' + App.msSel(effSec, s.id) + '>' + App.escapeHtml(s.label) + '</option>';
        }).join('');
    var catOpts = '<option value="ALL">Todas as Categorias</option>' + App.CONFIG.CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c.id) + '"' + App.msSel(flt.category, c.id) + '>' + App.escapeHtml(c.label) + '</option>';
    }).join('');
    var roleOpts = '<option value="ALL">Todas as Funções</option>' + Object.keys(App.CONFIG.ROLES).map(function (k) {
      var r = App.CONFIG.ROLES[k];
      return '<option value="' + k + '"' + App.msSel(flt.role, k) + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');
    var specsPresent = {};
    state.members.forEach(function (m) {
      if (App.Store.Permissions.canViewMember(m)) specsPresent[m.specialty || App.CONFIG.DEFAULT_SPECIALTY] = true;
    });
    App.CONFIG.MEDICAL_SPECIALTIES.forEach(function (sp) { specsPresent[sp] = true; });
    var specList = Object.keys(specsPresent).sort(function (a, b) { return a.localeCompare(b, 'pt'); });
    var specOpts = '<option value="ALL">Todas as Especialidades</option>' + specList.map(function (sp) {
      return '<option value="' + App.escapeHtml(sp) + '"' + App.msSel(flt.specialty, sp) + '>' + App.escapeHtml(sp) + '</option>';
    }).join('');
    var statusOpts = '<option value="ALL"' + App.msSel(flt.status, 'ALL') + '>Todos os Estados</option>' +
      '<option value="active"' + App.msSel(flt.status, 'active') + '>Ativos</option>' +
      '<option value="inactive"' + App.msSel(flt.status, 'inactive') + '>Inativos</option>';

    var bodyHtml = (
      '<form class="form-grid">' +
      '  <div class="form-field"><label for="texp-sector">Sector</label><select id="texp-sector" class="input-select" multiple data-ms="">' + sectorOpts + '</select></div>' +
      '  <div class="form-field"><label for="texp-category">Categoria</label><select id="texp-category" class="input-select" multiple data-ms="">' + catOpts + '</select></div>' +
      '  <div class="form-field"><label for="texp-role">Função (Perfil)</label><select id="texp-role" class="input-select" multiple data-ms="">' + roleOpts + '</select></div>' +
      '  <div class="form-field"><label for="texp-status">Estado</label><select id="texp-status" class="input-select" multiple data-ms="">' + statusOpts + '</select></div>' +
      '  <div class="form-field full"><label for="texp-specialty">Especialidade</label><select id="texp-specialty" class="input-select" multiple data-ms="">' + specOpts + '</select></div>' +
      '</form>' +
      '<div id="texp-preview" class="banner banner-info"></div>'
    );

    var footerHtml = '<div></div><div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '<button type="button" class="btn btn-secondary" id="texp-cancel">Fechar</button>' +
      '<button type="button" class="btn btn-secondary" id="texp-xlsx">Gerar XLSX</button>' +
      '<button type="button" class="btn btn-primary" id="texp-pdf">Gerar PDF</button>' +
      '</div>';

    openModalHtml('Exportar Lista da Equipa', bodyHtml, footerHtml);

    var root = getRoot();
    function readFilters() {
      return {
        sector: App.readFilter(root.querySelector('#texp-sector')),
        category: App.readFilter(root.querySelector('#texp-category')),
        role: App.readFilter(root.querySelector('#texp-role')),
        specialty: App.readFilter(root.querySelector('#texp-specialty')),
        status: App.readFilter(root.querySelector('#texp-status'))
      };
    }
    function refreshPreview() {
      var cur = readFilters();
      var list = App.Views.Team.getFilteredTeamMembers(cur);
      root.querySelector('#texp-preview').innerHTML = '<div><strong>' + list.length + ' elemento(s)</strong> correspondem aos critérios selecionados.</div>';
    }

    ['#texp-sector', '#texp-category', '#texp-role', '#texp-specialty', '#texp-status'].forEach(function (sel) {
      root.querySelector(sel).addEventListener('change', refreshPreview);
    });
    refreshPreview();

    root.querySelector('#texp-cancel').addEventListener('click', closeModal);
    root.querySelector('#texp-pdf').addEventListener('click', function () {
      try {
        var cur = readFilters();
        var list = App.Views.Team.getFilteredTeamMembers(cur);
        var year = D.parseISO(D.todayISO()).getFullYear();
        var runTeam = function () { App.PdfExport.exportTeamPDF(list, App.Views.Team.formatTeamFiltersSummary(cur), year); };
        closeModal();
        if (App.PdfDialog) {
          App.PdfDialog.run({ key: 'equipa', title: 'PDF — Lista da Equipa', sections: [
            { id: 'resumo', label: 'Resumo da seleção' },
            { id: 'lista', label: 'Lista nominal' }
          ] }, runTeam);
          return;
        }
        runTeam();
        App.UI.toast('PDF da equipa gerado com sucesso.', 'success');
      } catch (err) {
        App.UI.toast('Erro ao gerar PDF: ' + err.message, 'error');
      }
    });
    root.querySelector('#texp-xlsx').addEventListener('click', async function () {
      try {
        var cur = readFilters();
        var list = App.Views.Team.getFilteredTeamMembers(cur);
        var year = D.parseISO(D.todayISO()).getFullYear();
        await App.XlsxExport.exportTeamXLSX(list, App.Views.Team.formatTeamFiltersSummary(cur), year);
        closeModal();
        App.UI.toast('XLSX da equipa gerado com sucesso.', 'success');
      } catch (err) {
        App.UI.toast('Erro ao gerar XLSX: ' + err.message, 'error');
      }
    });
  }

  // (v3.0.2) O que a importação muda numa ficha existente. Uma célula vazia não muda nada.
  function importChanges(m) {
    var before = m.id ? App.Store.getMemberById(m.id) : null;
    if (!before) return [];
    var date = function (v) { return v ? D.formatDatePT(v) : ''; };
    var roleLabel = function (r) { return (App.CONFIG.ROLES[r] || {}).label || r; };
    var tutorName = function (id) { var t = id ? App.Store.getMemberById(id) : null; return t ? App.formatMemberName(t) : ''; };
    var out = [];
    function check(label, field, show, clearable) {
      var next = m[field];
      if (next === undefined || next === null || (next === '' && !clearable)) return;
      var prev = before[field] === undefined || before[field] === null ? '' : before[field];
      if (String(prev) === String(next)) return;
      out.push({ label: label, from: show ? show(prev) : String(prev), to: show ? show(next) : String(next), key: field });
    }
    check('Perfil', 'role', roleLabel);
    check('Estado', 'active', function (v) { return v === false ? 'Inativo' : 'Ativo'; });
    check('Enfermaria', 'sector');
    check('Categoria', 'category');
    check('Título', 'title', null, true);
    check('Nome', 'name');
    check('Email', 'email');
    check('Especialidade', 'specialty');
    check('Plafond', 'vacationQuota', function (v) { return v + 'd'; });
    check('Início da permanência', 'stayStartDate', date);
    check('Fim da permanência', 'stayEndDate', date);
    check('Início do internato', 'internStartDate', date);
    check('Orientador', 'tutorId', tutorName);
    check('Origem', 'originService');
    check('Notas de formação', 'trainingNotes');
    check('N.º mecanográfico', 'mecanografico');
    check('N.º OM', 'omNumber');
    check('Faculdade', 'medicalSchool');
    check('N.º de aluno', 'studentNumber');
    check('Ano curricular', 'curricularYear');
    return out;
  }

  function openTeamImportModal(parsed) {
    parsed = parsed || { valid: [], errors: [], createsCount: 0, updatesCount: 0 };
    var valid = parsed.valid || [];
    var errors = parsed.errors || [];

    var summaryHtml = (
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' +
      '  <span class="badge badge-status-aprovada">Novos: ' + parsed.createsCount + '</span>' +
      '  <span class="badge badge-sector">Atualizações: ' + parsed.updatesCount + '</span>' +
      '  <span class="badge ' + (errors.length ? 'badge-status-rejeitada' : 'badge-status-aprovada') + '">Erros: ' + errors.length + '</span>' +
      '</div>'
    );

    var pending = valid.filter(function (m) { return m.sector === App.UNASSIGNED.sectorId; }).length;
    if (pending) {
      summaryHtml += (
        '<div class="banner banner-info" style="margin-bottom:12px;"><div><strong>Ainda sem enfermaria: ' + pending + '.</strong> ' +
        'Ficam na área provisória «' + App.escapeHtml(App.UNASSIGNED.name) + '». Quando souber as enfermarias, preencha-as no mesmo ficheiro e importe-o de novo, ou altere cada ficha.</div></div>'
      );
    }

    var errorsHtml = '';
    if (errors.length > 0) {
      errorsHtml = (
        '<div class="banner banner-warning" style="margin-bottom:12px;"><div>' +
        '<strong>Linhas ignoradas por erro (' + errors.length + '):</strong><ul style="margin:6px 0 0 18px;">' +
        errors.slice(0, 12).map(function (e) {
          return '<li>Linha ' + e.rowNumber + ' (' + App.escapeHtml(e.name) + '): ' + App.escapeHtml(e.messages.join('; ')) + '</li>';
        }).join('') +
        (errors.length > 12 ? '<li>...e mais ' + (errors.length - 12) + ' linha(s).</li>' : '') +
        '</ul></div></div>'
      );
    }

    var changes = valid.map(importChanges);
    var roleChanges = changes.filter(function (list) { return list.some(function (c) { return c.key === 'role'; }); }).length;
    if (parsed.updatesCount) {
      summaryHtml += '<div class="banner ' + (roleChanges ? 'banner-warning' : 'banner-info') + '" style="margin-bottom:12px;"><div>' +
        (roleChanges ? '<strong>⚠ Muda o perfil de acesso de ' + roleChanges + ' pessoa(s).</strong> ' : '') +
        'As células vazias e as colunas em falta mantêm o que está na ficha. Por baixo de cada nome vê o que muda.</div></div>';
    }

    // As fichas que mudam aparecem sempre, mesmo para lá das primeiras 40 linhas.
    var shown = 0;
    var previewRows = valid.map(function (m, i) {
      if (i >= 40 && !changes[i].length) return '';
      shown += 1;
      var diffHtml = m.action !== 'update' ? '' : '<div style="font-size:12px;margin-top:4px;">' + (changes[i].length
        ? changes[i].map(function (c) {
          return '<div' + (c.key === 'role' ? ' style="color:var(--danger);font-weight:700;"' : '') + '>' + App.escapeHtml(c.label) + ': ' + App.escapeHtml(c.from || 'vazio') + ' → <strong>' + App.escapeHtml(c.to || 'vazio') + '</strong></div>';
        }).join('')
        : '<span style="color:var(--text-light);">Sem alterações</span>') + '</div>';
      var roleMeta = App.CONFIG.ROLES[m.role] || App.CONFIG.ROLES.membro;
      return (
        '<tr>' +
        '<td><span class="badge ' + (m.action === 'update' ? 'badge-sector' : 'badge-status-aprovada') + '">' + (m.action === 'update' ? 'Atualizar' : 'Novo') + '</span></td>' +
        '<td><strong>' + App.escapeHtml(App.formatMemberName(m)) + '</strong><br><small style="color:var(--text-light);">' + App.escapeHtml(m.email || 'Sem email') + '</small>' + diffHtml + '</td>' +
        '<td>' + App.escapeHtml(m.sector) + '</td>' +
        '<td>' + App.escapeHtml(m.category) + '</td>' +
        '<td>' + App.escapeHtml(roleMeta.label) + '</td>' +
        '<td class="num">' + m.vacationQuota + 'd</td>' +
        '<td>' + (m.active ? 'Ativo' : 'Inativo') + '</td>' +
        '</tr>'
      );
    }).join('');

    var bodyHtml = (
      summaryHtml +
      errorsHtml +
      (valid.length === 0
        ? '<div class="empty-state">Não existem registos válidos para importar neste ficheiro.</div>'
        : '<div class="table-wrap" style="max-height:340px;overflow-y:auto;"><table class="data-table"><thead><tr><th>Ação</th><th>Nome / Email</th><th>Sector</th><th>Categoria</th><th>Perfil</th><th class="num">Plafond</th><th>Estado</th></tr></thead><tbody>' +
          previewRows +
          '</tbody></table></div>' +
          (shown < valid.length ? '<p class="help-text" style="margin-top:8px;">A mostrar ' + shown + ' de ' + valid.length + ' registos válidos (os restantes não têm alterações ou são novos).</p>' : '')
      )
    );

    var footerHtml = (
      '<div></div>' +
      '<div style="display:flex;gap:8px;">' +
      '  <button type="button" class="btn btn-secondary" id="timp-cancel">Cancelar</button>' +
      (valid.length > 0 ? '<button type="button" class="btn btn-primary" id="timp-confirm">Importar ' + valid.length + ' Membro(s)</button>' : '') +
      '</div>'
    );

    openModalHtml('Pré-visualização de Importação XLSX', bodyHtml, footerHtml);

    var root = getRoot();
    root.querySelector('#timp-cancel').addEventListener('click', closeModal);
    var confirmBtn = root.querySelector('#timp-confirm');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', async function () {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'A importar...';
        try {
          var res = await App.Store.importTeamMembers(valid);
          closeModal();
          App.UI.toast('Importação concluída: ' + res.added + ' adicionado(s), ' + res.updated + ' atualizado(s).', 'success');
        } catch (err) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Importar ' + valid.length + ' Membro(s)';
          App.UI.toast('Erro ao importar: ' + err.message, 'error');
        }
      });
    }
  }

  function openInternModal(memberId) {
    var existing = memberId ? App.Store.getMemberById(memberId) : null;
    if (existing && !App.Store.Permissions.canManageMember(existing)) {
      if (App.UI && App.UI.toast) App.UI.toast('Só pode consultar esta pessoa: pertence a outra área ou tem um perfil de gestão.', 'warning');
      return;
    }
    var isNew = !existing;
    var m = existing || {
      title: '',
      name: '',
      email: '',
      sector: defaultWardForNew(),
      category: 'Interno Formação Específica',
      specialty: App.CONFIG.DEFAULT_SPECIALTY,
      mecanografico: '',
      omNumber: '',
      role: 'membro',
      vacationQuota: 22,
      stayStartDate: '',
      stayEndDate: '',
      internStartDate: '',
      tutorId: '',
      originService: '',
      trainingNotes: '',
      active: true
    };

    var currentTitle = m.title != null ? m.title : '';
    var titleOpts = App.CONFIG.TITLES.map(function (t) {
      var lbl = t === '' ? '(Sem título)' : t;
      return '<option value="' + App.escapeHtml(t) + '"' + (currentTitle === t ? ' selected' : '') + '>' + App.escapeHtml(lbl) + '</option>';
    }).join('');
    var sectorOpts = buildSectorOptionsByArea(sectorsForPerson(m), m.sector);
    var catOpts = App.CONFIG.INTERN_CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c) + '"' + (m.category === c ? ' selected' : '') + '>' + App.escapeHtml(c) + '</option>';
    }).join('');
    var specialists = App.Store.getActiveMembers().filter(function (sp) {
      return sp.category === 'Especialista';
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });
    var tutorOpts = '<option value="">(Sem orientador atribuído)</option>' + specialists.map(function (sp) {
      return '<option value="' + App.escapeHtml(sp.id) + '"' + ((m.tutorId || '') === sp.id ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(sp)) + ' (' + App.escapeHtml(sp.sector) + ')</option>';
    }).join('');

    var currentSpec = m.specialty || App.CONFIG.DEFAULT_SPECIALTY;
    var specList = App.CONFIG.MEDICAL_SPECIALTIES.slice();
    if (specList.indexOf(currentSpec) < 0) specList.unshift(currentSpec);
    var specOpts = specList.map(function (sp) {
      return '<option value="' + App.escapeHtml(sp) + '"' + (currentSpec === sp ? ' selected' : '') + '>' + App.escapeHtml(sp) + '</option>';
    }).join('');

    var roleOpts = ['membro', 'membro_plus', 'consulta'].map(function (k) {
      var r = App.CONFIG.ROLES[k];
      return '<option value="' + k + '"' + ((m.role || 'membro') === k ? ' selected' : '') + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');

    var bodyHtml = (
      '<form class="form-grid">' +
      '  <div class="form-field"><label for="int-title">Título</label><select id="int-title" class="input-select">' + titleOpts + '</select></div>' +
      '  <div class="form-field"><label for="int-name">Nome</label><input type="text" id="int-name" class="input" value="' + App.escapeHtml(m.name) + '" placeholder="Ex.: João Silva"></div>' +
      '  <div class="form-field full"><label for="int-email">Email (para login na Cloud)</label><input type="email" id="int-email" class="input" value="' + App.escapeHtml(m.email || '') + '" placeholder="joao.silva@equipa.pt"></div>' +
      '  <div class="form-field"><label for="int-category">Tipologia</label><select id="int-category" class="input-select">' + catOpts + '</select></div>' +
      '  <div class="form-field"><label for="int-start-date">Data de Início do Internato</label><input type="date" id="int-start-date" class="input" value="' + App.escapeHtml(m.internStartDate || '') + '"></div>' +
      '  <div class="form-field"><label for="int-sector">Sector</label><select id="int-sector" class="input-select">' + sectorOpts + '</select></div>' +
      renderSectorChangeBox('int', existing) +
      '  <div class="form-field"><label for="int-tutor">Orientador de Formação</label><select id="int-tutor" class="input-select">' + tutorOpts + '</select></div>' +
      '  <div class="form-field"><label for="int-mecanografico">Nº Mecanográfico</label><input type="text" id="int-mecanografico" class="input" value="' + App.escapeHtml(m.mecanografico || '') + '" placeholder="Ex.: 12345"></div>' +
      '  <div class="form-field"><label for="int-om-number">Nº OM</label><input type="text" id="int-om-number" class="input" value="' + App.escapeHtml(m.omNumber || '') + '" placeholder="Ex.: 54321"></div>' +
      '  <div class="form-field full"><label for="int-specialty">Especialidade</label><select id="int-specialty" class="input-select">' + specOpts + '</select></div>' +
      '  <div class="form-field full"><label for="int-origin">Serviço / Hospital de Origem (se externo)</label><input type="text" id="int-origin" class="input" value="' + App.escapeHtml(m.originService || '') + '" placeholder="Ex.: ULS Santa Maria — Cardiologia"></div>' +
      '  <div class="form-field"><label for="int-stay-start">Permanência — Data Início</label><input type="date" id="int-stay-start" class="input" value="' + App.escapeHtml(m.stayStartDate || '') + '"></div>' +
      '  <div class="form-field"><label for="int-stay-end">Permanência — Data Fim</label><input type="date" id="int-stay-end" class="input" value="' + App.escapeHtml(m.stayEndDate || '') + '"></div>' +
      '  <div class="form-field"><label for="int-role">Perfil de Acesso</label><select id="int-role" class="input-select">' + roleOpts + '</select></div>' +
      '  <div class="form-field"><label for="int-quota">Plafond Férias (dias)</label><input type="number" id="int-quota" class="input" min="0" max="60" value="' + Number(m.vacationQuota != null ? m.vacationQuota : 22) + '"></div>' +
      '  <div class="form-field full"><label for="int-notes">Notas de Formação</label><textarea id="int-notes" class="textarea" placeholder="Objetivos formativos, observações...">' + App.escapeHtml(m.trainingNotes || '') + '</textarea></div>' +
      '  <div class="form-field full"><label class="checkbox-label"><input type="checkbox" id="int-active"' + (m.active !== false ? ' checked' : '') + '> Interno ativo</label></div>' +
      '</form>'
    );

    var canDel = !isNew && App.Store.Permissions.canManageInterns() && App.Store.Permissions.canManageMember(existing) && existing.id !== App.Store.getCurrentUser().id;
    var leftFooter = canDel ? '<button type="button" class="btn btn-danger btn-sm" id="int-delete">Remover Interno</button>' : '';
    var footerHtml = '<div>' + leftFooter + '</div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="int-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="int-save">Guardar Interno</button></div>';

    openModalHtml(isNew ? 'Adicionar Interno' : 'Editar Interno', bodyHtml, footerHtml);

    var root = getRoot();
    if (existing) bindSectorChangeBox(root, 'int', existing);
    root.querySelector('#int-cancel').addEventListener('click', closeModal);
    var delBtn = root.querySelector('#int-delete');
    if (delBtn) {
      delBtn.addEventListener('click', async function () { if (await removeMember(existing)) closeModal(); });
    }

    onSave(root.querySelector('#int-save'), async function () {
      try {
        await App.Store.saveMember({
          sectorChange: readSectorChange(root, 'int', existing, root.querySelector('#int-sector').value),
          id: existing ? existing.id : null,
          revision: existing ? existing.revision : 0,
          userId: existing ? existing.userId : null,
          title: root.querySelector('#int-title').value,
          name: root.querySelector('#int-name').value,
          email: root.querySelector('#int-email').value,
          sector: root.querySelector('#int-sector').value,
          category: root.querySelector('#int-category').value,
          specialty: root.querySelector('#int-specialty').value,
          mecanografico: root.querySelector('#int-mecanografico').value,
          omNumber: root.querySelector('#int-om-number').value,
          role: root.querySelector('#int-role').value,
          vacationQuota: Number(root.querySelector('#int-quota').value),
          stayStartDate: root.querySelector('#int-stay-start').value || null,
          stayEndDate: root.querySelector('#int-stay-end').value || null,
          internStartDate: root.querySelector('#int-start-date').value || null,
          tutorId: root.querySelector('#int-tutor').value || null,
          originService: root.querySelector('#int-origin').value,
          trainingNotes: root.querySelector('#int-notes').value,
          active: root.querySelector('#int-active').checked
        });
        closeModal();
        App.UI.toast(isNew ? 'Interno adicionado (sincronizado com a Equipa).' : 'Dados do interno atualizados.', 'success');
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });
  }

  function openRotationModal(opts) {
    opts = opts || {};
    var state = App.Store.getState();
    var existing = opts.rotationId ? state.internRotations.find(function (r) { return r.id === opts.rotationId; }) : null;
    if (existing && !App.Store.Permissions.canManageRotation(existing.memberId)) {
      App.UI.toast((existing.title || 'Estágio') + ': ' + D.formatDatePT(existing.startDate) + ' a ' + D.formatDatePT(existing.endDate) + ' (só consulta: interno de outra área ou enfermaria).', 'info');
      return;
    }
    var isNew = !existing;
    var interns = App.Store.getInterns().filter(function (m) {
      return App.Store.Permissions.canManageRotation(m.id);
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });

    if (isNew && interns.length === 0) {
      App.UI.toast('Não existem internos no seu âmbito para registar estágios.', 'warning');
      return;
    }

    var defaultMemberId = existing ? existing.memberId : (opts.memberId || (interns[0] && interns[0].id) || '');
    var memberOpts = interns.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + (m.id === defaultMemberId ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(m.sector) + ' · ' + App.escapeHtml(App.getCategoryMeta(m.category).short) + ')</option>';
    }).join('');

    var rotType = existing ? existing.rotationType : 'externo';
    var typeOpts = Object.keys(App.CONFIG.ROTATION_TYPES).map(function (k) {
      var rt = App.CONFIG.ROTATION_TYPES[k];
      return '<option value="' + k + '"' + (k === rotType ? ' selected' : '') + '>' + App.escapeHtml(rt.label) + '</option>';
    }).join('');

    var startVal = existing ? existing.startDate : D.todayISO();
    var endVal = existing ? existing.endDate : startVal;

    var bodyHtml = (
      '<form class="form-grid">' +
      '  <div class="form-field full"><label for="rot-member">Interno</label><select id="rot-member" class="input-select"' + (!isNew ? ' disabled' : '') + '>' + memberOpts + '</select></div>' +
      '  <div class="form-field full"><label for="rot-title">Nome / Área do Estágio</label><input type="text" id="rot-title" class="input" value="' + App.escapeHtml(existing ? existing.title : '') + '" placeholder="Ex.: Estágio de Cardiologia / Urgência"></div>' +
      '  <div class="form-field full"><label for="rot-location">Local / Serviço</label><input type="text" id="rot-location" class="input" value="' + App.escapeHtml(existing ? (existing.location || '') : '') + '" placeholder="Ex.: Serviço de Cardiologia — Piso 4"></div>' +
      '  <div class="form-field full"><label for="rot-type">Tipo de Estágio</label><select id="rot-type" class="input-select">' + typeOpts + '</select></div>' +
      '  <div class="form-field"><label for="rot-start">Data Início</label><input type="date" id="rot-start" class="input" value="' + App.escapeHtml(startVal) + '"></div>' +
      '  <div class="form-field"><label for="rot-end">Data Fim</label><input type="date" id="rot-end" class="input" value="' + App.escapeHtml(endVal) + '"></div>' +
      '  <div class="form-field full"><label for="rot-notes">Observações</label><textarea id="rot-notes" class="textarea" placeholder="Notas opcionais...">' + App.escapeHtml(existing ? (existing.notes || '') : '') + '</textarea></div>' +
      '</form>' +
      '<div id="rot-preview-box" class="stack-md"></div>'
    );

    var leftBtn = !isNew ? '<button type="button" class="btn btn-danger btn-sm" id="rot-delete">Eliminar Estágio</button>' : '';
    var footerHtml = '<div>' + leftBtn + '</div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="rot-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="rot-save">Guardar Estágio</button></div>';

    openModalHtml(isNew ? 'Novo Estágio / Rotação' : 'Editar Estágio / Rotação', bodyHtml, footerHtml);

    var root = getRoot();
    function updatePreview() {
      var mId = root.querySelector('#rot-member').value;
      var sDate = root.querySelector('#rot-start').value;
      var eDate = root.querySelector('#rot-end').value;
      var tp = root.querySelector('#rot-type').value;
      var box = root.querySelector('#rot-preview-box');
      if (!sDate || !eDate || eDate < sDate) {
        box.innerHTML = '<div class="banner banner-danger"><div>A data de fim deve ser igual ou posterior à data de início.</div></div>';
        return;
      }
      var customHolidays = App.Store.getState().settings.customHolidays || [];
      var calc = D.calculateAbsenceDays({ startDate: sDate, endDate: eDate, period: 'full' }, customHolidays);
      var syncText = tp === 'externo'
        ? 'Será criada/atualizada automaticamente uma ausência aprovada com razão <strong>Estágio</strong> nos Calendários.'
        : 'Estágio interno no sector: não cria ausência nos Calendários.';
      var alertsHtml = '';
      if (tp === 'externo') {
        var simAlerts = App.Store.simulateAbsenceAlerts({
          id: existing && existing.absenceId ? existing.absenceId : 'tmp-rot',
          memberId: mId,
          startDate: sDate,
          endDate: eDate,
          period: 'full',
          reason: 'Estágio',
          status: 'aprovada'
        });
        if (simAlerts.length > 0) {
          alertsHtml = '<div class="banner banner-warning"><div><strong>⚠ Impacto na cobertura mínima (' + simAlerts.length + ' alerta(s))</strong></div></div>';
        }
      }
      box.innerHTML = '<div class="banner banner-info"><div><strong>Duração:</strong> ' + D.formatNumberPT(calc.workingDays) + ' dia(s) útil(eis). ' + syncText + '</div></div>' + alertsHtml;
    }

    ['#rot-member', '#rot-start', '#rot-end', '#rot-type'].forEach(function (sel) {
      var el = root.querySelector(sel);
      if (el) el.addEventListener('change', updatePreview);
    });
    updatePreview();

    root.querySelector('#rot-cancel').addEventListener('click', closeModal);
    var delBtn = root.querySelector('#rot-delete');
    if (delBtn) {
      delBtn.addEventListener('click', async function () {
        var confirmed = await openConfirmModal({
          title: 'Eliminar estágio',
          message: 'Eliminar este estágio?',
          confirmLabel: 'Eliminar',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteInternRotation(existing.id);
          closeModal();
          App.UI.toast('Estágio eliminado.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }

    onSave(root.querySelector('#rot-save'), async function () {
      try {
        await App.Store.saveInternRotation({
          id: existing ? existing.id : null,
          revision: existing ? existing.revision : 0,
          memberId: root.querySelector('#rot-member').value,
          title: root.querySelector('#rot-title').value,
          location: root.querySelector('#rot-location').value,
          rotationType: root.querySelector('#rot-type').value,
          startDate: root.querySelector('#rot-start').value,
          endDate: root.querySelector('#rot-end').value,
          notes: root.querySelector('#rot-notes').value
        });
        closeModal();
        App.UI.toast(isNew ? 'Estágio registado com sucesso.' : 'Estágio atualizado.', 'success');
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });
  }

  function openEvaluationModal(opts) {
    opts = opts || {};
    var state = App.Store.getState();
    var existing = opts.evaluationId ? state.internEvaluations.find(function (e) { return e.id === opts.evaluationId; }) : null;
    if (existing && !App.Store.Permissions.canManageEvaluation(existing.memberId)) {
      App.UI.toast('Só pode consultar esta avaliação: interno de outra área ou enfermaria.', 'info');
      return;
    }
    var isNew = !existing;
    var interns = App.Store.getInterns().filter(function (m) {
      return App.Store.Permissions.canManageEvaluation(m.id);
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });

    if (isNew && interns.length === 0) {
      App.UI.toast('Não existem internos no seu âmbito para registar avaliações.', 'warning');
      return;
    }

    var defaultMemberId = existing ? existing.memberId : (opts.memberId || (interns[0] && interns[0].id) || '');
    var memberOpts = interns.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + (m.id === defaultMemberId ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(App.getCategoryMeta(m.category).short) + ' · ' + App.escapeHtml(m.specialty || App.CONFIG.DEFAULT_SPECIALTY) + ')</option>';
    }).join('');

    var specialists = App.Store.getActiveMembers().filter(function (sp) {
      return sp.category === 'Especialista';
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });
    var juryDatalist = '<datalist id="ev-jury-list">' + specialists.map(function (sp) {
      return '<option value="' + App.escapeHtml(App.formatMemberName(sp)) + '">';
    }).join('') + '</datalist>';

    var yearOpts = App.CONFIG.EVALUATION_YEARS.map(function (y) {
      return '<option value="' + App.escapeHtml(y) + '"' + ((existing && existing.residencyYear === y) ? ' selected' : '') + '>' + App.escapeHtml(y) + '</option>';
    }).join('');

    var scoreVal = (existing && existing.score !== null && existing.score !== undefined) ? String(existing.score) : '';
    var bodyHtml = (
      '<form class="form-grid">' +
      '  <div class="form-field full"><label for="ev-member">Interno</label><select id="ev-member" class="input-select"' + (!isNew ? ' disabled' : '') + '>' + memberOpts + '</select></div>' +
      '  <div class="form-field"><label for="ev-type">Tipo de Avaliação</label><select id="ev-type" class="input-select"></select></div>' +
      '  <div class="form-field" id="ev-year-wrap"><label for="ev-year">Ano do Internato Avaliado *</label><select id="ev-year" class="input-select">' + yearOpts + '</select></div>' +
      '  <div class="form-field full" id="ev-rotation-wrap"><label for="ev-rotation">Estágio Associado (opcional)</label><select id="ev-rotation" class="input-select"></select></div>' +
      '  <div class="form-field full"><label for="ev-subject">Designação / Estágio Avaliado (opcional)</label><input type="text" id="ev-subject" class="input" value="' + App.escapeHtml(existing ? (existing.subject || '') : '') + '" placeholder="Ex.: Avaliação Anual 2.º Ano ou Estágio de Cardiologia"></div>' +
      '  <div class="form-field"><label for="ev-date">Data da Avaliação *</label><input type="date" id="ev-date" class="input" value="' + App.escapeHtml(existing ? existing.evaluationDate : D.todayISO()) + '"></div>' +
      '  <div class="form-field"><label for="ev-score">Classificação (1,0 – 20,0 · opcional)</label><input type="number" id="ev-score" class="input" min="1" max="20" step="0.1" value="' + App.escapeHtml(scoreVal) + '" placeholder="Deixar vazio se agendada"></div>' +
      '  <div class="form-field full"><label for="ev-jury-1">Membro do Júri 1 (opcional)</label><input type="text" id="ev-jury-1" class="input" list="ev-jury-list" value="' + App.escapeHtml(existing ? (existing.juryMember1 || '') : '') + '" placeholder="Nome do elemento do júri..."></div>' +
      '  <div class="form-field"><label for="ev-jury-2">Membro do Júri 2 (opcional)</label><input type="text" id="ev-jury-2" class="input" list="ev-jury-list" value="' + App.escapeHtml(existing ? (existing.juryMember2 || '') : '') + '" placeholder="Opcional"></div>' +
      '  <div class="form-field"><label for="ev-jury-3">Membro do Júri 3 (opcional)</label><input type="text" id="ev-jury-3" class="input" list="ev-jury-list" value="' + App.escapeHtml(existing ? (existing.juryMember3 || '') : '') + '" placeholder="Opcional"></div>' +
      '  <div class="form-field full"><label for="ev-notes">Observações (opcional)</label><textarea id="ev-notes" class="textarea" placeholder="Notas da avaliação...">' + App.escapeHtml(existing ? (existing.notes || '') : '') + '</textarea></div>' +
      '</form>' +
      '<div id="ev-conflict-box" class="stack-md"></div>' +
      juryDatalist
    );

    var leftBtn = !isNew ? '<button type="button" class="btn btn-danger btn-sm" id="ev-delete">Eliminar Avaliação</button>' : '';
    var footerHtml = '<div>' + leftBtn + '</div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="ev-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="ev-save">Guardar Avaliação</button></div>';

    openModalHtml(isNew ? 'Nova Avaliação de Interno' : 'Editar Avaliação de Interno', bodyHtml, footerHtml);

    var root = getRoot();
    var memberSel = root.querySelector('#ev-member');
    var typeSel = root.querySelector('#ev-type');
    var yearWrap = root.querySelector('#ev-year-wrap');
    var rotSel = root.querySelector('#ev-rotation');
    var conflictBox = root.querySelector('#ev-conflict-box');
    var dateInput = root.querySelector('#ev-date');
    var jury1Input = root.querySelector('#ev-jury-1');
    var jury2Input = root.querySelector('#ev-jury-2');
    var jury3Input = root.querySelector('#ev-jury-3');

    function updateConflictPreview() {
      var candidate = {
        id: existing ? existing.id : null,
        evaluationDate: dateInput ? dateInput.value : '',
        juryMember1: jury1Input ? jury1Input.value : '',
        juryMember2: jury2Input ? jury2Input.value : '',
        juryMember3: jury3Input ? jury3Input.value : ''
      };
      var alertInfo = App.Store.formatEvaluationConflictAlert(App.Store.getEvaluationConflicts(candidate));
      if (!alertInfo) {
        conflictBox.innerHTML = '';
        return;
      }
      var cls = alertInfo.level === 'danger' ? 'banner-danger' : 'banner-warning';
      conflictBox.innerHTML =
        '<div class="banner ' + cls + '" style="margin-top:12px;">' +
        '  <div><strong>' + App.escapeHtml(alertInfo.title) + '</strong><div style="margin-top:2px;">' + App.escapeHtml(alertInfo.message) + '</div></div>' +
        '</div>';
    }

    function syncMemberFields() {
      var mem = App.Store.getMemberById(memberSel.value);
      var isMI = App.isInternalMedicineIFE(mem);
      var allowedTypes = isMI ? ['anual', 'estagio_externo'] : ['estagio'];
      var currentType = typeSel.value || (existing ? existing.evaluationType : allowedTypes[0]);
      if (allowedTypes.indexOf(currentType) < 0) currentType = allowedTypes[0];

      typeSel.innerHTML = allowedTypes.map(function (k) {
        var meta = App.CONFIG.EVALUATION_TYPES[k];
        return '<option value="' + k + '"' + (k === currentType ? ' selected' : '') + '>' + App.escapeHtml(meta.label) + '</option>';
      }).join('');
      yearWrap.classList.toggle('hidden', !isMI);

      var myRots = state.internRotations.filter(function (r) { return r.memberId === memberSel.value; })
        .sort(function (a, b) { return b.startDate.localeCompare(a.startDate); });
      var prevRot = existing ? (existing.rotationId || '') : (rotSel.value || '');
      rotSel.innerHTML = '<option value="">(Nenhum / Avaliação Geral)</option>' + myRots.map(function (r) {
        return '<option value="' + App.escapeHtml(r.id) + '"' + (r.id === prevRot ? ' selected' : '') + '>' + App.escapeHtml(r.title) + ' (' + D.formatDatePT(r.startDate) + ' a ' + D.formatDatePT(r.endDate) + ')</option>';
      }).join('');
    }

    memberSel.addEventListener('change', syncMemberFields);
    rotSel.addEventListener('change', function () {
      var subj = root.querySelector('#ev-subject');
      if (rotSel.value && subj && !subj.value.trim()) {
        var foundRot = state.internRotations.find(function (r) { return r.id === rotSel.value; });
        if (foundRot) subj.value = foundRot.title;
      }
    });
    if (dateInput) {
      dateInput.addEventListener('change', updateConflictPreview);
      dateInput.addEventListener('input', updateConflictPreview);
    }
    [jury1Input, jury2Input, jury3Input].forEach(function (inp) {
      if (inp) {
        inp.addEventListener('input', updateConflictPreview);
        inp.addEventListener('change', updateConflictPreview);
      }
    });
    syncMemberFields();
    updateConflictPreview();

    root.querySelector('#ev-cancel').addEventListener('click', closeModal);
    var delBtn = root.querySelector('#ev-delete');
    if (delBtn) {
      delBtn.addEventListener('click', async function () {
        var confirmed = await openConfirmModal({
          title: 'Eliminar avaliação',
          message: 'Tem a certeza que pretende eliminar esta avaliação?',
          confirmLabel: 'Eliminar',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteInternEvaluation(existing.id);
          if (App.Views && App.Views.Interns && App.Views.Interns.setEvalAlert) {
            App.Views.Interns.setEvalAlert(null);
          }
          closeModal();
          App.UI.toast('Avaliação eliminada.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }

    onSave(root.querySelector('#ev-save'), async function () {
      try {
        var mem = App.Store.getMemberById(memberSel.value);
        var isMI = App.isInternalMedicineIFE(mem);
        var saved = await App.Store.saveInternEvaluation({
          id: existing ? existing.id : null,
          revision: existing ? existing.revision : 0,
          memberId: memberSel.value,
          evaluationType: typeSel.value,
          residencyYear: isMI ? root.querySelector('#ev-year').value : '',
          rotationId: rotSel.value || null,
          subject: root.querySelector('#ev-subject').value,
          evaluationDate: root.querySelector('#ev-date').value,
          score: root.querySelector('#ev-score').value,
          juryMember1: root.querySelector('#ev-jury-1').value,
          juryMember2: root.querySelector('#ev-jury-2').value,
          juryMember3: root.querySelector('#ev-jury-3').value,
          notes: root.querySelector('#ev-notes').value
        });
        var alertInfo = App.Store.formatEvaluationConflictAlert(App.Store.getEvaluationConflicts(saved));
        closeModal();
        if (alertInfo) {
          if (App.Views && App.Views.Interns && App.Views.Interns.setEvalAlert) {
            App.Views.Interns.setEvalAlert(alertInfo);
          }
          App.UI.toast(isNew ? 'Avaliação agendada/registada.' : 'Avaliação atualizada.', 'success');
          App.UI.toast(alertInfo.title + ': ' + alertInfo.message, alertInfo.level === 'danger' ? 'error' : 'warning', 9000);
        } else {
          if (App.Views && App.Views.Interns && App.Views.Interns.setEvalAlert) {
            App.Views.Interns.setEvalAlert(null);
          }
          App.UI.toast(isNew ? 'Avaliação registada com sucesso.' : 'Avaliação atualizada.', 'success');
        }
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });
  }

  function openStudentModal(memberId) {
    var existing = memberId ? App.Store.getMemberById(memberId) : null;
    if (existing && !App.Store.Permissions.canManageMember(existing)) {
      if (App.UI && App.UI.toast) App.UI.toast('Só pode consultar esta pessoa: pertence a outra área ou tem um perfil de gestão.', 'warning');
      return;
    }
    var isNew = !existing;
    var m = existing || {
      title: '',
      name: '',
      email: '',
      sector: defaultWardForNew(),
      category: 'Aluno',
      specialty: 'Não aplicável / Outra',
      medicalSchool: App.CONFIG.DEFAULT_MEDICAL_SCHOOL,
      studentNumber: '',
      curricularYear: App.CONFIG.DEFAULT_STUDENT_YEAR,
      role: 'sem_acesso',
      vacationQuota: 0,
      stayStartDate: '',
      stayEndDate: '',
      tutorId: '',
      trainingNotes: '',
      active: true
    };

    var currentTitle = m.title != null ? m.title : '';
    var titleOpts = App.CONFIG.TITLES.map(function (t) {
      var lbl = t === '' ? '(Sem título)' : t;
      return '<option value="' + App.escapeHtml(t) + '"' + (currentTitle === t ? ' selected' : '') + '>' + App.escapeHtml(lbl) + '</option>';
    }).join('');
    var sectorOpts = buildSectorOptionsByArea(sectorsForPerson(m), m.sector);
    var tutors = App.Store.getActiveMembers().filter(function (sp) {
      return App.isStudentTutorEligible(sp);
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });
    var tutorOpts = '<option value="">(Sem tutor atribuído)</option>' + tutors.map(function (sp) {
      return '<option value="' + App.escapeHtml(sp.id) + '"' + ((m.tutorId || '') === sp.id ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(sp)) + ' (' + App.escapeHtml(App.getCategoryMeta(sp.category).short) + ' · ' + App.escapeHtml(sp.sector) + ')</option>';
    }).join('');
    var roleOpts = Object.keys(App.CONFIG.ROLES).map(function (k) {
      var r = App.CONFIG.ROLES[k];
      return '<option value="' + k + '"' + ((m.role || 'sem_acesso') === k ? ' selected' : '') + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');
    var schoolDatalist = '<datalist id="stu-school-list">' + (App.CONFIG.MEDICAL_SCHOOLS || []).map(function (sc) {
      return '<option value="' + App.escapeHtml(sc) + '">';
    }).join('') + '</datalist>';
    var stuYearDatalist = '<datalist id="stu-year-list">' + (App.CONFIG.STUDENT_CURRICULAR_YEARS || []).map(function (yr) {
      return '<option value="' + App.escapeHtml(yr) + '">';
    }).join('') + '</datalist>';

    var currentSchool = (m.medicalSchool && String(m.medicalSchool).trim()) ? m.medicalSchool : App.CONFIG.DEFAULT_MEDICAL_SCHOOL;
    var currentYear = (m.curricularYear && String(m.curricularYear).trim()) ? m.curricularYear : App.CONFIG.DEFAULT_STUDENT_YEAR;

    var bodyHtml = (
      '<form class="form-grid">' +
      '  <div class="form-field"><label for="stu-title">Título</label><select id="stu-title" class="input-select">' + titleOpts + '</select></div>' +
      '  <div class="form-field"><label for="stu-name">Nome *</label><input type="text" id="stu-name" class="input" value="' + App.escapeHtml(m.name) + '" placeholder="Ex.: Beatriz Almeida"></div>' +
      '  <div class="form-field full"><label for="stu-email">Email (opcional)</label><input type="email" id="stu-email" class="input" value="' + App.escapeHtml(m.email || '') + '" placeholder="beatriz@edu.pt"></div>' +
      '  <div class="form-field"><label for="stu-sector">Sector</label><select id="stu-sector" class="input-select">' + sectorOpts + '</select></div>' +
      renderSectorChangeBox('stu', existing) +
      '  <div class="form-field"><label for="stu-tutor">Tutor / Orientador Clínico</label><select id="stu-tutor" class="input-select">' + tutorOpts + '</select></div>' +
      '  <div class="form-field"><label for="stu-school">Faculdade de Origem</label><input type="text" id="stu-school" class="input" list="stu-school-list" value="' + App.escapeHtml(currentSchool) + '" placeholder="Ex.: FMUL"></div>' +
      '  <div class="form-field"><label for="stu-number">Nº de Aluno</label><input type="text" id="stu-number" class="input" value="' + App.escapeHtml(m.studentNumber || '') + '" placeholder="Ex.: 20261234"></div>' +
      '  <div class="form-field full"><label for="stu-year">Ano Curricular / UC</label><input type="text" id="stu-year" class="input" list="stu-year-list" value="' + App.escapeHtml(currentYear) + '" placeholder="Ex.: 6.º Ano"></div>' +
      '  <div class="form-field"><label for="stu-stay-start">Permanência — Data Início</label><input type="date" id="stu-stay-start" class="input" value="' + App.escapeHtml(m.stayStartDate || '') + '"></div>' +
      '  <div class="form-field"><label for="stu-stay-end">Permanência — Data Fim</label><input type="date" id="stu-stay-end" class="input" value="' + App.escapeHtml(m.stayEndDate || '') + '"></div>' +
      '  <div class="form-field"><label for="stu-role">Perfil de Acesso</label><select id="stu-role" class="input-select">' + roleOpts + '</select></div>' +
      '  <div class="form-field"><label for="stu-quota">Plafond Férias (dias)</label><input type="number" id="stu-quota" class="input" min="0" max="60" value="' + Number(m.vacationQuota != null ? m.vacationQuota : 0) + '"></div>' +
      '  <div class="form-field full"><label for="stu-notes">Observações / Objetivos</label><textarea id="stu-notes" class="textarea" placeholder="Unidade curricular, objetivos do estágio clínico...">' + App.escapeHtml(m.trainingNotes || '') + '</textarea></div>' +
      '  <div class="form-field full"><label class="checkbox-label"><input type="checkbox" id="stu-active"' + (m.active !== false ? ' checked' : '') + '> Aluno ativo</label></div>' +
      '</form>' +
      schoolDatalist + stuYearDatalist
    );

    var canDel = !isNew && App.Store.Permissions.canManageStudents() && App.Store.Permissions.canManageMember(existing) && existing.id !== App.Store.getCurrentUser().id;
    var leftFooter = canDel ? '<button type="button" class="btn btn-danger btn-sm" id="stu-delete">Remover Aluno</button>' : '';
    var footerHtml = '<div>' + leftFooter + '</div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="stu-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="stu-save">Guardar Aluno</button></div>';

    openModalHtml(isNew ? 'Adicionar Aluno' : 'Editar Aluno', bodyHtml, footerHtml);

    var root = getRoot();
    if (existing) bindSectorChangeBox(root, 'stu', existing);
    root.querySelector('#stu-cancel').addEventListener('click', closeModal);
    var delBtn = root.querySelector('#stu-delete');
    if (delBtn) {
      delBtn.addEventListener('click', async function () { if (await removeMember(existing)) closeModal(); });
    }

    onSave(root.querySelector('#stu-save'), async function () {
      try {
        await App.Store.saveMember({
          sectorChange: readSectorChange(root, 'stu', existing, root.querySelector('#stu-sector').value),
          id: existing ? existing.id : null,
          revision: existing ? existing.revision : 0,
          userId: existing ? existing.userId : null,
          title: root.querySelector('#stu-title').value,
          name: root.querySelector('#stu-name').value,
          email: root.querySelector('#stu-email').value,
          sector: root.querySelector('#stu-sector').value,
          category: 'Aluno',
          specialty: existing ? (existing.specialty || 'Não aplicável / Outra') : 'Não aplicável / Outra',
          medicalSchool: root.querySelector('#stu-school').value.trim() || App.CONFIG.DEFAULT_MEDICAL_SCHOOL,
          studentNumber: root.querySelector('#stu-number').value,
          curricularYear: root.querySelector('#stu-year').value.trim() || App.CONFIG.DEFAULT_STUDENT_YEAR,
          role: root.querySelector('#stu-role').value,
          vacationQuota: Number(root.querySelector('#stu-quota').value),
          stayStartDate: root.querySelector('#stu-stay-start').value || null,
          stayEndDate: root.querySelector('#stu-stay-end').value || null,
          tutorId: root.querySelector('#stu-tutor').value || null,
          trainingNotes: root.querySelector('#stu-notes').value,
          active: root.querySelector('#stu-active').checked
        });
        closeModal();
        App.UI.toast(isNew ? 'Aluno adicionado (sincronizado com a Equipa).' : 'Dados do aluno atualizados.', 'success');
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });
  }

  function openStudentEvaluationModal(opts) {
    opts = opts || {};
    var state = App.Store.getState();
    var existing = opts.evaluationId ? (state.studentEvaluations || []).find(function (e) { return e.id === opts.evaluationId; }) : null;
    if (existing && !App.Store.Permissions.canManageStudentEvaluation(existing.memberId)) {
      App.UI.toast('Só pode consultar esta avaliação: aluno de outra área ou enfermaria.', 'info');
      return;
    }
    var isNew = !existing;
    var students = App.Store.getStudents().filter(function (m) {
      return App.Store.Permissions.canManageStudentEvaluation(m.id);
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });

    if (isNew && students.length === 0) {
      App.UI.toast('Não existem alunos no seu âmbito para registar avaliações.', 'warning');
      return;
    }

    var defaultMemberId = existing ? existing.memberId : (opts.memberId || (students[0] && students[0].id) || '');
    var memberOpts = students.map(function (m) {
      return '<option value="' + App.escapeHtml(m.id) + '"' + (m.id === defaultMemberId ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(m)) + ' (' + App.escapeHtml(m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) + ' · ' + App.escapeHtml(m.sector) + ')</option>';
    }).join('');

    var juryCandidates = App.Store.getActiveMembers().filter(function (sp) {
      return App.isStudentTutorEligible(sp);
    }).sort(function (a, b) {
      return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt');
    });
    var juryDatalist = '<datalist id="sev-jury-list">' + juryCandidates.map(function (sp) {
      return '<option value="' + App.escapeHtml(App.formatMemberName(sp)) + '">';
    }).join('') + '</datalist>';

    var scoreVal = (existing && existing.score !== null && existing.score !== undefined) ? String(existing.score) : '';
    var bodyHtml = (
      '<form class="form-grid">' +
      '  <div class="form-field full"><label for="sev-member">Aluno</label><select id="sev-member" class="input-select"' + (!isNew ? ' disabled' : '') + '>' + memberOpts + '</select></div>' +
      '  <div class="form-field"><label for="sev-date">Data da Avaliação *</label><input type="date" id="sev-date" class="input" value="' + App.escapeHtml(existing ? existing.evaluationDate : D.todayISO()) + '"></div>' +
      '  <div class="form-field"><label for="sev-score">Classificação (0,0 – 20,0 · opcional)</label><input type="number" id="sev-score" class="input" min="0" max="20" step="0.1" value="' + App.escapeHtml(scoreVal) + '" placeholder="Deixar vazio se agendada"></div>' +
      '  <div class="form-field full"><label for="sev-subject">Designação / Prova (opcional)</label><input type="text" id="sev-subject" class="input" value="' + App.escapeHtml(existing ? (existing.subject || '') : '') + '" placeholder="Ex.: Exame Clínico / Discussão de Caso"></div>' +
      '  <div class="form-field full"><label for="sev-jury-1">Membro do Júri 1 (opcional)</label><input type="text" id="sev-jury-1" class="input" list="sev-jury-list" value="' + App.escapeHtml(existing ? (existing.juryMember1 || '') : '') + '" placeholder="Nome do elemento do júri..."></div>' +
      '  <div class="form-field"><label for="sev-jury-2">Membro do Júri 2 (opcional)</label><input type="text" id="sev-jury-2" class="input" list="sev-jury-list" value="' + App.escapeHtml(existing ? (existing.juryMember2 || '') : '') + '" placeholder="Opcional"></div>' +
      '  <div class="form-field"><label for="sev-jury-3">Membro do Júri 3 (opcional)</label><input type="text" id="sev-jury-3" class="input" list="sev-jury-list" value="' + App.escapeHtml(existing ? (existing.juryMember3 || '') : '') + '" placeholder="Opcional"></div>' +
      '  <div class="form-field full"><label for="sev-notes">Observações (opcional)</label><textarea id="sev-notes" class="textarea" placeholder="Notas da avaliação...">' + App.escapeHtml(existing ? (existing.notes || '') : '') + '</textarea></div>' +
      '</form>' +
      '<div id="sev-conflict-box" class="stack-md"></div>' +
      juryDatalist
    );

    var leftBtn = !isNew ? '<button type="button" class="btn btn-danger btn-sm" id="sev-delete">Eliminar Avaliação</button>' : '';
    var footerHtml = '<div>' + leftBtn + '</div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-secondary" id="sev-cancel">Cancelar</button><button type="button" class="btn btn-primary" id="sev-save">Guardar Avaliação</button></div>';

    openModalHtml(isNew ? 'Nova Avaliação de Aluno' : 'Editar Avaliação de Aluno', bodyHtml, footerHtml);

    var root = getRoot();
    var memberSel = root.querySelector('#sev-member');
    var conflictBox = root.querySelector('#sev-conflict-box');
    var dateInput = root.querySelector('#sev-date');
    var jury1Input = root.querySelector('#sev-jury-1');
    var jury2Input = root.querySelector('#sev-jury-2');
    var jury3Input = root.querySelector('#sev-jury-3');

    function updateConflictPreview() {
      var candidate = {
        id: existing ? existing.id : null,
        evaluationDate: dateInput ? dateInput.value : '',
        juryMember1: jury1Input ? jury1Input.value : '',
        juryMember2: jury2Input ? jury2Input.value : '',
        juryMember3: jury3Input ? jury3Input.value : ''
      };
      var alertInfo = App.Store.formatEvaluationConflictAlert(App.Store.getEvaluationConflicts(candidate));
      if (!alertInfo) {
        conflictBox.innerHTML = '';
        return;
      }
      var cls = alertInfo.level === 'danger' ? 'banner-danger' : 'banner-warning';
      conflictBox.innerHTML =
        '<div class="banner ' + cls + '" style="margin-top:12px;">' +
        '  <div><strong>' + App.escapeHtml(alertInfo.title) + '</strong><div style="margin-top:2px;">' + App.escapeHtml(alertInfo.message) + '</div></div>' +
        '</div>';
    }

    if (dateInput) {
      dateInput.addEventListener('change', updateConflictPreview);
      dateInput.addEventListener('input', updateConflictPreview);
    }
    [jury1Input, jury2Input, jury3Input].forEach(function (inp) {
      if (inp) {
        inp.addEventListener('input', updateConflictPreview);
        inp.addEventListener('change', updateConflictPreview);
      }
    });
    updateConflictPreview();

    root.querySelector('#sev-cancel').addEventListener('click', closeModal);
    var delBtn = root.querySelector('#sev-delete');
    if (delBtn) {
      delBtn.addEventListener('click', async function () {
        var confirmed = await openConfirmModal({
          title: 'Eliminar avaliação',
          message: 'Tem a certeza que pretende eliminar esta avaliação de aluno?',
          confirmLabel: 'Eliminar',
          danger: true
        });
        if (!confirmed) return;
        try {
          await App.Store.deleteStudentEvaluation(existing.id);
          if (App.Views && App.Views.Students && App.Views.Students.setEvalAlert) {
            App.Views.Students.setEvalAlert(null);
          }
          closeModal();
          App.UI.toast('Avaliação eliminada.', 'info');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }

    onSave(root.querySelector('#sev-save'), async function () {
      try {
        var saved = await App.Store.saveStudentEvaluation({
          id: existing ? existing.id : null,
          revision: existing ? existing.revision : 0,
          memberId: memberSel.value,
          subject: root.querySelector('#sev-subject').value,
          evaluationDate: root.querySelector('#sev-date').value,
          score: root.querySelector('#sev-score').value,
          juryMember1: root.querySelector('#sev-jury-1').value,
          juryMember2: root.querySelector('#sev-jury-2').value,
          juryMember3: root.querySelector('#sev-jury-3').value,
          notes: root.querySelector('#sev-notes').value
        });
        var alertInfo = App.Store.formatEvaluationConflictAlert(App.Store.getEvaluationConflicts(saved));
        closeModal();
        if (alertInfo) {
          if (App.Views && App.Views.Students && App.Views.Students.setEvalAlert) {
            App.Views.Students.setEvalAlert(alertInfo);
          }
          App.UI.toast(isNew ? 'Avaliação de aluno agendada/registada.' : 'Avaliação atualizada.', 'success');
          App.UI.toast(alertInfo.title + ': ' + alertInfo.message, alertInfo.level === 'danger' ? 'error' : 'warning', 9000);
        } else {
          if (App.Views && App.Views.Students && App.Views.Students.setEvalAlert) {
            App.Views.Students.setEvalAlert(null);
          }
          App.UI.toast(isNew ? 'Avaliação registada com sucesso.' : 'Avaliação atualizada.', 'success');
        }
      } catch (err) {
        App.UI.toast(err.message, 'error');
      }
    });
  }

  // Convite por email às pessoas que ainda não criaram conta. A app não envia emails: prepara a mensagem
  // e abre o programa de email do utilizador (ou copia os endereços), que a envia em seu nome.
  function openInviteModal(members) {
    var canSendInvites = App.Store.Permissions.isAdmin() && App.Store.getState().mode === 'cloud' && typeof App.Store.inviteMember === 'function';
    var appUrl = 'https://lspinhia.github.io/Gestao-Pessoas-MI/';
    var subject = 'Gestão de Pessoas MI: crie a sua conta';
    var body = [
      'Bom dia,',
      '',
      'O Serviço de Medicina Interna passou a usar a aplicação «Gestão de Pessoas MI» para registar férias, ausências e presenças.',
      '',
      'Para criar a sua conta:',
      '1. Abra ' + appUrl,
      '2. Carregue em «Criar conta (primeira vez)».',
      '3. Escreva o seu email profissional (este para o qual recebeu esta mensagem) e escolha uma palavra-passe.',
      '4. Abra o email de confirmação que vai receber (veja também o Spam) e carregue no link.',
      '',
      'Depois disso, entra sempre com «Entrar». A app também pode ser instalada no computador ou no telemóvel.',
      '',
      'Obrigado.'
    ].join('\n');
    var rows = members.map(function (m) {
      return '<label class="invite-row"><input type="checkbox" class="invite-chk" data-id="' + App.escapeHtml(m.id) + '" value="' + App.escapeHtml(m.email) + '" checked> ' +
        '<span>' + App.escapeHtml(App.formatMemberName(m)) + '</span> <small>' + App.escapeHtml(m.email) + ' · ' + App.escapeHtml(App.getSectorMeta(m.sector).label) + '</small></label>';
    }).join('');
    var bodyHtml = members.length
      ? '<p style="margin:0 0 8px;font-size:13px;color:var(--text-muted);">Pessoas ativas com email registado que ainda não têm conta (' + members.length + '). ' +
        (canSendInvites
          ? '«Enviar convites pela app» envia a cada pessoa um e-mail para definir a palavra-passe (recomendado). Em alternativa, «Abrir no email» prepara uma mensagem no seu programa de email, com os destinatários em Bcc.'
          : '«Abrir no email» prepara a mensagem no seu programa de email, com os destinatários em Bcc, para a rever e enviar.') + '</p>' +
        '<div class="invite-list">' + rows + '</div>' +
        '<div class="form-field full" style="margin-top:10px;"><label for="invite-text">Texto da mensagem</label><textarea id="invite-text" class="textarea" rows="10">' + App.escapeHtml(body) + '</textarea></div>'
      : '<p style="margin:0;">Todas as pessoas ativas com email já criaram conta.</p>';
    var footerHtml = '<div></div><div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '<button type="button" class="btn btn-secondary" id="invite-close">Fechar</button>' +
      (members.length ? '<button type="button" class="btn btn-secondary" id="invite-copy">Copiar endereços</button><button type="button" class="btn btn-secondary" id="invite-mail">Abrir no email</button>' : '') +
      (members.length && canSendInvites ? '<button type="button" class="btn btn-primary" id="invite-send" data-tooltip="Cada pessoa recebe um e-mail da app para definir a palavra-passe; a conta fica logo ligada à sua ficha.">Enviar convites pela app</button>' : '') +
      '</div>';
    openModalHtml('Convidar para criar conta', bodyHtml, footerHtml);
    var root = getRoot();
    function selected() {
      return Array.prototype.filter.call(root.querySelectorAll('.invite-chk'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    }
    root.querySelector('#invite-close').addEventListener('click', closeModal);
    var copyBtn = root.querySelector('#invite-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var list = selected().join('; ');
        if (!list) { App.UI.toast('Selecione pelo menos uma pessoa.', 'warning'); return; }
        var done = function () { App.UI.toast('Endereços copiados. Cole-os no campo Bcc da sua mensagem.', 'success'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(list).then(done, function () { App.UI.toast('Não foi possível copiar automaticamente.', 'error'); });
        } else {
          App.UI.toast('Este navegador não permite copiar automaticamente.', 'error');
        }
      });
    }
    var sendBtn = root.querySelector('#invite-send');
    if (sendBtn) {
      sendBtn.addEventListener('click', async function () {
        var ids = Array.prototype.filter.call(root.querySelectorAll('.invite-chk'), function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-id'); });
        if (!ids.length) { App.UI.toast('Selecione pelo menos uma pessoa.', 'warning'); return; }
        sendBtn.disabled = true;
        var ok = 0;
        var failed = [];
        for (var i = 0; i < ids.length; i++) {
          sendBtn.textContent = 'A enviar ' + (i + 1) + ' de ' + ids.length + '…';
          try {
            await App.Store.inviteMember(ids[i]);
            ok += 1;
          } catch (err) {
            var mm = App.Store.getMemberById(ids[i]);
            failed.push((mm ? App.formatMemberName(mm) : ids[i]) + ': ' + err.message);
            if (/limite de envio/i.test(err.message)) break;
          }
        }
        closeModal();
        if (ok) App.UI.toast(ok + (ok === 1 ? ' convite enviado.' : ' convites enviados.'), 'success', 7000);
        if (failed.length) App.UI.toast('Não enviados (' + failed.length + '): ' + failed.join(' · '), 'error', 15000);
      });
    }
    var mailBtn = root.querySelector('#invite-mail');
    if (mailBtn) {
      mailBtn.addEventListener('click', function () {
        var list = selected();
        if (!list.length) { App.UI.toast('Selecione pelo menos uma pessoa.', 'warning'); return; }
        var text = root.querySelector('#invite-text').value;
        var href = 'mailto:?bcc=' + encodeURIComponent(list.join(',')) + '&subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);
        if (href.length > 1900) {
          App.UI.toast('A mensagem é longa para alguns programas de email. Se não abrir com tudo, use «Copiar endereços» e cole o texto.', 'warning', 9000);
        }
        global.location.href = href;
      });
    }
  }

  App.Modals = {
    openInviteModal: openInviteModal,
    closeModal: closeModal,
    requestClose: requestClose,
    removeMember: removeMember,
    fixSickVacation: fixSickVacation,
    offerSickFix: offerSickFix,
    closeDialog: closeDialog,
    isDialogOpen: isDialogOpen,
    openConfirmModal: openConfirmModal,
    openPromptModal: openPromptModal,
    openModalHtml: openModalHtml,
    onSave: onSave,
    openAbsenceModal: openAbsenceModal,
    openMemberModal: openMemberModal,
    openInternModal: openInternModal,
    openStudentModal: openStudentModal,
    openRotationModal: openRotationModal,
    openEvaluationModal: openEvaluationModal,
    openStudentEvaluationModal: openStudentEvaluationModal,
    openAuthModal: openAuthModal,
    openMfaChallengeModal: openMfaChallengeModal,
    openMfaSettingsModal: openMfaSettingsModal,
    openChangePasswordModal: openChangePasswordModal,
    openPasswordRecoveryModal: openPasswordRecoveryModal,
    openTeamExportModal: openTeamExportModal,
    openTeamImportModal: openTeamImportModal
  };
})(window);
