/*
 * Verificação de colocações (v2.17.0) — só para Administradores.
 * Compara o histórico de colocações de cada pessoa com a enfermaria actual e assinala
 * incoerências que alteram as contagens das matrizes (como a mudança gravada por engano
 * quando, antes da v2.15.1, se corrigia a enfermaria na ficha).
 */
(function (global) {
  'use strict';
  var App = global.App = global.App || {};

  var AUTO_MOVE_NOTE = 'Mudança de enfermaria';
  var CONFIRMED_SUFFIX = ' (confirmada)';

  var TYPES = {
    'por-confirmar': { order: 1, label: 'Mudança gravada automaticamente', level: 'warn',
      help: 'Mudança criada pela ficha antes da versão 2.15.1, quando alterar a enfermaria contava sempre como mudança a partir desse dia. Confirme se foi uma mudança real ou uma correção.' },
    'actual-diferente': { order: 2, label: 'Enfermaria actual diferente do histórico', level: 'error',
      help: 'A enfermaria indicada na ficha não coincide com a colocação em vigor hoje.' },
    'sobreposicao': { order: 3, label: 'Colocações sobrepostas', level: 'error',
      help: 'Dois períodos do histórico cobrem os mesmos dias.' },
    'intervalo': { order: 4, label: 'Intervalo sem colocação', level: 'warn',
      help: 'Há dias entre duas colocações sem enfermaria registada; nesses dias conta a enfermaria actual.' },
    'sem-colocacao-hoje': { order: 5, label: 'Sem colocação em vigor hoje', level: 'warn',
      help: 'O histórico termina antes de hoje (ou começa depois); hoje conta a enfermaria actual.' },
    'enfermaria-inativa': { order: 6, label: 'Colocação numa enfermaria desactivada', level: 'error',
      help: 'A colocação em vigor é numa enfermaria que já não existe ou foi desactivada.' }
  };

  function D() { return App.Dates; }
  function sectorExists(id) { return (App.CONFIG.SECTORS || []).some(function (s) { return s.id === id; }); }
  function secLabel(id) { return App.getSectorMeta(id).label || id || '—'; }
  function period(a) { return D().formatDatePT(a.startDate) + (a.endDate ? ' a ' + D().formatDatePT(a.endDate) : ' em diante'); }

  function isAutoMove(a) { return a && String(a.notes || '').trim() === AUTO_MOVE_NOTE; }

  // Lista de incoerências: [{ type, member, text, assignmentId?, prevId?, fix? }]
  function run(opts) {
    opts = opts || {};
    var Store = App.Store;
    var today = opts.today || D().todayISO();
    var members = (Store.getState().members || []).filter(function (m) {
      return m && !m.isAnonymous && m.teamMember !== false && m.active !== false;
    });
    var out = [];
    members.forEach(function (m) {
      var list = Store.getMemberAssignments(m.id);
      if (!list.length) return; // sem histórico: conta sempre a enfermaria actual (sem incoerência possível)
      var stillHere = !m.stayEndDate || m.stayEndDate >= today;
      var started = !m.stayStartDate || m.stayStartDate <= today;

      // Sobreposições e intervalos entre colocações consecutivas
      for (var i = 1; i < list.length; i++) {
        var prev = list[i - 1], cur = list[i];
        var prevEnd = prev.endDate || '9999-12-31';
        if (prevEnd >= cur.startDate) {
          out.push({ type: 'sobreposicao', member: m, assignmentId: cur.id, prevId: prev.id,
            text: secLabel(prev.sectorId) + ' (' + period(prev) + ') e ' + secLabel(cur.sectorId) + ' (' + period(cur) + ')' });
        } else if (D().addDaysISO(prevEnd, 1) < cur.startDate) {
          out.push({ type: 'intervalo', member: m, assignmentId: cur.id, prevId: prev.id, fix: 'fechar-intervalo',
            text: 'De ' + D().formatDatePT(D().addDaysISO(prevEnd, 1)) + ' a ' + D().formatDatePT(D().addDaysISO(cur.startDate, -1)) +
              ' (entre ' + secLabel(prev.sectorId) + ' e ' + secLabel(cur.sectorId) + ')' });
        }
        if (isAutoMove(cur) && prev.sectorId !== cur.sectorId) {
          out.push({ type: 'por-confirmar', member: m, assignmentId: cur.id, prevId: prev.id, fix: 'confirmar',
            text: 'De ' + secLabel(prev.sectorId) + ' para ' + secLabel(cur.sectorId) + ' a partir de ' + D().formatDatePT(cur.startDate) });
        }
      }

      if (!stillHere || !started) return;
      var current = list.filter(function (a) { return a.startDate <= today && (!a.endDate || a.endDate >= today); }).pop();
      if (!current) {
        out.push({ type: 'sem-colocacao-hoje', member: m,
          text: 'Última colocação: ' + secLabel(list[list.length - 1].sectorId) + ' (' + period(list[list.length - 1]) + ')' });
        return;
      }
      if (!sectorExists(current.sectorId)) {
        out.push({ type: 'enfermaria-inativa', member: m, assignmentId: current.id,
          text: secLabel(current.sectorId) + ' (' + period(current) + ')' });
      } else if (current.sectorId !== m.sector) {
        out.push({ type: 'actual-diferente', member: m, assignmentId: current.id, fix: 'acertar-actual',
          text: 'Ficha: ' + secLabel(m.sector) + ' · histórico hoje: ' + secLabel(current.sectorId) });
      }
    });
    out.sort(function (a, b) {
      return (TYPES[a.type].order - TYPES[b.type].order) ||
        App.formatMemberName(a.member).localeCompare(App.formatMemberName(b.member), 'pt');
    });
    return out;
  }

  function findAssignment(id) {
    return (App.Store.getState().assignments || []).find(function (a) { return a.id === id; }) || null;
  }

  // Era uma mudança real: fica registada como confirmada e deixa de ser assinalada.
  async function confirmMove(assignmentId) {
    var a = findAssignment(assignmentId);
    if (!a) throw new Error('Colocação não encontrada.');
    await App.Store.saveAssignment(Object.assign({}, a, { notes: AUTO_MOVE_NOTE + CONFIRMED_SUFFIX }));
  }

  // Era uma correção: a pessoa esteve sempre na nova enfermaria. A colocação anterior passa
  // a ser na nova enfermaria e absorve a mudança, que é apagada.
  async function treatAsCorrection(assignmentId, prevId) {
    var cur = findAssignment(assignmentId);
    var prev = findAssignment(prevId);
    if (!cur || !prev) throw new Error('Colocação não encontrada.');
    var merged = Object.assign({}, prev, {
      sectorId: cur.sectorId,
      endDate: cur.endDate || null,
      notes: ((prev.notes ? prev.notes + ' · ' : '') + 'Corrigida (antes ' + secLabel(prev.sectorId) + ')').slice(0, 200)
    });
    await App.Store.deleteAssignment(cur.id);
    await App.Store.saveAssignment(merged);
  }

  // Prolonga a colocação anterior até à véspera da seguinte.
  async function closeGap(assignmentId, prevId) {
    var cur = findAssignment(assignmentId);
    var prev = findAssignment(prevId);
    if (!cur || !prev) throw new Error('Colocação não encontrada.');
    await App.Store.saveAssignment(Object.assign({}, prev, { endDate: D().addDaysISO(cur.startDate, -1) }));
  }

  // A ficha passa a mostrar a enfermaria da colocação em vigor (a base de dados recalcula-a ao gravar).
  async function syncCurrent(assignmentId) {
    var a = findAssignment(assignmentId);
    if (!a) throw new Error('Colocação não encontrada.');
    await App.Store.saveAssignment(Object.assign({}, a));
  }

  App.PlacementCheck = {
    TYPES: TYPES,
    AUTO_MOVE_NOTE: AUTO_MOVE_NOTE,
    run: run,
    confirmMove: confirmMove,
    treatAsCorrection: treatAsCorrection,
    closeGap: closeGap,
    syncCurrent: syncCurrent
  };
})(window);
