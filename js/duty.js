// Escalas de urgência (v2.23.0): cálculo dos turnos, dos avisos e leitura do ficheiro Excel da Urgência Interna.
// Não desenha nem grava nada: o ecrã está em js/views/escalas.js e as gravações em App.Store.
//
// Urgência Interna: três escalas (UI-1, UI-2 e UI-3; v2.27.0) importadas do Excel, com 1.º, 2.º e 3.º elemento, de dia e de noite.
// Urgência Externa: rotação fixa das equipas, cruzada com as equipas de cada pessoa, mais os turnos extra.
// Em ambas, as trocas registadas aplicam-se por cima, pela ordem em que foram registadas.
(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var SERVICES = { interna: 'Urgência Interna', externa: 'Urgência Externa' };
  // As três escalas da Urgência Interna e as enfermarias de onde vêm as pessoas (servem para sugerir a escala a importar).
  var UNITS = [
    { id: 'UI-1', color: '#2f7fd0', wards: ['Med. 1-A', 'Med. 1-B', 'Med. 1-C', 'Med. 1-D'] },
    { id: 'UI-2', color: '#17908c', wards: ['Med. 2-A', 'Med. 2-B', 'Med. 2-C', 'Med. 2-D'] },
    { id: 'UI-3', color: '#b45309', wards: ['Med. 3-B', 'Med. 3-C'] }
  ];
  var LEGACY_UNIT = 'UI-2'; // única escala registada antes da v2.27.0
  var SHIFTS = { dia: 'Dia', noite: 'Noite' };
  // Ausências com que não se deve estar escalado.
  var AWAY_TEXT = {
    'Férias': 'de férias',
    'Baixa/Atestado': 'de baixa',
    'Licença': 'de licença',
    'Comissão Gratuita - Formação': 'em comissão gratuita para formação',
    // v3.1.0
    'Folgas': 'de folga',
    'Descanso compensatório': 'em descanso compensatório',
    'Estágio': 'em estágio externo'
  };
  var AWAY = Object.keys(AWAY_TEXT);

  function st() {
    return App.Store.getState();
  }

  function isWorkday(iso) {
    return D.isWorkingDay(iso, st().settings.customHolidays || []);
  }

  // Dia: 14-20h nos dias úteis e 8-20h nos fins de semana, feriados e tolerâncias. Noite: 20-8h.
  function hours(iso, shift) {
    return shift === 'noite' ? '20-8h' : (isWorkday(iso) ? '14-20h' : '8-20h');
  }

  // Completa os registos anteriores à v2.27.0 (Modo Local e cópias de segurança antigas).
  function withUnit(x) {
    return x.service === 'interna' && !x.unit ? Object.assign({}, x, { unit: LEGACY_UNIT }) : x;
  }

  // «Urgência Interna UI-1» ou «Urgência Externa».
  function serviceLabel(x) {
    return SERVICES[x.service] + (x.service === 'interna' && x.unit ? ' ' + x.unit : '');
  }

  function shortLabel(x) {
    return x.service === 'interna' ? x.unit || 'Urg. Interna' : 'Urg. Externa';
  }

  function daysBetween(a, b) {
    return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  }

  // Equipas da Urgência Externa nesse dia. Nos dias úteis só há turno da noite.
  function teamsOn(iso) {
    var r = st().dutyRotation;
    if (!r || !r.pairs || !r.pairs.length) return null;
    var n = r.pairs.length;
    var pair = r.pairs[((daysBetween(r.startDate, iso) % n) + n) % n];
    return { dia: isWorkday(iso) ? null : pair[0], noite: pair[1] };
  }

  function teamsOf(memberId, iso) {
    return (st().dutyTeams || []).filter(function (t) {
      return t.memberId === memberId && t.startDate <= iso && (!t.endDate || t.endDate >= iso);
    });
  }

  function nameOf(memberId, fallback) {
    var m = memberId ? App.Store.getMemberById(memberId) : null;
    return m ? m.name : (fallback || '');
  }

  // Quem pode ver cada linha. A base de dados aplica as mesmas regras; isto serve o Modo Local.
  function canSee(memberId) {
    var P = App.Store.Permissions;
    return P.canSeeAllDuty() || memberId === App.Store.getCurrentUser().id ||
      (App.Store.getCurrentUser().role === 'consulta' && !!memberId && P.canViewMember(App.Store.getMemberById(memberId)));
  }

  function samePerson(entry, swap) {
    return swap.outMemberId ? entry.memberId === swap.outMemberId : !entry.memberId && normalizeName(entry.name) === normalizeName(swap.outName);
  }

  // Turnos de um intervalo: [{ iso, shift, service, unit, slot, team, kind, memberId, name, swap, outName, outside }].
  // «staleSwaps» recebe as trocas que não correspondem a ninguém escalado (por exemplo, depois de uma nova importação).
  // Com «everyone», não aplica as permissões de quem está a ver: serve só para contas (nightWorkers).
  function list(from, to, staleSwaps, everyone) {
    var s = st();
    var out = [];
    var inRange = function (x) { return x.date >= from && x.date <= to; };
    (s.dutyShifts || []).filter(inRange).forEach(function (x) {
      out.push({ iso: x.date, shift: x.shift, service: x.service, unit: x.unit || null, slot: x.slot || null, kind: x.service === 'interna' ? 'escala' : 'extra',
        shiftId: x.id, memberId: x.memberId || null, name: nameOf(x.memberId, x.personName), notes: x.notes || '', unconfirmed: !!x.unconfirmed && !x.memberId });
    });
    if (s.dutyRotation && (s.dutyTeams || []).length) {
      D.eachDayBetween(from, to).forEach(function (iso) {
        var t = teamsOn(iso);
        ['dia', 'noite'].forEach(function (shift) {
          if (!t[shift]) return;
          s.dutyTeams.forEach(function (x) {
            if (x.team !== t[shift] || x.startDate > iso || (x.endDate && x.endDate < iso)) return;
            var m = App.Store.getMemberById(x.memberId);
            if (!m || m.active === false) return;
            out.push({ iso: iso, shift: shift, service: 'externa', slot: null, team: x.team, kind: 'equipa', memberId: m.id, name: m.name, notes: '' });
          });
        });
      });
    }
    var onShift = function (x, w) { return x.iso === w.date && x.shift === w.shift && x.service === w.service && (x.unit || null) === (w.unit || null); };
    var absorb = function (e, w) {
      if (!e.swap) { e.swap = w; e.outName = nameOf(w.outMemberId, w.outName); }
      absorbed.push(w);
    };
    var absorbed = [];
    var loose = [];
    (s.dutySwaps || []).filter(inRange).slice().sort(function (a, b) {
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    }).forEach(function (w) {
      var e = out.find(function (x) { return onShift(x, w) && samePerson(x, w); });
      if (!e) {
        // A folha já traz quem entrou (v2.28.0): a troca só assinala o turno, sem o contar outra vez.
        var done = !!w.inMemberId && out.find(function (x) { return onShift(x, w) && x.memberId === w.inMemberId; });
        if (done) {
          absorb(done, w);
          return;
        }
        // Quem só vê os seus turnos não vê o de quem saiu: mostra-se o turno em que entrou.
        var me = App.Store.getCurrentUser().id;
        if (!everyone && w.inMemberId === me && !App.Store.Permissions.canSeeAllDuty()) {
          out.push({ iso: w.date, shift: w.shift, service: w.service, unit: w.unit || null, slot: null, kind: 'troca', memberId: me, name: nameOf(me), swap: w,
            outName: nameOf(w.outMemberId, w.outName), notes: w.notes || '' });
        } else loose.push(w);
        return;
      }
      e.outName = e.name;
      e.swap = w;
      e.memberId = w.inMemberId || null;
      e.outside = !w.inMemberId;
      e.unconfirmed = false;
      e.name = nameOf(w.inMemberId, w.inName);
    });
    // Trocas em cadeia (A por B, B por C) em que a folha já só traz a última pessoa.
    loose.reverse().forEach(function (w) {
      if (absorbed.some(function (x) { return x.date === w.date && x.shift === w.shift && x.service === w.service && (x.unit || null) === (w.unit || null) && x.outMemberId && x.outMemberId === w.inMemberId; })) absorbed.push(w);
      else if (staleSwaps) staleSwaps.push(w);
    });
    return out.filter(function (e) { return everyone || canSee(e.memberId) || (e.swap && canSee(e.swap.outMemberId)); }).sort(function (a, b) {
      return a.iso.localeCompare(b.iso) || (a.service === b.service ? 0 : a.service === 'interna' ? -1 : 1) ||
        a.shift.localeCompare(b.shift) || String(a.unit || '').localeCompare(String(b.unit || '')) || (a.slot || 0) - (b.slot || 0) || a.name.localeCompare(b.name, 'pt');
    });
  }

  function shiftText(e) {
    return serviceLabel(e) + ', ' + SHIFTS[e.shift].toLowerCase() + ' de ' + D.formatDatePT(e.iso) + ' (' + hours(e.iso, e.shift) + ')';
  }

  // A ausência apanha este turno? A noite começa às 20h: uma ausência de meio dia não a impede.
  function clashes(a, e) {
    if (a.memberId !== e.memberId || a.status === 'rejeitada' || a.isAnonymous || a.isMasked || AWAY.indexOf(a.reason) < 0) return false;
    if (a.startDate > e.iso || a.endDate < e.iso) return false;
    if (!a.period || a.period === 'full') return true;
    if (e.shift === 'noite') return false;
    return a.period === 'afternoon' || !isWorkday(e.iso);
  }

  // A noite termina às 8h do primeiro dia destas férias? (v3.1.0)
  function nightBeforeVacation(a, e) {
    return e.shift === 'noite' && a.reason === 'Férias' && a.memberId === e.memberId && a.status !== 'rejeitada' && !a.isAnonymous && !a.isMasked &&
      a.period !== 'afternoon' && a.startDate === D.addDaysISO(e.iso, 1);
  }

  // Avisos de um conjunto de turnos (nunca impedem nada): [{ type, iso, memberId, name, text, keys }].
  function warningsFor(entries, absences) {
    var out = [];
    var byPerson = {};
    entries.forEach(function (e) {
      if (!e.memberId) return;
      (byPerson[e.memberId] = byPerson[e.memberId] || []).push(e);
    });
    var key = function (e) { return e.memberId + '|' + e.iso + '|' + e.shift; };
    var away = (absences || st().absences).filter(function (a) { return AWAY.indexOf(a.reason) >= 0 && byPerson[a.memberId]; });
    Object.keys(byPerson).forEach(function (id) {
      var mine = byPerson[id];
      var name = nameOf(id, mine[0].name);
      mine.forEach(function (e) {
        away.forEach(function (a) {
          if (nightBeforeVacation(a, e)) {
            out.push({ type: 'vespera', iso: e.iso, memberId: id, name: name, keys: [key(e)],
              text: shiftText(e) + ': termina às 8h do primeiro dia de férias (' + D.formatDatePT(a.startDate) + (a.status === 'pendente' ? ', pedido por aprovar' : '') + ')' });
          }
          if (!clashes(a, e)) return;
          out.push({ type: 'ausencia', iso: e.iso, memberId: id, name: name, keys: [key(e)],
            text: shiftText(e) + ': está ' + AWAY_TEXT[a.reason] + ' (' + D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate) +
              (a.status === 'pendente' ? ', pedido por aprovar' : '') + ')' });
        });
        // O mesmo turno em mais de uma escala (UI-1, UI-2, UI-3 ou Urgência Externa).
        var same = mine.filter(function (x) { return x.iso === e.iso && x.shift === e.shift; });
        var where = same.map(shortLabel).filter(function (t, i, all) { return all.indexOf(t) === i; });
        if (where.length > 1 && same[0] === e) {
          out.push({ type: 'simultaneo', iso: e.iso, memberId: id, name: name, keys: [key(e)],
            text: 'Ao mesmo tempo em ' + where.join(' e ') + ': ' + SHIFTS[e.shift].toLowerCase() + ' de ' + D.formatDatePT(e.iso) });
        }
      });
      var nights = {};
      mine.forEach(function (e) { if (e.shift === 'noite') nights[e.iso] = (nights[e.iso] ? nights[e.iso] + ' e ' : '') + shortLabel(e); });
      // Sai da noite às 8h e volta a entrar no turno de dia dessa data (v3.1.0).
      mine.forEach(function (e) {
        var before = D.addDaysISO(e.iso, -1);
        if (e.shift !== 'dia' || !nights[before] || mine.some(function (x) { return x !== e && x.iso === e.iso && x.shift === 'dia' && mine.indexOf(x) < mine.indexOf(e); })) return;
        out.push({ type: 'noite-dia', iso: e.iso, memberId: id, name: name, keys: [id + '|' + before + '|noite', key(e)],
          text: 'Noite seguida de turno de dia: noite de ' + D.formatDatePT(before).slice(0, 5) + ' (' + nights[before] + ') e dia de ' + D.formatDatePT(e.iso).slice(0, 5) + ' (' + shortLabel(e) + ', ' + hours(e.iso, 'dia') + ')' });
      });
      Object.keys(nights).sort().forEach(function (iso) {
        if (nights[D.addDaysISO(iso, -1)] || !nights[D.addDaysISO(iso, 1)]) return;
        var run = [];
        for (var d = iso; nights[d]; d = D.addDaysISO(d, 1)) run.push(d);
        out.push({ type: 'noites', iso: iso, memberId: id, name: name, keys: run.map(function (d) { return id + '|' + d + '|noite'; }), last: run[run.length - 1],
          text: 'Noites em dias seguidos: ' + run.map(function (d) { return D.formatDatePT(d).slice(0, 5) + ' (' + nights[d] + ')'; }).join(', ') });
      });
    });
    return out.sort(function (a, b) { return a.iso.localeCompare(b.iso) || a.name.localeCompare(b.name, 'pt'); });
  }

  // Quem fez a noite em cada data de [from, to], depois das trocas: { 'AAAA-MM-DD': [ids] } (v3.1.0).
  function nightWorkers(from, to) {
    var out = {};
    list(from, to, null, true).forEach(function (e) {
      if (e.shift !== 'noite' || !e.memberId) return;
      var day = out[e.iso] = out[e.iso] || [];
      if (day.indexOf(e.memberId) < 0) day.push(e.memberId);
    });
    return out;
  }

  // Avisos com efeito em [from, to]. Lê-se uma semana de cada lado para apanhar noites seguidas na passagem de mês.
  function warnings(from, to) {
    return warningsFor(list(D.addDaysISO(from, -7), D.addDaysISO(to, 7))).filter(function (w) {
      return (w.last || w.iso) >= from && w.iso <= to;
    });
  }

  // Turnos de uma pessoa durante uma ausência (para avisar quem a regista ou aprova).
  function clashesWithAbsence(absence) {
    if (!absence.memberId || !App.Store.Permissions.canViewDuty() || AWAY.indexOf(absence.reason) < 0) return [];
    var a = Object.assign({}, absence, { status: 'aprovada' });
    return list(D.addDaysISO(absence.startDate, -1), absence.endDate).filter(function (e) {
      return clashes(a, e) || nightBeforeVacation(a, e);
    });
  }

  // ---------------------------------------------------------------------------
  // Leitura do Excel da Urgência Interna (um mês por ficheiro)
  // ---------------------------------------------------------------------------
  // O bloco entre as marcas está copiado, tal e qual, na Edge Function «atualizar-escalas» (os testes confirmam-no).
  // <leitura-da-folha>
  function normalizeName(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ')
      .split(' ').filter(function (w) { return w && ['de', 'da', 'do', 'das', 'dos', 'e', 'd', 'dr', 'dra', 'prof'].indexOf(w) < 0; }).join(' ');
  }

  function cellValue(cell) {
    var v = cell ? cell.value : null;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if (v.richText) v = v.richText.map(function (t) { return t.text; }).join('');
      else if ('result' in v) v = v.result;
      else if ('text' in v) v = v.text;
      else v = null;
    }
    return v === null || v === undefined || (typeof v === 'object' && !(v instanceof Date)) ? '' : v;
  }

  function parseSheet(ws) {
    var maxRow = Math.min(ws.rowCount || 0, 80);
    var maxCol = Math.min(ws.columnCount || 0, 40);
    var get = function (r, c) { return cellValue(ws.getRow(r).getCell(c)); };
    var text = function (r, c) { return normalizeName(get(r, c)); };
    var head = 0;
    var dayCol = 0;
    var nightCol = 0;
    for (var r = 1; r <= Math.min(maxRow, 30) && !head; r++) {
      dayCol = nightCol = 0;
      for (var c = 1; c <= maxCol; c++) {
        if (text(r, c) === 'dia' && !dayCol) dayCol = c;
        if (text(r, c) === 'noite' && !nightCol) nightCol = c;
      }
      if (dayCol && nightCol > dayCol) head = r;
    }
    if (!head) return null;

    // Mês e ano: ao lado das palavras «Mês» e «Ano» ou, se faltarem, no título.
    var month = 0;
    var year = 0;
    var months = D.MONTH_NAMES.map(function (n) { return normalizeName(n); });
    for (var hr = 1; hr <= head + 2; hr++) {
      for (var hc = 1; hc <= maxCol; hc++) {
        if (text(hr, hc) === 'ano') year = Number(get(hr, hc + 1)) || year;
        if (text(hr, hc) === 'mes') month = Number(get(hr, hc + 1)) || months.indexOf(text(hr, hc + 1)) + 1 || month;
      }
    }
    for (var tr = 1; tr < head; tr++) {
      for (var tc = 1; tc <= maxCol; tc++) {
        var words = text(tr, tc).split(' ');
        var num = String(get(tr, tc)).match(/\b20\d\d\b/);
        if (!year && num) year = Number(num[0]);
        if (!month) months.forEach(function (n, i) { if (words.indexOf(n) >= 0) month = i + 1; });
      }
    }
    if (!(month >= 1 && month <= 12) || !(year >= 2020 && year <= 2100)) throw new Error('Não encontrei o mês e o ano da escala no ficheiro.');

    // Colunas de cada elemento: os números 1, 2, 3… por baixo de «Dia» e de «Noite».
    var slots = [];
    var numbered = Number(get(head + 1, dayCol)) === 1;
    [['dia', dayCol, nightCol], ['noite', nightCol, nightCol + (nightCol - dayCol)]].forEach(function (g) {
      for (var sc = g[1], n = 1; sc < g[2] || (numbered && Number(get(head + 1, sc)) === n); sc++, n++) {
        if (numbered && Number(get(head + 1, sc)) !== n) break;
        slots.push({ col: sc, shift: g[0], slot: n });
      }
    });

    var rows = [];
    var seen = {};
    var last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    var week = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
    for (var rr = head + 1; rr <= maxRow; rr++) {
      var day = 0;
      var weekday = '';
      for (var lc = 1; lc < dayCol; lc++) {
        var v = get(rr, lc);
        if (!day && v instanceof Date) day = v.getUTCDate();
        else if (!day && v !== '' && /^\d{1,2}$/.test(String(v).trim())) day = Number(v);
        else if (week.indexOf(text(rr, lc).slice(0, 3)) >= 0) weekday = text(rr, lc).slice(0, 3);
      }
      if (!(day >= 1 && day <= last) || seen[day]) continue;
      seen[day] = true;
      var iso = year + '-' + D.pad2(month) + '-' + D.pad2(day);
      if (weekday && weekday !== week[new Date(iso + 'T00:00:00Z').getUTCDay()]) {
        throw new Error('O dia ' + day + ' não calha a «' + weekday + '» em ' + D.MONTH_NAMES[month - 1].toLowerCase() + ' de ' + year + '. Confirme o mês e o ano no ficheiro.');
      }
      slots.forEach(function (s) {
        var name = String(get(rr, s.col)).replace(/\s+/g, ' ').trim();
        if (normalizeName(name)) rows.push({ date: iso, shift: s.shift, slot: s.slot, personName: name });
      });
    }
    if (!rows.length) throw new Error('O ficheiro não tem ninguém escalado.');
    // A escala a que pertence, se o título a disser («UI-1», «Medicina 1»…).
    var unit = '';
    for (var ur = 1; ur <= head && !unit; ur++) {
      for (var uc = 1; uc <= maxCol && !unit; uc++) {
        var label = String(get(ur, uc)).match(/\b(?:UI|Medicina)[\s-]*([123])\b/i);
        if (label) unit = 'UI-' + label[1];
      }
    }
    return { year: year, month: month, unit: unit, rows: rows, missingDays: last - Object.keys(seen).length };
  }
  // </leitura-da-folha>

  async function parseWorkbook(buffer) {
    if (!global.ExcelJS || !global.ExcelJS.Workbook) throw new Error('Biblioteca ExcelJS não carregada.');
    var wb = new global.ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buffer);
    } catch (e) {
      throw new Error('Não foi possível abrir o ficheiro. Guarde-o como .xlsx e tente de novo.');
    }
    for (var i = 0; i < wb.worksheets.length; i++) {
      var found = parseSheet(wb.worksheets[i]);
      if (found) return found;
    }
    throw new Error('Não reconheço esta escala: procuro uma linha com as colunas «Dia» e «Noite».');
  }

  // Endereço de descarga (.xlsx) a partir da ligação de uma folha do Google ou de um Excel guardado no Google Drive.
  function sheetUrl(link) {
    var url;
    try { url = new URL(String(link || '').trim()); } catch (e) { url = null; }
    if (!url || url.protocol !== 'https:' || ['docs.google.com', 'drive.google.com'].indexOf(url.hostname) < 0) {
      throw new Error('Cole a ligação de uma folha do Google Drive (começa por https://docs.google.com/spreadsheets/).');
    }
    var id = (url.pathname.match(/\/d\/([\w-]{20,})/) || [])[1] || url.searchParams.get('id') || '';
    if (!/^[\w-]{20,}$/.test(id)) throw new Error('Esta ligação não é de uma folha: abra a folha no Google Drive e copie a ligação em «Partilhar».');
    var key = url.searchParams.get('resourcekey');
    return 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx' + (key ? '&resourcekey=' + encodeURIComponent(key) : '');
  }

  // Descarrega a folha. Sem sessão do Google: só funciona se estiver partilhada por ligação.
  async function fetchSheet(link) {
    var url = sheetUrl(link);
    var bridge = global.desktopBridge && global.desktopBridge.fetchSheet;
    var data = null;
    try {
      if (bridge) {
        // Versão Windows: o pedido é feito pelo programa, porque o Google recusa os que partem de um ficheiro local.
        var parts = new URL(url);
        var got = await bridge(parts.pathname.split('/')[3], parts.searchParams.get('resourcekey') || '');
        if (got && got.ok) data = got.data;
      } else {
        var res = await global.fetch(url, { credentials: 'omit' });
        if (res.ok && !/text\/html/i.test(res.headers.get('content-type') || '')) data = await res.arrayBuffer();
      }
    } catch (e) { /* recusada pelo Google ou sem rede */ }
    if (!data) {
      throw new Error('Não foi possível ler a folha. Confirme que tem rede e que está partilhada com «Qualquer pessoa com o link». Em alternativa, descarregue-a e use «Importar Excel».');
    }
    return data;
  }

  // Faz corresponder um nome do Excel a uma ficha: { memberId, sure, candidates }.
  // Primeiro as escolhas de importações anteriores, depois o nome igual e, por fim, o nome abreviado.
  function matchName(name) {
    var key = normalizeName(name);
    var members = App.Store.getActiveMembers().filter(function (m) { return m.teamMember !== false && !App.isStudentCategory(m.category); });
    var known = (st().dutyShifts || []).filter(function (x) { return x.memberId && x.personName && normalizeName(x.personName) === key; }).pop();
    if (known && members.some(function (m) { return m.id === known.memberId; })) return { memberId: known.memberId, sure: true, candidates: [] };
    var same = members.filter(function (m) { return normalizeName(m.name) === key; });
    if (same.length === 1) return { memberId: same[0].id, sure: true, candidates: [] };
    var words = key.split(' ');
    var near = same.length ? same : members.filter(function (m) {
      var mw = normalizeName(m.name).split(' ');
      var all = function (a, b) { return a.every(function (w) { return b.indexOf(w) >= 0; }); };
      return mw[0] === words[0] && Math.min(mw.length, words.length) > 1 && (all(words, mw) || all(mw, words));
    });
    return { memberId: near.length === 1 ? near[0].id : null, sure: false, candidates: near.map(function (m) { return m.id; }) };
  }

  App.Duty = {
    SERVICES: SERVICES,
    UNITS: UNITS,
    withUnit: withUnit,
    serviceLabel: serviceLabel,
    shortLabel: shortLabel,
    SHIFTS: SHIFTS,
    hours: hours,
    isWorkday: isWorkday,
    teamsOn: teamsOn,
    teamsOf: teamsOf,
    list: list,
    nightWorkers: nightWorkers,
    shiftText: shiftText,
    warnings: warnings,
    warningsFor: warningsFor,
    clashesWithAbsence: clashesWithAbsence,
    parseWorkbook: parseWorkbook,
    sheetUrl: sheetUrl,
    fetchSheet: fetchSheet,
    matchName: matchName,
    normalizeName: normalizeName
  };
})(typeof window !== 'undefined' ? window : this);
