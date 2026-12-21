(function (global) {
  'use strict';

  // Modelos das matrizes agregadas (mensal e anual) e da matriz nominal, com agrupamento
  // configurável em até três níveis (Área, Sector, Categoria). O mesmo modelo serve o ecrã
  // e as exportações (CSV, XLSX e PDF), para que estas reproduzam exactamente o que se vê.

  var App = global.App = global.App || {};
  var D = App.Dates;

  var LEVEL_KINDS = ['area', 'sector', 'category'];
  var LEVEL_LABELS = { area: 'Área', sector: 'Sector', category: 'Categoria' };
  var DEFAULT_LEVELS = ['area', 'sector', 'category'];
  var DIR_RULE_SECTOR = 'Direção';

  // Normaliza uma escolha de níveis: três posições, a primeira obrigatória, sem repetições.
  function sanitizeLevels(raw, fallback) {
    var base = Array.isArray(raw) && raw.length === 3 ? raw.slice() : (fallback || DEFAULT_LEVELS).slice();
    for (var i = 0; i < 3; i++) {
      if (LEVEL_KINDS.indexOf(base[i]) < 0) base[i] = '';
      for (var j = 0; j < i; j++) if (base[i] && base[i] === base[j]) base[i] = '';
    }
    if (!base[0]) base[0] = (fallback || DEFAULT_LEVELS)[0] || 'area';
    return base;
  }

  // Níveis efectivos (sem posições vazias).
  function activeLevels(levels) {
    var out = (levels || []).filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
    return out.length ? out : ['category'];
  }

  function levelsLabel(levels) {
    return activeLevels(levels).map(function (k) { return LEVEL_LABELS[k]; }).join(' › ');
  }

  var orderCache = null;
  function orders() {
    var sectorOrder = {};
    (App.CONFIG.SECTORS || []).forEach(function (s, i) { sectorOrder[s.id] = i; });
    var catOrder = {};
    (App.CONFIG.CATEGORIES || []).forEach(function (c, i) { catOrder[c.id] = i; });
    var areaOrder = { DIR: 0 };
    (App.CONFIG.AREAS || []).forEach(function (a, i) { areaOrder[a.id] = i + 1; });
    orderCache = { sector: sectorOrder, category: catOrder, area: areaOrder };
    return orderCache;
  }

  // Definição do grupo de uma pessoa num nível (id, ordem, rótulo, cor).
  function groupDef(kind, sector, category, ord) {
    ord = ord || orders();
    if (kind === 'area') {
      var ak = App.getSectorGroupKey(sector);
      var aMeta = ak === 'DIR' ? { name: 'Direção e Coordenações', color: '#475569' } : App.getAreaMeta(ak);
      return { kind: 'area', id: ak, order: ord.area[ak] !== undefined ? ord.area[ak] : 99, label: aMeta.name || ak, color: aMeta.color || '#475569' };
    }
    if (kind === 'sector') {
      var sMeta = App.getSectorMeta(sector);
      return { kind: 'sector', id: sector, order: ord.sector[sector] !== undefined ? ord.sector[sector] : 999, label: 'Sector ' + (sMeta.label || sector), color: sMeta.color, bg: sMeta.bg };
    }
    var cMeta = App.getCategoryMeta(category);
    return { kind: 'category', id: category, order: ord.category[category] !== undefined ? ord.category[category] : 99, label: cMeta.label || category, color: cMeta.color };
  }

  function nodeKey(parentKey, kind, id) {
    return (parentKey ? parentKey + '/' : '') + kind + '=' + id;
  }

  function sortChildren(node) {
    return Object.keys(node.children).map(function (k) { return node.children[k]; }).sort(function (a, b) {
      return a.def.order - b.def.order || String(a.def.label).localeCompare(String(b.def.label), 'pt');
    });
  }

  function round1(v) { return Math.round(v * 10) / 10; }

  // ---------------------------------------------------------------------------
  // Alertas de cobertura: em que linhas assinalar cada alerta.
  // Vermelho: a linha corresponde exactamente ao âmbito da regra (sector, ou sector e categoria;
  // para a regra conjunta da Direção, a área «Direção e Coordenações»).
  // Âmbar: a linha contém o âmbito da regra (subtotais acima dela).
  function alertMatch(c, al) {
    var isGroup = al.sector === DIR_RULE_SECTOR && al.category === 'TOTAL';
    var alArea = isGroup ? 'DIR' : App.getSectorGroupKey(al.sector);
    if (c.area !== undefined && c.area !== alArea) return null;
    if (c.sector !== undefined) {
      if (isGroup ? !App.isDirSector(c.sector) : c.sector !== al.sector) return null;
    }
    if (c.category !== undefined && c.category !== al.category) return null;
    var exactCat = al.category === 'TOTAL' ? c.category === undefined : c.category === al.category;
    var exactScope = isGroup ? (c.area === 'DIR' && c.sector === undefined) : c.sector === al.sector;
    return exactCat && exactScope ? 'red' : 'amber';
  }

  function alertText(al) {
    var isGroup = al.sector === DIR_RULE_SECTOR && al.category === 'TOTAL';
    var scope = isGroup ? 'Direção e Coordenações' : 'Sector ' + al.sector + (al.category === 'TOTAL' ? ' (total)' : ' · ' + al.category);
    return scope + ': ' + D.formatNumberPT(al.actualPresent) + ' presentes (mínimo ' + al.minPresent + ')';
  }

  // ---------------------------------------------------------------------------
  // Colunas: dias de um mês (cada coluna = um dia) ou meses de um ano (média dos dias úteis).
  function dayColumns(days, snapshots, today) {
    return days.map(function (iso, idx) {
      var sn = snapshots[idx];
      return {
        kind: 'day', iso: iso, label: String(idx + 1),
        sub: sn.holiday ? 'F' : D.WEEKDAYS_MON_SHORT[D.weekdayMon0(iso)].slice(0, 1),
        title: D.formatDatePT(iso) + (sn.holiday ? ' — ' + sn.holiday.name : ''),
        holiday: sn.holiday || null, weekend: !!sn.isWeekend, today: iso === today,
        idxs: [idx], dayIdxs: [idx]
      };
    });
  }

  function monthColumns(year, days, snapshots, today) {
    var cols = [];
    for (var m = 0; m < 12; m++) {
      var first = year + '-' + D.pad2(m + 1) + '-01';
      var last = year + '-' + D.pad2(m + 1) + '-' + D.pad2(D.daysInMonth(year, m));
      var idxs = [];
      var dayIdxs = [];
      days.forEach(function (iso, i) {
        if (iso < first || iso > last) return;
        dayIdxs.push(i);
        if (snapshots[i].isWorkingDay) idxs.push(i);
      });
      var status = first > today ? 'future' : (last >= today ? 'current' : 'past');
      cols.push({
        kind: 'month', iso: first, label: D.MONTH_SHORT[m], monthIndex: m,
        sub: status === 'future' ? 'previsão' : (status === 'current' ? 'em curso' : ''),
        title: D.MONTH_NAMES[m] + ' ' + year + ' · ' + idxs.length + ' dias úteis' +
          (status === 'future' ? ' · previsão (ausências já registadas)' : status === 'current' ? ' · em curso (dias seguintes em previsão)' : ''),
        status: status, workingDays: idxs.length,
        idxs: idxs, dayIdxs: dayIdxs
      });
    }
    return cols;
  }

  // ---------------------------------------------------------------------------
  // Matriz agregada (mensal ou anual).
  // opts: { snapshots, columns, avgIdxs, avgLabel, levels, collapsed, cellAlerts (bool), alertDaysRow (bool) }
  function buildAggregated(opts) {
    var snaps = opts.snapshots;
    var n = snaps.length;
    var levels = activeLevels(opts.levels || DEFAULT_LEVELS);
    var collapsed = opts.collapsed || {};
    var ord = orders();

    var columns = opts.columns;
    var avgIdxs = opts.avgIdxs || [];
    // Cada dia contribui para as colunas onde entra (e para a coluna final), para os pop-ups com nomes.
    var nB = columns.length + 1;
    var snapBuckets = [];
    for (var sb = 0; sb < n; sb++) snapBuckets.push([]);
    columns.forEach(function (col, ci) { col.idxs.forEach(function (i) { snapBuckets[i].push(ci); }); });
    avgIdxs.forEach(function (i) { snapBuckets[i].push(nB - 1); });

    function newAcc() { return { p: new Float64Array(n), a: new Float64Array(n), t: new Float64Array(n) }; }
    function newPeople() { var arr = []; for (var b = 0; b < nB; b++) arr.push({}); return arr; }
    function addPerson(node, mr, si) {
      var bks = snapBuckets[si];
      if (!bks.length) return;
      var key = mr.id || '__anon';
      for (var b = 0; b < bks.length; b++) {
        var map = node.people[bks[b]];
        var e = map[key] || (map[key] = { name: mr.name, anon: !mr.id, p: 0, a: 0, t: 0, reasons: {}, period: '' });
        e.p += mr.present; e.a += mr.absent; e.t += 1;
        if (mr.absent > 0 && mr.reason) e.reasons[mr.reason] = (e.reasons[mr.reason] || 0) + mr.absent;
        if (mr.period) e.period = mr.period;
      }
    }
    var root = { key: '', depth: -1, children: {}, acc: newAcc(), c: {}, people: newPeople() };

    snaps.forEach(function (sn, si) {
      var rowsArr = sn.memberRows || [];
      for (var r = 0; r < rowsArr.length; r++) {
        var mr = rowsArr[r];
        root.acc.p[si] += mr.present; root.acc.a[si] += mr.absent; root.acc.t[si] += 1;
        addPerson(root, mr, si);
        var node = root;
        for (var l = 0; l < levels.length; l++) {
          var def = groupDef(levels[l], mr.sector, mr.category, ord);
          var child = node.children[def.id];
          if (!child) {
            var c = Object.assign({}, node.c);
            c[def.kind] = def.id;
            child = node.children[def.id] = { key: nodeKey(node.key, def.kind, def.id), depth: l, def: def, children: {}, acc: newAcc(), c: c, people: newPeople() };
          }
          child.acc.p[si] += mr.present; child.acc.a[si] += mr.absent; child.acc.t[si] += 1;
          addPerson(child, mr, si);
          node = child;
        }
      }
    });

    function mean(arr, idxs) {
      if (!idxs.length) return null;
      var s = 0;
      for (var i = 0; i < idxs.length; i++) s += arr[idxs[i]];
      return s / idxs.length;
    }
    function ratio(acc, idxs) {
      var p = 0, t = 0;
      for (var i = 0; i < idxs.length; i++) { p += acc.p[idxs[i]]; t += acc.t[idxs[i]]; }
      return t > 0 ? (p / t) * 100 : null;
    }
    function fmtVal(v, fmt, isSingleDay) {
      if (v === null || v === undefined) return '—';
      if (fmt === 'pct') return Math.round(v) + '%';
      if (fmt === 'int' && isSingleDay) return String(Math.round(v));
      return D.formatNumberPT(round1(v));
    }
    function valueCell(acc, metric, fmt, idxs, singleDay) {
      var v = metric === 'r' ? ratio(acc, idxs) : mean(acc[metric], idxs);
      return { v: v === null ? null : (fmt === 'pct' ? Math.round(v) : round1(v)), text: fmtVal(v, fmt, singleDay) };
    }

    var levelKeys = levels.map(function () { return []; });
    var rows = [];

    function cellsFor(acc, metric, fmt, constraint, withAlerts) {
      var cells = columns.map(function (col) {
        var single = col.kind === 'day';
        var cell = valueCell(acc, metric, fmt, col.idxs, single);
        if (single && withAlerts) {
          var sn = snaps[col.idxs[0]];
          var red = [], amber = [];
          (sn.coverageAlerts || []).forEach(function (al) {
            var m = constraint ? alertMatch(constraint, al) : (al.category === 'TOTAL' ? 'red' : 'amber');
            if (m === 'red') red.push(al); else if (m === 'amber') amber.push(al);
          });
          if (red.length) { cell.alert = 'red'; cell.tip = 'Alerta de cobertura: ' + red.concat(amber).map(alertText).join('; '); }
          else if (amber.length) { cell.alert = 'amber'; cell.tip = 'Alerta de cobertura em subgrupo: ' + amber.map(alertText).join('; '); }
        }
        if (single && cell.v === 0 && fmt !== 'pct' && !acc.t[col.idxs[0]]) cell.zero = true;
        return cell;
      });
      var avg = valueCell(acc, metric, fmt, avgIdxs, false);
      return { cells: cells, avg: avg };
    }

    var BLOCKS = [
      { id: 'P', metric: 'p', fmt: 'fte', title: 'Presentes (FTE)', total: 'Total Presentes (FTE)', alerts: !!opts.cellAlerts,
        tip: 'FTE (Full-Time Equivalent): dia completo vale 1,0 e meio-dia (Manhã ou Tarde) vale 0,5.' },
      { id: 'A', metric: 'a', fmt: 'fte', title: 'Ausentes (FTE)', total: 'Total Ausentes (FTE)', alerts: false,
        tip: 'FTE (Full-Time Equivalent): dia completo ausente vale 1,0 e meio-dia vale 0,5.' },
      { id: 'E', metric: 't', fmt: 'int', title: 'Efetivo no Período', total: 'Total Efetivo', alerts: false,
        tip: 'Número de pessoas colocadas em cada dia (inclui as ausentes).' },
      { id: 'R', metric: 'r', fmt: 'pct', title: '% Presença', total: '% Presença global', alerts: false,
        tip: 'Presentes (FTE) a dividir pelo efetivo.' }
    ];

    BLOCKS.forEach(function (blk, bIdx) {
      rows.push({ type: 'section', block: blk.id, label: blk.title, tip: blk.tip });
      (function walk(node) {
        sortChildren(node).forEach(function (child) {
          var isLeafLevel = child.depth >= levels.length - 1;
          if (bIdx === 0) levelKeys[child.depth].push(child.key);
          var isCollapsed = !isLeafLevel && !!collapsed[child.key];
          var vals = cellsFor(child.acc, blk.metric, blk.fmt, child.c, blk.alerts);
          rows.push({
            type: 'node', block: blk.id, key: child.key, depth: child.depth, kind: child.def.kind,
            groupId: child.def.id, label: child.def.label, color: child.def.color, bg: child.def.bg,
            collapsible: !isLeafLevel, collapsed: isCollapsed, fmt: blk.fmt,
            cells: vals.cells, avg: vals.avg, people: child.people
          });
          if (!isCollapsed) walk(child);
          else if (bIdx === 0) (function collect(nd) { sortChildren(nd).forEach(function (cc) { if (cc.depth < levels.length) levelKeys[cc.depth].push(cc.key); collect(cc); }); })(child);
        });
      })(root);
      var tv = cellsFor(root.acc, blk.metric, blk.fmt, null, blk.alerts);
      rows.push({ type: 'total', block: blk.id, label: blk.total, fmt: blk.fmt, cells: tv.cells, avg: tv.avg, people: root.people });
    });

    if (opts.alertDaysRow) {
      rows.push({ type: 'section', block: 'L', label: 'Alertas de cobertura mínima', tip: 'Número de dias de cada mês com pelo menos um alerta de cobertura mínima (nos sectores filtrados).' });
      var totalAlertDays = 0;
      var alCells = columns.map(function (col) {
        var cnt = 0;
        col.dayIdxs.forEach(function (i) { if ((snaps[i].coverageAlerts || []).length) cnt += 1; });
        totalAlertDays += cnt;
        var dates = [];
        col.dayIdxs.forEach(function (i) { if ((snaps[i].coverageAlerts || []).length) dates.push({ iso: snaps[i].date, alerts: snaps[i].coverageAlerts.map(alertText) }); });
        return { v: cnt, text: String(cnt), alert: cnt > 0 ? 'red' : null, alertDates: dates };
      });
      rows.push({ type: 'total', block: 'L', label: 'Dias com alerta', fmt: 'int', cells: alCells, avg: { v: totalAlertDays, text: String(totalAlertDays) + ' (total)' } });
    }

    return {
      kind: 'aggregated',
      levels: levels,
      levelsLabel: levelsLabel(levels),
      columns: columns,
      avgLabel: opts.avgLabel || 'Média',
      rows: rows,
      levelKeys: levelKeys,
      workingDays: avgIdxs.length
    };
  }

  // Matriz Mensal Agregada a partir dos dados do mês ({ year, month, days, snapshots }).
  function buildMonthlyAggregated(summaryData, opts) {
    opts = opts || {};
    var today = D.todayISO();
    var avgIdxs = [];
    summaryData.snapshots.forEach(function (sn, i) { if (sn.isWorkingDay) avgIdxs.push(i); });
    var model = buildAggregated({
      snapshots: summaryData.snapshots,
      columns: dayColumns(summaryData.days, summaryData.snapshots, today),
      avgIdxs: avgIdxs,
      avgLabel: 'Média dias úteis',
      levels: opts.levels || DEFAULT_LEVELS,
      collapsed: opts.collapsed,
      cellAlerts: true
    });
    model.period = 'month';
    model.year = summaryData.year;
    model.month = summaryData.month;
    return model;
  }

  // Matriz Anual Agregada a partir dos dados do ano ({ year, days, snapshots }).
  function buildAnnualAggregated(yearData, opts) {
    opts = opts || {};
    var today = D.todayISO();
    var avgIdxs = [];
    yearData.snapshots.forEach(function (sn, i) { if (sn.isWorkingDay) avgIdxs.push(i); });
    var model = buildAggregated({
      snapshots: yearData.snapshots,
      columns: monthColumns(yearData.year, yearData.days, yearData.snapshots, today),
      avgIdxs: avgIdxs,
      avgLabel: 'Média anual',
      levels: opts.levels || DEFAULT_LEVELS,
      collapsed: opts.collapsed,
      cellAlerts: false,
      alertDaysRow: true
    });
    model.period = 'year';
    model.year = yearData.year;
    return model;
  }

  // ---------------------------------------------------------------------------
  // Matriz nominal: grupos encaixados e uma linha por pessoa (enfermaria principal no período).
  // opts: { members, levels, collapsed, sectorOf(member) }
  function buildNominal(opts) {
    var levels = activeLevels(opts.levels || DEFAULT_LEVELS);
    var collapsed = opts.collapsed || {};
    var ord = orders();
    var sectorOf = opts.sectorOf || function (m) { return m.sector; };
    var root = { key: '', depth: -1, children: {}, members: [] };
    (opts.members || []).forEach(function (m) {
      var sec = sectorOf(m);
      var node = root;
      for (var l = 0; l < levels.length; l++) {
        var def = groupDef(levels[l], sec, m.category, ord);
        var child = node.children[def.id];
        if (!child) child = node.children[def.id] = { key: nodeKey(node.key, def.kind, def.id), depth: l, def: def, children: {}, members: [], count: 0 };
        child.count += 1;
        node = child;
      }
      node.members.push({ member: m, sector: sec });
    });
    var levelKeys = levels.map(function () { return []; });
    var rows = [];
    (function walk(node, hidden) {
      sortChildren(node).forEach(function (child) {
        levelKeys[child.depth].push(child.key);
        var isCollapsed = !!collapsed[child.key];
        if (!hidden) {
          rows.push({ type: 'group', key: child.key, depth: child.depth, kind: child.def.kind, groupId: child.def.id,
            label: child.def.label, color: child.def.color, bg: child.def.bg, count: child.count, collapsed: isCollapsed });
        }
        walk(child, hidden || isCollapsed);
      });
      if (!hidden && node.members.length) {
        node.members.slice().sort(function (a, b) {
          return App.formatMemberName(a.member).localeCompare(App.formatMemberName(b.member), 'pt');
        }).forEach(function (it) { rows.push({ type: 'member', member: it.member, sector: it.sector, depth: levels.length }); });
      }
    })(root, false);
    return { kind: 'nominal', levels: levels, levelsLabel: levelsLabel(levels), rows: rows, levelKeys: levelKeys };
  }

  // ---------------------------------------------------------------------------
  // Pop-up com os nomes por detrás de um número da matriz agregada.
  function esc(x) { return App.escapeHtml(String(x == null ? '' : x)); }
  var MAX_NAMES = 40;

  function cellTipHtml(model, rowIdx, colIdx) {
    var row = model.rows[rowIdx];
    if (!row || row.type === 'section') return '';
    var isAvg = colIdx === 'avg';
    var col = isAvg ? null : model.columns[Number(colIdx)];
    var cell = isAvg ? row.avg : row.cells[Number(colIdx)];
    if (!cell) return '';
    var isYear = model.period === 'year';
    var single = col && col.kind === 'day';
    var where = isAvg
      ? (isYear ? 'Ano ' + model.year + ' · média de ' + model.workingDays + ' dias úteis' : 'Mês · média de ' + model.workingDays + ' dias úteis')
      : (single ? D.formatDatePT(col.iso) + (col.holiday ? ' (' + col.holiday.name + ')' : '') : col.title);
    var BLOCK = { P: 'Presentes (FTE)', A: 'Ausentes (FTE)', E: 'Efetivo no Período', R: '% Presença', L: 'Dias com alerta de cobertura' };
    var head = '<div class="rt-title">' + esc(row.type === 'total' ? row.label : row.label + ' · ' + (BLOCK[row.block] || '')) + ': ' + esc(cell.text) + '</div>' +
      '<div class="rt-sub">' + esc(where) + '</div>' +
      (cell.tip ? '<div class="rt-alert">⚠ ' + esc(cell.tip) + '</div>' : '');

    if (row.block === 'L') {
      var dates = cell.alertDates || [];
      if (isAvg) dates = [];
      if (!dates.length) return head + (isAvg ? '' : '<div class="rt-foot">Sem alertas neste mês.</div>');
      return head + '<ul class="rt-list">' + dates.map(function (d) {
        return '<li><strong>' + esc(D.formatDatePT(d.iso)) + '</strong>: ' + esc(d.alerts.join('; ')) + '</li>';
      }).join('') + '</ul>';
    }

    var bucket = isAvg ? model.columns.length : Number(colIdx);
    var map = row.people ? row.people[bucket] : null;
    if (!map) return head;
    var people = Object.keys(map).map(function (k) { return map[k]; });
    var named = people.filter(function (e) { return !e.anon; });
    var anon = people.filter(function (e) { return e.anon; })[0];
    var nDays = single ? 1 : (isAvg ? model.workingDays : (col.workingDays || col.idxs.length));
    function days(v) { return D.formatNumberPT(Math.round(v * 10) / 10); }

    if (row.block === 'R') {
      var p = 0, t = 0;
      people.forEach(function (e) { p += e.p; t += e.t; });
      var absent = named.filter(function (e) { return e.a > 0; });
      return head + '<div class="rt-sub">' + (single ? 'Presentes ' + days(p) + ' de ' + t + ' pessoas.' : 'Dias-pessoa presentes: ' + days(p) + ' de ' + days(t) + '.') + '</div>' +
        (absent.length ? '<div class="rt-sub">Ausências que reduzem a presença:</div>' + listHtml(absent, 'A') : '');
    }

    var field = row.block === 'P' ? 'p' : row.block === 'A' ? 'a' : 't';
    var list = named.filter(function (e) { return e[field] > 0; });
    if (!list.length && !(anon && anon[field] > 0)) {
      return head + '<div class="rt-foot">' + (row.block === 'A' ? 'Sem ausências.' : 'Sem pessoas.') + '</div>';
    }
    return head + listHtml(list, row.block) +
      (anon && anon[field] > 0 ? '<div class="rt-foot">' + (single ? days(anon[field]) + ' (FTE) de pessoas sem nome visível no seu perfil.' : days(anon[field]) + ' dias-pessoa de pessoas sem nome visível no seu perfil.') + '</div>' : '') +
      (!single ? '<div class="rt-foot">Entre parênteses: dias ' + (row.block === 'P' ? 'presentes' : row.block === 'A' ? 'de ausência' : 'colocados') + ' em ' + nDays + ' dias úteis' + (row.block === 'E' ? '' : ' (meio-dia = 0,5)') + '.</div>' : '');

    function listHtml(arr, block) {
      var f = block === 'P' ? 'p' : block === 'A' ? 'a' : 't';
      var sorted = arr.slice().sort(function (x, y) {
        return single ? String(x.name).localeCompare(String(y.name), 'pt') : (y[f] - x[f]) || String(x.name).localeCompare(String(y.name), 'pt');
      });
      var shown = sorted.slice(0, MAX_NAMES);
      var items = shown.map(function (e) {
        var extra = '';
        if (single) {
          if (block === 'P' && e.p === 0.5) extra = e.period === 'morning' ? ' (só de tarde)' : ' (só de manhã)';
          if (block === 'A') {
            var r = Object.keys(e.reasons);
            extra = (r.length ? ' · ' + r.join(', ') : '') + (e.a === 0.5 ? (e.period === 'morning' ? ' (manhã)' : ' (tarde)') : '');
          }
        } else {
          extra = ' (' + days(e[f]) + ')';
          if (block === 'A') {
            var rs = Object.keys(e.reasons);
            if (rs.length) extra += ' · ' + rs.map(function (k) { return k + ' ' + days(e.reasons[k]); }).join(', ');
          }
        }
        return '<li>' + esc(e.name) + '<span class="rt-muted">' + esc(extra) + '</span></li>';
      }).join('');
      return '<ul class="rt-list' + (shown.length > 12 ? ' rt-cols' : '') + '">' + items + '</ul>' +
        (sorted.length > shown.length ? '<div class="rt-foot">+ ' + (sorted.length - shown.length) + ' pessoa(s)</div>' : '');
    }
  }

  // Nomes nas exportações (v2.17.0): por baixo das linhas mais finas visíveis dos blocos Presentes e
  // Ausentes, a lista das pessoas contadas no período (mês ou ano) com os dias de cada uma.
  function hasNamedPeople(model) {
    return (model.rows || []).some(function (row) {
      var map = row.people ? row.people[model.columns.length] : null;
      return map && Object.keys(map).some(function (k) { return !map[k].anon; });
    });
  }

  function namesRowIndexes(model) {
    var out = [];
    var rows = model.rows || [];
    rows.forEach(function (row, i) {
      if (row.type !== 'node' || (row.block !== 'P' && row.block !== 'A')) return;
      var next = rows[i + 1];
      var hasVisibleChild = next && next.type === 'node' && (next.depth || 0) > (row.depth || 0);
      if (!hasVisibleChild) out.push(i);
    });
    return out;
  }

  function peopleText(model, rowIdx) {
    var row = model.rows[rowIdx];
    if (!row || !row.people) return '';
    var map = row.people[model.columns.length];
    if (!map) return '';
    var f = row.block === 'P' ? 'p' : row.block === 'A' ? 'a' : 't';
    var people = Object.keys(map).map(function (k) { return map[k]; });
    var anon = people.filter(function (e) { return e.anon && e[f] > 0; })[0];
    function days(v) { return D.formatNumberPT(Math.round(v * 10) / 10); }
    var list = people.filter(function (e) { return !e.anon && e[f] > 0; }).sort(function (x, y) {
      return (y[f] - x[f]) || String(x.name).localeCompare(String(y.name), 'pt');
    }).map(function (e) {
      var t = e.name + ' (' + days(e[f]);
      if (f === 'a') {
        var rs = Object.keys(e.reasons || {});
        if (rs.length) t += ': ' + rs.map(function (k) { return k + ' ' + days(e.reasons[k]); }).join(', ');
      }
      return t + ')';
    });
    if (anon) list.push('+ ' + days(anon[f]) + ' dias-pessoa sem nome visível');
    return list.join('; ');
  }

  // Matriz anual (v2.17.1): nomes mês a mês, por baixo das linhas mais finas de Presentes e Ausentes,
  // só de quem esteve presente (ou ausente) mais de MONTH_NAMES_MIN_DAYS dias úteis nesse mês.
  var MONTH_NAMES_MIN_DAYS = 10;
  var TITLE_RE = /^(Dr\.ª|Dr\.|Prof\.ª|Prof\.|Enf\.ª|Enf\.º|Aluno\(a\))\s+/;
  // Iniciais (sem título nem partículas «de/da/do/dos/das/e»); iniciais repetidas recebem um número (AD, AD2).
  var PARTICLES = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, d: 1 };
  function initialsOf(name) {
    return String(name || '').replace(TITLE_RE, '').split(/[\s-]+/).filter(function (w) {
      return w && !PARTICLES[w.toLowerCase().replace(/[’']/g, '')];
    }).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
  }
  function initialsMap(model) {
    if (model._initials) return model._initials;
    var names = {};
    (model.rows || []).forEach(function (row) {
      (row.people || []).forEach(function (map) {
        Object.keys(map || {}).forEach(function (k) { if (!map[k].anon) names[k] = String(map[k].name || '').replace(TITLE_RE, ''); });
      });
    });
    var ids = Object.keys(names).sort(function (a, b) { return names[a].localeCompare(names[b], 'pt'); });
    var used = {}, byId = {}, legend = [];
    ids.forEach(function (id) {
      var base = initialsOf(names[id]) || '?';
      used[base] = (used[base] || 0) + 1;
      var ini = used[base] > 1 ? base + used[base] : base;
      byId[id] = ini;
      legend.push({ initials: ini, name: names[id] });
    });
    model._initials = { byId: byId, legend: legend };
    return model._initials;
  }
  // Legenda só com as iniciais que aparecem nas linhas de nomes por mês.
  function initialsLegend(model) {
    var map = initialsMap(model);
    var seen = {};
    namesRowIndexes(model).forEach(function (i) {
      namesByColumn(model, i).forEach(function (l) { l.forEach(function (x) { seen[x.replace('½', '')] = 1; }); });
    });
    return map.legend.filter(function (e) { return seen[e.initials]; });
  }

  function namesByColumn(model, rowIdx, minDays) {
    var row = model.rows[rowIdx];
    var isYear = model.period === 'year';
    var min = typeof minDays === 'number' ? minDays : (isYear ? MONTH_NAMES_MIN_DAYS : 0);
    var f = row && row.block === 'P' ? 'p' : row && row.block === 'A' ? 'a' : 't';
    return model.columns.map(function (col, ci) {
      // Fins de semana e feriados: sem escalas, toda a equipa conta como presente; não se listam nomes.
      if (!isYear && (col.weekend || col.holiday)) return [];
      var map = row && row.people ? row.people[ci] : null;
      if (!map) return [];
      var ini = initialsMap(model).byId;
      return Object.keys(map).filter(function (k) { return !map[k].anon && map[k][f] > min; })
        .map(function (k) { return (ini[k] || initialsOf(map[k].name)) + (!isYear && map[k][f] === 0.5 ? '½' : ''); })
        .sort(function (x, y) { return x.localeCompare(y, 'pt'); });
    });
  }

  // Texto com recuo para exportações (CSV/XLSX/PDF).
  function indentLabel(row) {
    var pad = '';
    for (var i = 0; i < (row.depth || 0); i++) pad += '   ';
    return pad + row.label;
  }

  App.Matrix = {
    LEVEL_KINDS: LEVEL_KINDS,
    LEVEL_LABELS: LEVEL_LABELS,
    DEFAULT_LEVELS: DEFAULT_LEVELS,
    sanitizeLevels: sanitizeLevels,
    activeLevels: activeLevels,
    levelsLabel: levelsLabel,
    groupDef: groupDef,
    alertMatch: alertMatch,
    hasNamedPeople: hasNamedPeople,
    namesRowIndexes: namesRowIndexes,
    peopleText: peopleText,
    namesByColumn: namesByColumn,
    namesRowLabel: function (model, longText) {
      return model.period === 'year'
        ? 'Iniciais (> ' + MONTH_NAMES_MIN_DAYS + (longText ? ' dias úteis no mês)' : ' d.ú.)')
        : 'Iniciais (½ = meio-dia)';
    },
    initialsOf: initialsOf,
    initialsLegend: initialsLegend,
    MONTH_NAMES_MIN_DAYS: MONTH_NAMES_MIN_DAYS,
    buildAggregated: buildAggregated,
    buildMonthlyAggregated: buildMonthlyAggregated,
    buildAnnualAggregated: buildAnnualAggregated,
    buildNominal: buildNominal,
    indentLabel: indentLabel,
    cellTipHtml: cellTipHtml
  };
})(window);
