(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  function escapeIcsText(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function foldIcsLine(line) {
    var s = String(line || '');
    if (s.length <= 75) return s;
    var parts = [s.slice(0, 75)];
    var idx = 75;
    while (idx < s.length) {
      parts.push(' ' + s.slice(idx, idx + 74));
      idx += 74;
    }
    return parts.join('\r\n');
  }

  function toIcsDate(iso) {
    return String(iso || '').replace(/-/g, '').slice(0, 8);
  }

  function formatUtcStamp(date) {
    var d = date || new Date();
    return (
      d.getUTCFullYear() +
      D.pad2(d.getUTCMonth() + 1) +
      D.pad2(d.getUTCDate()) + 'T' +
      D.pad2(d.getUTCHours()) +
      D.pad2(d.getUTCMinutes()) +
      D.pad2(d.getUTCSeconds()) + 'Z'
    );
  }

  function buildCalendar(events, calName) {
    var stamp = formatUtcStamp(new Date());
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Gestao de Pessoas//PT',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + escapeIcsText(calName || 'Gestão de Pessoas')
    ];

    (events || []).forEach(function (ev) {
      if (!ev || !ev.startDate) return;
      var endDate = ev.endDate || ev.startDate;
      var dtStart = toIcsDate(ev.startDate);
      var dtEndExclusive = toIcsDate(D.addDaysISO(endDate, 1));
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + escapeIcsText(ev.uid || (App.uuid() + '@gestao-pessoas')));
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + dtStart);
      lines.push('DTEND;VALUE=DATE:' + dtEndExclusive);
      lines.push('SUMMARY:' + escapeIcsText(ev.summary || 'Evento'));
      if (ev.description) lines.push('DESCRIPTION:' + escapeIcsText(ev.description));
      if (ev.location) lines.push('LOCATION:' + escapeIcsText(ev.location));
      if (ev.categories) lines.push('CATEGORIES:' + escapeIcsText(ev.categories));
      lines.push('STATUS:' + (['TENTATIVE', 'CANCELLED'].indexOf(ev.status) >= 0 ? ev.status : 'CONFIRMED'));
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.map(foldIcsLine).join('\r\n') + '\r\n';
  }

  function downloadIcs(filename, content) {
    var blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'calendario.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function buildAbsencesICS(records, calName) {
    var events = (records || []).map(function (item) {
      var a = item && item.absence ? item.absence : item;
      var m = item && item.member ? item.member : (App.Store && App.Store.getMemberById ? App.Store.getMemberById(a.memberId) : null);
      var mName = m ? App.formatMemberName(m) : 'Membro';
      var pMeta = App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full;
      var sMeta = App.absenceStatus(a);
      var descParts = [
        'Pessoa: ' + mName + (m ? ' (' + m.sector + ' · ' + m.category + ')' : ''),
        'Razão: ' + a.reason,
        'Período: ' + pMeta.label,
        'Estado: ' + sMeta.label
      ];
      if (a.notes) descParts.push('Notas: ' + a.notes);
      return {
        uid: 'abs-' + (a.id || App.uuid()) + '@gestao-pessoas',
        startDate: a.startDate,
        endDate: a.endDate || a.startDate,
        summary: mName + ' — ' + a.reason + (pMeta.short ? ' (' + pMeta.short + ')' : '') + (a.status === 'aprovada' ? '' : ' [' + sMeta.label + ']'),
        description: descParts.join('\n'),
        categories: a.reason,
        status: a.status === 'pendente' ? 'TENTATIVE' : (a.status === 'rejeitada' ? 'CANCELLED' : 'CONFIRMED')
      };
    });
    return buildCalendar(events, calName || 'Ausências — Gestão de Pessoas');
  }

  function exportAbsencesICS(records, filename, calName) {
    var ics = buildAbsencesICS(records, calName);
    downloadIcs(filename || ('ausencias_' + D.todayISO() + '.ics'), ics);
    return ics;
  }

  function buildInternEventsICS(rotations, evaluations, calName) {
    var events = [];
    (rotations || []).forEach(function (r) {
      var m = App.Store && App.Store.getMemberById ? App.Store.getMemberById(r.memberId) : null;
      var mName = m ? App.formatMemberName(m) : 'Interno';
      var rtMeta = App.CONFIG.ROTATION_TYPES[r.rotationType] || App.CONFIG.ROTATION_TYPES.externo;
      var desc = [
        'Interno: ' + mName + (m ? ' (' + m.sector + ')' : ''),
        'Estágio: ' + r.title,
        'Tipo: ' + rtMeta.short
      ];
      if (r.location) desc.push('Local: ' + r.location);
      if (r.notes) desc.push('Notas: ' + r.notes);
      events.push({
        uid: 'rot-' + (r.id || App.uuid()) + '@gestao-pessoas',
        startDate: r.startDate,
        endDate: r.endDate || r.startDate,
        summary: 'Estágio: ' + mName + ' — ' + r.title,
        description: desc.join('\n'),
        location: r.location || '',
        categories: 'Estágio,' + rtMeta.short,
        status: 'CONFIRMED'
      });
    });

    (evaluations || []).forEach(function (ev) {
      if (!ev || !ev.evaluationDate) return;
      var m = App.Store && App.Store.getMemberById ? App.Store.getMemberById(ev.memberId) : null;
      var mName = m ? App.formatMemberName(m) : 'Interno';
      var evMeta = App.CONFIG.EVALUATION_TYPES[ev.evaluationType] || App.CONFIG.EVALUATION_TYPES.estagio;
      var jury = [ev.juryMember1, ev.juryMember2, ev.juryMember3].filter(Boolean).join('; ');
      var desc = [
        'Interno: ' + mName + (m ? ' (' + m.sector + ')' : ''),
        'Tipo: ' + evMeta.label,
        ev.residencyYear ? 'Ano do Internato: ' + ev.residencyYear : '',
        ev.subject ? 'Designação: ' + ev.subject : '',
        jury ? 'Júri: ' + jury : '',
        (ev.score !== null && ev.score !== undefined && ev.score !== '') ? ('Classificação: ' + App.formatScorePT(ev.score) + ' / 20') : 'Estado: Agendada',
        ev.notes ? 'Notas: ' + ev.notes : ''
      ].filter(Boolean);
      events.push({
        uid: 'eval-' + (ev.id || App.uuid()) + '@gestao-pessoas',
        startDate: ev.evaluationDate,
        endDate: ev.evaluationDate,
        summary: 'Avaliação: ' + mName + ' — ' + (ev.subject || evMeta.short),
        description: desc.join('\n'),
        categories: 'Avaliação,' + evMeta.short,
        status: (ev.score !== null && ev.score !== undefined && ev.score !== '') ? 'CONFIRMED' : 'TENTATIVE'
      });
    });

    return buildCalendar(events, calName || 'Internos — Gestão de Pessoas');
  }

  function exportInternEventsICS(rotations, evaluations, filename, calName) {
    var ics = buildInternEventsICS(rotations, evaluations, calName);
    downloadIcs(filename || ('internos_' + D.todayISO() + '.ics'), ics);
    return ics;
  }

  function buildStudentEvaluationsICS(evaluations, calName) {
    var events = [];
    (evaluations || []).forEach(function (ev) {
      if (!ev || !ev.evaluationDate) return;
      var m = App.Store && App.Store.getMemberById ? App.Store.getMemberById(ev.memberId) : null;
      var mName = m ? App.formatMemberName(m) : 'Aluno';
      var school = m ? (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) : '';
      var curYear = m ? (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR) : '';
      var jury = [ev.juryMember1, ev.juryMember2, ev.juryMember3].filter(Boolean).join('; ');
      var desc = [
        'Aluno: ' + mName + (m ? ' (' + school + (curYear ? ' · ' + curYear : '') + ' · ' + m.sector + ')' : ''),
        ev.subject ? 'Designação: ' + ev.subject : '',
        jury ? 'Júri: ' + jury : '',
        (ev.score !== null && ev.score !== undefined && ev.score !== '') ? ('Classificação: ' + App.formatScorePT(ev.score) + ' / 20') : 'Estado: Agendada',
        ev.notes ? 'Notas: ' + ev.notes : ''
      ].filter(Boolean);
      events.push({
        uid: 'stu-eval-' + (ev.id || App.uuid()) + '@gestao-pessoas',
        startDate: ev.evaluationDate,
        endDate: ev.evaluationDate,
        summary: 'Avaliação (Aluno): ' + mName + (ev.subject ? ' — ' + ev.subject : ''),
        description: desc.join('\n'),
        categories: 'Avaliação,Aluno',
        status: (ev.score !== null && ev.score !== undefined && ev.score !== '') ? 'CONFIRMED' : 'TENTATIVE'
      });
    });
    return buildCalendar(events, calName || 'Avaliações de Alunos — Gestão de Pessoas');
  }

  function exportStudentEvaluationsICS(evaluations, filename, calName) {
    var ics = buildStudentEvaluationsICS(evaluations, calName);
    downloadIcs(filename || ('avaliacoes_alunos_' + D.todayISO() + '.ics'), ics);
    return ics;
  }

  App.IcsExport = {
    buildCalendar: buildCalendar,
    buildAbsencesICS: buildAbsencesICS,
    exportAbsencesICS: exportAbsencesICS,
    buildInternEventsICS: buildInternEventsICS,
    exportInternEventsICS: exportInternEventsICS,
    buildStudentEvaluationsICS: buildStudentEvaluationsICS,
    exportStudentEvaluationsICS: exportStudentEvaluationsICS
  };
})(window);
