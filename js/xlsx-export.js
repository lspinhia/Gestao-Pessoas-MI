(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var FOOTER_TEXT = (App.getCopyrightText && App.getCopyrightText()) || '© 2026 Luís Santos Pinheiro - desenvolvido com Antigravity e Claude Code';
  var THIN_BORDER = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
  };

  function createWorkbook() {
    if (!global.ExcelJS || !global.ExcelJS.Workbook) {
      throw new Error('Biblioteca ExcelJS não carregada.');
    }
    var wb = new global.ExcelJS.Workbook();
    wb.creator = 'Luís Santos Pinheiro - Gestão de Pessoas';
    wb.created = new Date();
    return wb;
  }

  async function downloadWorkbook(wb, filename) {
    var buffer = await wb.xlsx.writeBuffer();
    var blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  function areaOf(sectorId) {
    return App.getSectorAreaLabel ? App.getSectorAreaLabel(sectorId) : '';
  }

  function hexArgb(hex) {
    return 'FF' + String(hex || '#475569').replace('#', '').toUpperCase();
  }

  function setupSheetHeader(ws, title, subtitle, colCount) {
    var lastCol = Math.max(2, colCount);
    ws.addRow([title]);
    ws.mergeCells(1, 1, 1, lastCol);
    var r1 = ws.getRow(1);
    r1.height = 26;
    r1.getCell(1).font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    r1.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    r1.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    ws.addRow([subtitle]);
    ws.mergeCells(2, 1, 2, lastCol);
    var r2 = ws.getRow(2);
    r2.height = 18;
    r2.getCell(1).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
    r2.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    r2.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    ws.addRow([]);
  }

  function styleHeaderRow(ws, rowNumber) {
    var row = ws.getRow(rowNumber);
    row.height = 22;
    row.eachCell(function (cell) {
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = THIN_BORDER;
    });
  }

  function styleDataRow(row, zebra, numCols) {
    numCols = numCols || [];
    row.height = 19;
    row.eachCell({ includeEmpty: true }, function (cell, colNumber) {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      if (zebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: numCols.indexOf(colNumber) >= 0 ? 'right' : 'left',
        wrapText: false
      };
    });
  }

  function addFooterRow(ws, colCount) {
    ws.addRow([]);
    var fRow = ws.addRow([FOOTER_TEXT + '  |  Gerado em ' + D.formatDatePT(D.todayISO())]);
    ws.mergeCells(fRow.number, 1, fRow.number, Math.max(2, colCount));
    fRow.getCell(1).font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF64748B' } };
  }

  function autoFitColumns(ws, minWidth, maxWidth) {
    minWidth = minWidth || 10;
    maxWidth = maxWidth || 38;
    ws.columns.forEach(function (col) {
      var best = minWidth;
      col.eachCell({ includeEmpty: false }, function (cell) {
        if (cell.row <= 2) return;
        var val = cell.value === null || cell.value === undefined ? '' : String(cell.value);
        var len = val.split('\n')[0].length + 3;
        if (len > best) best = len;
      });
      col.width = Math.min(maxWidth, best);
    });
  }

  // 1. XLSX Lista de Ausências
  async function exportListXLSX(records, filtersSummary, info) {
    var wb = createWorkbook();
    var ws = wb.addWorksheet(info.internships ? 'Estágios' : 'Ausências', { views: [{ state: 'frozen', ySplit: 4 }] });
    var headers = ['Início', 'Fim', 'Pessoa', 'Enfermaria', 'Área', 'Categoria', info.internships ? 'Estágio' : 'Razão', info.internships ? 'Local' : 'Período', 'Dias Úteis', 'Estado', 'Observações'];
    setupSheetHeader(ws, info.title, filtersSummary || 'Todos os registos filtrados', headers.length);

    ws.addRow(headers);
    styleHeaderRow(ws, 4);

    var totalDays = 0;
    records.forEach(function (it, idx) {
      totalDays += it.calc.workingDays;
      var pMeta = App.CONFIG.PERIODS[it.absence.period] || App.CONFIG.PERIODS.full;
      var sMeta = App.absenceStatus(it.absence);
      var rMeta = App.getReasonMeta(it.absence.reason);

      var row = ws.addRow([
        D.formatDatePT(it.absence.startDate),
        D.formatDatePT(it.absence.endDate),
        App.formatMemberName(it.member),
        it.member.sector,
        areaOf(it.member.sector),
        it.member.category,
        info.internships ? it.internship.title : rMeta.label,
        info.internships ? it.internship.location : pMeta.label,
        it.calc.workingDays,
        sMeta.label + App.overMark(it.absence, null, ' (excede o saldo)'),
        it.absence.notes || ''
      ]);
      styleDataRow(row, idx % 2 === 1, [9]);
      row.getCell(10).numFmt = '0.0';
      row.getCell(7).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hexArgb(rMeta.bg) } };
      row.getCell(7).font = { name: 'Calibri', size: 10, bold: true, color: { argb: hexArgb(rMeta.text) } };
      var statusColors = {
        aprovada: { bg: 'FFDCFCE7', fg: 'FF166534' },
        pendente: { bg: 'FFFEF3C7', fg: 'FF92400E' },
        rejeitada: { bg: 'FFFEE2E2', fg: 'FF991B1B' }
      }[it.absence.status] || { bg: 'FFF1F5F9', fg: 'FF334155' };
      row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusColors.bg } };
      row.getCell(10).font = { name: 'Calibri', size: 10, bold: true, color: { argb: statusColors.fg } };
    });

    var totRow = ws.addRow(['TOTAL', records.length + ' registo(s)', '', '', '', '', '', '', totalDays, '', '']);
    totRow.eachCell({ includeEmpty: true }, function (c, colN) {
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      c.border = THIN_BORDER;
      if (colN === 9) { c.alignment = { horizontal: 'right', vertical: 'middle' }; c.numFmt = '0.0'; }
    });

    ws.autoFilter = { from: 'A4', to: 'K4' };
    autoFitColumns(ws, 11, 36);
    addFooterRow(ws, headers.length);
    await downloadWorkbook(wb, info.file + '_' + D.todayISO() + '.xlsx');
  }

  // Folha de uma matriz agregada (modelo de App.Matrix), como está no ecrã.
  function writeAggModelSheet(wb, sheetName, title, subtitle, model) {
    var cols = model.columns;
    var nCols = cols.length;
    var isYear = model.period === 'year';
    var ws = wb.addWorksheet(sheetName, { views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }] });
    var headers = [model.levelsLabel + ' / Indicador'].concat(cols.map(function (col) {
      return isYear ? col.label + (col.sub ? ' (' + col.sub + ')' : '') : col.label + ' (' + col.sub + ')';
    })).concat([model.avgLabel]);
    setupSheetHeader(ws, title, subtitle, headers.length);
    ws.addRow(headers);
    styleHeaderRow(ws, 4);
    cols.forEach(function (col, idx) {
      var hCell = ws.getRow(4).getCell(idx + 2);
      if (col.holiday) hCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB45309' } };
      else if (col.weekend) hCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF475569' } };
      else if (col.status === 'future' || col.status === 'current') hCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF64748B' } };
    });

    var namesAt = model.withNames ? App.Matrix.namesRowIndexes(model) : [];
    model.rows.forEach(function (row, rowI) {
      if (row.type === 'section') {
        var rs = ws.addRow([row.label]);
        ws.mergeCells(rs.number, 1, rs.number, headers.length);
        rs.height = 19;
        rs.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
        rs.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        rs.getCell(1).border = THIN_BORDER;
        return;
      }
      var label = row.type === 'node' ? App.Matrix.indentLabel(row) + (row.collapsible && row.collapsed ? ' (+)' : '') : row.label;
      var isPct = row.fmt === 'pct';
      var vals = row.cells.map(function (c) { return c.v === null ? '' : (isPct ? c.v / 100 : c.v); });
      var avgVal = row.avg.v === null ? '' : (isPct ? row.avg.v / 100 : row.avg.v);
      var r = ws.addRow([label].concat(vals).concat([avgVal]));
      var bold = row.type === 'total' || row.depth === 0;
      r.height = 19;
      r.eachCell({ includeEmpty: true }, function (cell, colN) {
        cell.border = THIN_BORDER;
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' }, bold: bold || colN === headers.length };
        cell.alignment = { vertical: 'middle', horizontal: colN === 1 ? 'left' : 'center' };
        if (colN > 1) cell.numFmt = row.block === 'L' ? '0' : isPct ? '0%' : (row.fmt === 'int' && !isYear && colN <= nCols + 1 ? '0' : '0.0');
        if (row.type === 'total') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        if (colN >= 2 && colN <= nCols + 1) {
          var col = cols[colN - 2];
          var c = row.cells[colN - 2];
          if (col.holiday) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          else if (col.weekend) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
          else if (col.status === 'future' || col.status === 'current') cell.font = { name: 'Calibri', size: 10, italic: true, bold: bold, color: { argb: 'FF475569' } };
          if (c.alert === 'red') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
          } else if (c.alert === 'amber') {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF92400E' } };
          }
          if (c.tip) cell.note = c.tip;
        }
      });
      if (namesAt.indexOf(rowI) >= 0) {
        var perMonth = App.Matrix.namesByColumn(model, rowI);
        if (perMonth.some(function (l) { return l.length; })) {
          var rm = ws.addRow([App.Matrix.indentLabel({ depth: (row.depth || 0) + 1, label: App.Matrix.namesRowLabel(model, true) })]
            .concat(perMonth.map(function (l) { return l.join('\n'); })).concat(['']));
          var maxN = Math.max.apply(null, perMonth.map(function (l) { return l.length; }));
          rm.height = Math.max(16, 13 * maxN + 4);
          rm.eachCell({ includeEmpty: true }, function (cell) {
            cell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } };
            cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
            cell.border = THIN_BORDER;
          });
        }
      } else if (namesAt.indexOf(rowI) >= 0) {
        var txt = App.Matrix.peopleText(model, rowI);
        if (txt) {
          var rn = ws.addRow([App.Matrix.indentLabel({ depth: (row.depth || 0) + 1, label: 'Pessoas: ' + txt })]);
          ws.mergeCells(rn.number, 1, rn.number, headers.length);
          var approxCharsPerLine = isYear ? 190 : 230;
          rn.height = Math.max(16, 13 * Math.ceil(txt.length / approxCharsPerLine) + 4);
          rn.getCell(1).font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } };
          rn.getCell(1).alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
          rn.getCell(1).border = THIN_BORDER;
        }
      }
    });

    ws.getColumn(1).width = 42;
    for (var colI = 2; colI <= nCols + 1; colI++) ws.getColumn(colI).width = isYear ? (model.withNames ? 13 : 11) : (model.withNames ? 8 : 6.5);
    ws.getColumn(nCols + 2).width = 14;
    addFooterRow(ws, headers.length);
    return ws;
  }

  // 2. XLSX Mensal Resumo
  async function exportMonthlySummaryXLSX(summaryData, filtersSummary, options) {
    var wb = createWorkbook();
    var monthLabel = D.MONTH_NAMES[summaryData.month] + ' ' + summaryData.year;
    var numDays = summaryData.days.length;
    var aggModel = (options && options.aggModel) || App.Matrix.buildMonthlyAggregated(summaryData, {});
    var ws = writeAggModelSheet(wb, 'Resumo Mensal', 'Matriz Mensal Agregada - ' + monthLabel,
      (filtersSummary ? filtersSummary + '  |  ' : '') + 'Agregação: ' + aggModel.levelsLabel + '  |  FTE, ' + (aggModel.withNames ? 'com nomes' : 'sem nomes') + '  |  Média: ' + aggModel.workingDays + ' dias úteis', aggModel);

    // Segunda aba: Matriz Mensal por Pessoa (grupos encaixados, como no ecrã)
    var mpOpts = options || {};
    var mpMembers = numDays > 0
      ? App.Store.filterMembers(mpOpts.filters, { start: summaryData.days[0], end: summaryData.days[numDays - 1] })
      : [];
    var mpModel = mpOpts.nominalModel || App.Matrix.buildNominal({
      members: mpMembers,
      levels: mpOpts.levels,
      collapsed: mpOpts.collapsed,
      sectorOf: function (m) { return App.Store.getMemberMainSector(m, summaryData.days[0], summaryData.days[numDays - 1], mpOpts.filters); }
    });
    if (mpModel.rows.length > 0) {
      var wsP = wb.addWorksheet('Matriz por Pessoa', { views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }] });
      var mpHeaders = ['Pessoa (Sector / Cat.)'].concat(summaryData.days.map(function (iso, idx) {
        return (idx + 1) + ' (' + D.WEEKDAYS_MON_SHORT[D.weekdayMon0(iso)].slice(0, 1) + ')';
      }));
      var groupSubTitle = 'Agrupamento: ' + mpModel.levelsLabel;
      setupSheetHeader(wsP, 'Matriz Mensal por Pessoa - ' + monthLabel, (filtersSummary ? filtersSummary + '  |  ' : '') + groupSubTitle, mpHeaders.length);
      wsP.addRow(mpHeaders);
      styleHeaderRow(wsP, 4);

      summaryData.snapshots.forEach(function (sn, idx) {
        var hCell = wsP.getRow(4).getCell(idx + 2);
        if (sn.holiday) hCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB45309' } };
        else if (sn.isWeekend) hCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF475569' } };
      });

      var absByMemberDay = {};
      summaryData.days.forEach(function (iso) {
        var dayAbs = App.Store.getAbsencesOnDay(iso, {
          includePending: mpOpts.includePending !== false,
          reason: mpOpts.reason || 'ALL'
        });
        dayAbs.forEach(function (ab) {
          var key = ab.memberId + '|' + iso;
          if (!absByMemberDay[key]) absByMemberDay[key] = [];
          absByMemberDay[key].push(ab);
        });
      });

      function addMpBanner(label, isSub) {
        var r = wsP.addRow([label]);
        wsP.mergeCells(r.number, 1, r.number, mpHeaders.length);
        r.height = 18;
        r.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: isSub ? 'FF334155' : 'FF1E293B' } };
        r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isSub ? 'FFF1F5F9' : 'FFE2E8F0' } };
        r.getCell(1).border = THIN_BORDER;
      }

      mpModel.rows.forEach(function (row) {
        if (row.type === 'group') {
          addMpBanner(App.Matrix.indentLabel(row) + ' (' + row.count + ')' + (row.collapsed ? ' (+)' : ''), row.depth > 0);
          return;
        }
        var m = row.member;
        var rowLabel = App.formatMemberName(m) + ' (' + row.sector + ' · ' + App.getCategoryMeta(m.category).short + ')';
        var rowVals = [rowLabel];
        var cellStyles = [null];

        summaryData.days.forEach(function (iso) {
          if (!App.Store.isMemberActiveOnDate(m, iso)) {
            rowVals.push('—');
            cellStyles.push({ outside: true });
            return;
          }
          var mAbs = absByMemberDay[m.id + '|' + iso] || [];
          if (mAbs.length > 0) {
            var ab = mAbs[0];
            var rMeta = App.getReasonMeta(ab.reason);
            var pMeta = App.CONFIG.PERIODS[ab.period] || App.CONFIG.PERIODS.full;
            var txt = (ab.status === 'pendente' ? '(P)' : (pMeta.short || rMeta.label.slice(0, 1).toUpperCase())) + App.overMark(ab, iso, '!');
            rowVals.push(txt);
            cellStyles.push({ bg: hexArgb(rMeta.bg), fg: hexArgb(rMeta.text) });
          } else {
            rowVals.push('');
            cellStyles.push(null);
          }
        });

        var mr = wsP.addRow(rowVals);
        mr.height = 18;
        mr.eachCell({ includeEmpty: true }, function (cell, colN) {
          cell.border = THIN_BORDER;
          cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' }, bold: colN === 1 };
          cell.alignment = { vertical: 'middle', horizontal: colN === 1 ? 'left' : 'center' };
          if (colN >= 2 && colN <= numDays + 1) {
            var st = cellStyles[colN - 1];
            var sn = summaryData.snapshots[colN - 2];
            if (st && st.outside) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
              cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF94A3B8' } };
            } else if (st && st.bg) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.bg } };
              cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: st.fg } };
            } else if (sn && sn.holiday) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
            } else if (sn && sn.isWeekend) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
          }
        });
      });

      wsP.getColumn(1).width = 34;
      for (var colP = 2; colP <= numDays + 1; colP++) wsP.getColumn(colP).width = 5.5;
      addFooterRow(wsP, mpHeaders.length);
    }

    // Aba seguinte: Alertas e Feriados do Mês
    var ws2 = wb.addWorksheet('Alertas e Feriados');
    setupSheetHeader(ws2, 'Alertas de Cobertura e Feriados - ' + monthLabel, filtersSummary || '', 5);
    ws2.addRow(['Tipo', 'Data', 'Sector', 'Regra / Feriado', 'Detalhe']);
    styleHeaderRow(ws2, 4);
    var rowCount2 = 0;
    summaryData.snapshots.forEach(function (sn, idx) {
      var iso = summaryData.days[idx];
      if (sn.holiday) {
        var rh = ws2.addRow(['Feriado', D.formatDatePT(iso), 'Todos', sn.holiday.name, sn.holiday.type === 'nacional' ? 'Nacional PT' : 'Municipal']);
        styleDataRow(rh, rowCount2++ % 2 === 1, []);
      }
      sn.coverageAlerts.forEach(function (al) {
        var ra = ws2.addRow(['Alerta Cobertura', D.formatDatePT(iso), al.sector, al.category === 'TOTAL' ? 'Total do Sector' : al.category, 'Presentes: ' + D.formatNumberPT(al.actualPresent) + ' / Mínimo: ' + al.minPresent]);
        styleDataRow(ra, rowCount2++ % 2 === 1, []);
        ra.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        ra.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
      });
    });
    autoFitColumns(ws2, 14, 42);
    addFooterRow(ws2, 5);

    // Exportação de apenas uma das matrizes (abas «Matriz Mensal Nominal» / «Matriz Mensal Agregada»).
    var parts = (options && options.parts) || {};
    var fileBase = 'resumo_mensal_';
    if (parts.aggregated === false) {
      wb.removeWorksheet(ws.id);
      wb.removeWorksheet(ws2.id);
      fileBase = 'matriz_nominal_';
    }
    if (parts.nominal === false) {
      var wsNom = wb.getWorksheet('Matriz por Pessoa');
      if (wsNom) wb.removeWorksheet(wsNom.id);
      fileBase = 'matriz_agregada_';
    }
    if (aggModel.withNames) addInitialsLegendSheet(wb, aggModel);
    await downloadWorkbook(wb, fileBase + summaryData.year + '_' + D.pad2(summaryData.month + 1) + '.xlsx');
  }

  // XLSX da Matriz Anual Agregada
  async function exportAnnualAggregatedXLSX(model, filtersSummary) {
    var wb = createWorkbook();
    writeAggModelSheet(wb, 'Matriz Anual ' + model.year, 'Matriz Anual Agregada - ' + model.year,
      (filtersSummary ? filtersSummary + '  |  ' : '') + 'Agregação: ' + model.levelsLabel + '  |  Média dos dias úteis de cada mês (FTE)  |  Média anual: ' + model.workingDays + ' dias úteis', model);
    addInitialsLegendSheet(wb, model);
    await downloadWorkbook(wb, 'matriz_anual_agregada_' + model.year + '.xlsx');
  }

  function addInitialsLegendSheet(wb, model) {
    var legend = model && model.withNames ? App.Matrix.initialsLegend(model) : [];
    if (legend.length) {
      var wl = wb.addWorksheet('Legenda das iniciais');
      setupSheetHeader(wl, 'Legenda das iniciais', model.period === 'year'
        ? 'Pessoas presentes (ou ausentes) mais de ' + App.Matrix.MONTH_NAMES_MIN_DAYS + ' dias úteis no mês'
        : 'Pessoas presentes (ou ausentes) em cada dia; ½ = meio-dia', 2);
      wl.addRow(['Iniciais', 'Nome']);
      styleHeaderRow(wl, 4);
      legend.forEach(function (e) { var r = wl.addRow([e.initials, e.name]); r.getCell(1).font = { name: 'Calibri', size: 10, bold: true }; });
      wl.getColumn(1).width = 12;
      wl.getColumn(2).width = 40;
    }
  }

  // 3. XLSX Análises Multi-aba
  async function exportAnalyticsXLSX(analyticsData, filtersSummary) {
    var wb = createWorkbook();
    var periodTxt = D.formatDatePT(analyticsData.startDate) + ' a ' + D.formatDatePT(analyticsData.endDate);
    var reasons = App.CONFIG.ABSENCE_REASONS;

    // Aba 1: Resumo
    var ws1 = wb.addWorksheet('Resumo');
    setupSheetHeader(ws1, 'Resumo Analítico (' + periodTxt + ')', filtersSummary || '', 3);
    ws1.addRow(['Indicador', 'Valor', 'Notas']);
    styleHeaderRow(ws1, 4);
    [
      ['Taxa Média de Presença', analyticsData.avgPresenceRate / 100, '0.0%'],
      ['Dias Úteis de Ausência', analyticsData.totalWorkingAbsences, '0.0'],
      ['Dias Calendário de Ausência', analyticsData.totalCalendarAbsences, '0.0'],
      ['Membros Considerados', analyticsData.membersCount, '0'],
      ['Dias Úteis no Período', analyticsData.workingDaysCount, '0'],
      ['Dias com Alerta Cobertura', analyticsData.alertDaysList.length, '0'],
      ['Pedidos Pendentes', analyticsData.pendingCount, '0']
    ].forEach(function (it, idx) {
      var r = ws1.addRow([it[0], it[1], '']);
      styleDataRow(r, idx % 2 === 1, [2]);
      r.getCell(2).numFmt = it[2];
    });
    autoFitColumns(ws1, 16, 40);
    addFooterRow(ws1, 3);

    // Aba 2: Por Sector
    var ws2 = wb.addWorksheet('Por Sector', { views: [{ state: 'frozen', ySplit: 4 }] });
    var h2 = ['Enfermaria', 'Área', 'Membros', 'Dias Úteis Ausência', 'Média/Pessoa', 'Presença (%)', 'Dias Alerta'].concat(reasons.map(function (r) { return r.label; }));
    setupSheetHeader(ws2, 'Análise por Sector (' + periodTxt + ')', filtersSummary || '', h2.length);
    ws2.addRow(h2);
    styleHeaderRow(ws2, 4);
    analyticsData.bySector.forEach(function (s, idx) {
      var vals = [s.sector, areaOf(s.sector), s.membersCount, s.workingDays, s.avgPerPerson, s.presenceRate / 100, s.alertDays]
        .concat(reasons.map(function (r) { return s.reasons[r.id] || 0; }));
      var r = ws2.addRow(vals);
      styleDataRow(r, idx % 2 === 1, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
      r.getCell(6).numFmt = '0.0%';
    });
    ws2.autoFilter = { from: 'A4', to: String.fromCharCode(64 + h2.length) + '4' };
    autoFitColumns(ws2, 12, 30);
    addFooterRow(ws2, h2.length);

    // Aba 3: Por Categoria
    var ws3 = wb.addWorksheet('Por Categoria', { views: [{ state: 'frozen', ySplit: 4 }] });
    var h3 = ['Categoria', 'Membros', 'Dias Úteis Ausência', 'Média/Pessoa', 'Presença (%)'].concat(reasons.map(function (r) { return r.label; }));
    setupSheetHeader(ws3, 'Análise por Categoria (' + periodTxt + ')', filtersSummary || '', h3.length);
    ws3.addRow(h3);
    styleHeaderRow(ws3, 4);
    analyticsData.byCategory.forEach(function (c, idx) {
      var vals = [c.category, c.membersCount, c.workingDays, c.avgPerPerson, c.presenceRate / 100]
        .concat(reasons.map(function (r) { return c.reasons[r.id] || 0; }));
      var r = ws3.addRow(vals);
      styleDataRow(r, idx % 2 === 1, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      r.getCell(5).numFmt = '0.0%';
    });
    autoFitColumns(ws3, 12, 32);
    addFooterRow(ws3, h3.length);

    // Aba 4: Por Pessoa e Férias
    var ws4 = wb.addWorksheet('Por Pessoa e Férias', { views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }] });
    var h4 = ['Pessoa', 'Sector', 'Categoria', 'Dias Úteis Ausência', 'Presença (%)', 'Férias Plafond', 'Férias Gozadas', 'Férias Pendentes', 'Férias Disponíveis'].concat(reasons.map(function (r) { return r.label; }));
    setupSheetHeader(ws4, 'Análise Individual e Plafond de Férias (' + periodTxt + ')', filtersSummary || '', h4.length);
    ws4.addRow(h4);
    styleHeaderRow(ws4, 4);
    analyticsData.byPerson.forEach(function (p, idx) {
      var vals = [
        App.formatMemberName(p.member),
        p.member.sector,
        p.member.category,
        p.workingDays,
        p.presenceRate / 100,
        p.vacation.quota,
        p.vacation.usedDays,
        p.vacation.pendingDays,
        p.vacation.remainingDays
      ].concat(reasons.map(function (r) { return p.reasons[r.id] || 0; }));
      var r = ws4.addRow(vals);
      styleDataRow(r, idx % 2 === 1, [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
      r.getCell(5).numFmt = '0.0%';
    });
    autoFitColumns(ws4, 12, 32);
    addFooterRow(ws4, h4.length);

    // Aba 5: Dias Críticos
    var ws5 = wb.addWorksheet('Dias Críticos');
    setupSheetHeader(ws5, 'Dias Críticos de Cobertura (' + periodTxt + ')', filtersSummary || '', 5);
    ws5.addRow(['Dia', 'Sector', 'Categoria / Regra', 'Presentes (FTE)', 'Mínimo Exigido']);
    styleHeaderRow(ws5, 4);
    var cIdx = 0;
    analyticsData.alertDaysList.forEach(function (item) {
      item.alerts.forEach(function (al) {
        var r = ws5.addRow([D.formatDatePT(item.date), al.sector, al.category === 'TOTAL' ? 'Total do Sector' : al.category, al.actualPresent, al.minPresent]);
        styleDataRow(r, cIdx++ % 2 === 1, [4, 5]);
      });
    });
    autoFitColumns(ws5, 14, 34);
    addFooterRow(ws5, 5);

    await downloadWorkbook(wb, 'analises_equipa_' + analyticsData.startDate + '_a_' + analyticsData.endDate + '.xlsx');
  }

  // 4. XLSX Lista da Equipa
  async function exportTeamXLSX(members, filtersSummary, year) {
    var wb = createWorkbook();
    var ws = wb.addWorksheet('Equipa', { views: [{ state: 'frozen', ySplit: 4 }] });
    var headers = ['Título', 'Nome Completo', 'Email', 'Enfermaria', 'Área', 'Categoria', 'Nº Mecanográfico', 'Nº OM', 'Faculdade Origem', 'Ano Curricular', 'Nº Aluno', 'Especialidade', 'Função', 'Permanência Início', 'Permanência Fim', 'Plafond Férias', 'Gozadas (' + year + ')', 'Disponíveis (' + year + ')', 'Estado'];

    setupSheetHeader(ws, 'Lista da Equipa (' + members.length + ' membros)', filtersSummary || 'Todos os membros', headers.length);
    ws.addRow(headers);
    styleHeaderRow(ws, 4);

    members.forEach(function (m, idx) {
      var roleMeta = App.CONFIG.ROLES[m.role] || App.CONFIG.ROLES.membro;
      var vac = App.Store.getMemberVacationBalance(m.id, year);
      var isMed = App.isMedicalCategory(m.category);
      var isStu = App.isStudentCategory(m.category);
      var row = ws.addRow([
        m.title || '',
        App.formatMemberName(m),
        m.email || '',
        m.sector,
        areaOf(m.sector),
        m.category,
        isMed ? (m.mecanografico || '') : '',
        isMed ? (m.omNumber || '') : '',
        isStu ? (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) : '',
        isStu ? (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR) : '',
        isStu ? (m.studentNumber || '') : '',
        m.specialty || App.CONFIG.DEFAULT_SPECIALTY,
        roleMeta.label,
        m.stayStartDate ? D.formatDatePT(m.stayStartDate) : 'Permanente',
        m.stayEndDate ? D.formatDatePT(m.stayEndDate) : 'Permanente',
        vac.quota,
        vac.usedDays,
        vac.remainingDays,
        m.active === false ? 'Inativo' : 'Ativo'
      ]);
      styleDataRow(row, idx % 2 === 1, [16, 17, 18]);
      row.getCell(17).numFmt = '0.0';
      row.getCell(19).numFmt = '0.0';
      if (roleMeta.bg && roleMeta.color) {
        row.getCell(13).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hexArgb(roleMeta.bg) } };
        row.getCell(13).font = { name: 'Calibri', size: 10, bold: true, color: { argb: hexArgb(roleMeta.color) } };
      }
      var isAct = m.active !== false;
      row.getCell(19).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isAct ? 'FFDCFCE7' : 'FFFEE2E2' } };
      row.getCell(19).font = { name: 'Calibri', size: 10, bold: true, color: { argb: isAct ? 'FF166534' : 'FF991B1B' } };
    });

    ws.autoFilter = { from: 'A4', to: 'S4' };
    autoFitColumns(ws, 11, 34);
    addFooterRow(ws, headers.length);
    await downloadWorkbook(wb, 'equipa_' + D.todayISO() + '.xlsx');
  }

  function normalizeTextKey(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function readCellRaw(cell) {
    if (!cell) return '';
    var v = cell.value;
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v;
    if (typeof v === 'object') {
      if (v.result !== undefined) return v.result;
      if (v.text !== undefined) return v.text;
      if (Array.isArray(v.richText)) {
        return v.richText.map(function (p) { return p.text || ''; }).join('');
      }
    }
    return v;
  }

  function parseFlexibleDate(val) {
    if (val === null || val === undefined || val === '') return { ok: true, value: null };
    if (val instanceof Date && !isNaN(val.getTime())) {
      var y = val.getUTCFullYear();
      var m = val.getUTCMonth() + 1;
      var d = val.getUTCDate();
      return { ok: true, value: y + '-' + D.pad2(m) + '-' + D.pad2(d) };
    }
    var s = String(val).trim();
    if (!s || normalizeTextKey(s) === 'permanente' || s === '—' || s === '-') {
      return { ok: true, value: null };
    }
    var isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (isoMatch) {
      var iy = Number(isoMatch[1]);
      var im = Number(isoMatch[2]);
      var id = Number(isoMatch[3]);
      var dtIso = new Date(Date.UTC(iy, im - 1, id));
      if (dtIso.getUTCFullYear() === iy && dtIso.getUTCMonth() + 1 === im && dtIso.getUTCDate() === id) {
        return { ok: true, value: iy + '-' + D.pad2(im) + '-' + D.pad2(id) };
      }
      return { ok: false, error: 'Data inválida (' + s + ')' };
    }
    var ptMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (ptMatch) {
      var pd = Number(ptMatch[1]);
      var pm = Number(ptMatch[2]);
      var py = Number(ptMatch[3]);
      var dtPt = new Date(Date.UTC(py, pm - 1, pd));
      if (dtPt.getUTCFullYear() === py && dtPt.getUTCMonth() + 1 === pm && dtPt.getUTCDate() === pd) {
        return { ok: true, value: py + '-' + D.pad2(pm) + '-' + D.pad2(pd) };
      }
      return { ok: false, error: 'Data inválida (' + s + ')' };
    }
    return { ok: false, error: 'Formato de data inválido (' + s + '). Use AAAA-MM-DD ou DD/MM/AAAA.' };
  }

  function buildTeamTemplateWorkbook() {
    var wb = createWorkbook();
    var ws = wb.addWorksheet('Equipa', { views: [{ state: 'frozen', ySplit: 1 }] });
    var wsInfo = wb.addWorksheet('Instruções');
    var wsLists = wb.addWorksheet('Listas', { state: 'hidden' });

    var titles = App.CONFIG.TITLES.filter(Boolean);
    var sectors = App.CONFIG.SECTORS.map(function (s) { return s.id; });
    var categories = App.CONFIG.CATEGORIES.map(function (c) { return c.id; });
    var specialties = App.CONFIG.MEDICAL_SPECIALTIES.slice();
    var roles = Object.keys(App.CONFIG.ROLES).map(function (k) { return App.CONFIG.ROLES[k].label; });
    var states = ['Ativo', 'Inativo'];

    wsLists.getRow(1).values = ['Titulos', 'Sectores', 'Categorias', 'Especialidades', 'Perfis', 'Estados'];
    var maxLen = Math.max(titles.length, sectors.length, categories.length, specialties.length, roles.length, states.length);
    for (var i = 0; i < maxLen; i++) {
      wsLists.getRow(i + 2).values = [
        titles[i] || null,
        sectors[i] || null,
        categories[i] || null,
        specialties[i] || null,
        roles[i] || null,
        states[i] || null
      ];
    }

    var headers = [
      'Título',
      'Nome',
      'Email',
      'Sector',
      'Categoria',
      'Especialidade',
      'Perfil',
      'Permanência Início',
      'Permanência Fim',
      'Plafond Férias',
      'Estado',
      'Data Início Internato',
      'Orientador',
      'Serviço / Hospital Origem',
      'Notas Formação',
      'Nº Mecanográfico',
      'Nº OM',
      'Faculdade Origem',
      'Nº Aluno',
      'Ano Curricular'
    ];
    ws.addRow(headers);
    styleHeaderRow(ws, 1);

    var widths = [14, 30, 32, 16, 30, 34, 20, 20, 20, 16, 12, 22, 28, 30, 34, 18, 14, 22, 16, 18];
    widths.forEach(function (w, idx) {
      ws.getColumn(idx + 1).width = w;
    });
    ws.getColumn(8).numFmt = 'dd/mm/yyyy';
    ws.getColumn(9).numFmt = 'dd/mm/yyyy';
    ws.getColumn(10).numFmt = '0.0';
    ws.getColumn(12).numFmt = 'dd/mm/yyyy';

    var listValidations = [
      { col: 1, formula: 'Listas!$A$2:$A$' + (titles.length + 1) },
      { col: 4, formula: 'Listas!$B$2:$B$' + (sectors.length + 1) },
      { col: 5, formula: 'Listas!$C$2:$C$' + (categories.length + 1) },
      { col: 6, formula: 'Listas!$D$2:$D$' + (specialties.length + 1) },
      { col: 7, formula: 'Listas!$E$2:$E$' + (roles.length + 1) },
      { col: 11, formula: 'Listas!$F$2:$F$' + (states.length + 1) }
    ];

    for (var r = 2; r <= 200; r++) {
      listValidations.forEach(function (v) {
        ws.getCell(r, v.col).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [v.formula],
          showErrorMessage: true,
          errorTitle: 'Valor inválido',
          error: 'Selecione um valor da lista.'
        };
      });
    }

    // Aba Instruções
    setupSheetHeader(
      wsInfo,
      'Modelo de Importação da Equipa — Gestão de Pessoas',
      'Preencha a folha "Equipa" a partir da linha 2 e importe o ficheiro na aba Equipa -> Importar XLSX.',
      4
    );
    wsInfo.addRow(['Coluna', 'Obrigatório', 'Valores / Formato Aceite', 'Observações']);
    styleHeaderRow(wsInfo, 4);

    var guideRows = [
      ['Título', 'Não', titles.join(', '), 'Opcional — deixar em branco para sem título'],
      ['Nome', 'Sim', 'Texto (ex.: João Silva)', 'Não precisa repetir o título no nome'],
      ['Email', 'Recomendado', 'email@dominio.pt', 'Necessário para login na Cloud e deteção de atualizações'],
      ['Sector', 'Sim', sectors.join(', '), 'Enfermaria (lista suspensa disponível na coluna). A área é deduzida da enfermaria. Internos: pode ficar vazio (só Administradores) e entram como «Por atribuir».'],
      ['Categoria', 'Sim', categories.join(', '), 'Também aceita siglas: Esp., IFE, IFG, Aluno'],
      ['Especialidade', 'Não', 'Ex.: Medicina Interna', 'Predefinição: ' + App.CONFIG.DEFAULT_SPECIALTY],
      ['Perfil', 'Não', roles.join(', '), 'Predefinição: Membro Clássico (Alunos: Sem Acesso)'],
      ['Permanência Início', 'Não', 'DD/MM/AAAA (ou AAAA-MM-DD)', 'Deixar vazio se elemento permanente'],
      ['Permanência Fim', 'Não', 'DD/MM/AAAA (ou AAAA-MM-DD)', 'Deixar vazio se elemento permanente'],
      ['Plafond Férias', 'Não', 'Número (ex.: 22 ou 22,5)', 'Predefinição: 22 (Alunos: 0)'],
      ['Estado', 'Não', 'Ativo ou Inativo', 'Predefinição: Ativo'],
      ['Data Início Internato', 'Não', 'DD/MM/AAAA (ou AAAA-MM-DD)', 'Aplicável a Internos (IFE / IFG); deixar vazio nos restantes'],
      ['Orientador', 'Não', 'Nome ou email de Especialista / IFE', 'Internos: Especialista; Alunos: Especialista ou IFE'],
      ['Serviço / Hospital Origem', 'Não', 'Texto (ex.: ULS Santa Maria)', 'Aplicável a internos externos ou em mobilidade'],
      ['Notas Formação', 'Não', 'Texto livre', 'Objetivos formativos ou observações'],
      ['Nº Mecanográfico', 'Não', 'Texto / número (ex.: 12345)', 'Aplicável a Especialista, IFE e IFG'],
      ['Nº OM', 'Não', 'Texto / número (ex.: 54321)', 'Aplicável a Especialista, IFE e IFG (Ordem dos Médicos)'],
      ['Faculdade Origem', 'Não', 'Texto (ex.: FMUL, NMS|FCM, FMUP)', 'Aplicável à categoria Aluno (predefinição: FMUL)'],
      ['Nº Aluno', 'Não', 'Texto / número (ex.: 20261234)', 'Aplicável à categoria Aluno'],
      ['Ano Curricular', 'Não', 'Texto (ex.: 6.º Ano)', 'Aplicável à categoria Aluno (predefinição: 6.º Ano)']
    ];
    guideRows.forEach(function (gr, idx) {
      var row = wsInfo.addRow(gr);
      styleDataRow(row, idx % 2 === 1, []);
    });

    wsInfo.addRow([]);
    var noteRow = wsInfo.addRow(['Nota: Se reimportar um ficheiro com emails (ou nomes sem email) já existentes na app, os dados desses membros serão atualizados sem criar duplicados. As células vazias de email, sector, orientador, origem, notas e números não apagam o que já está na ficha.']);
    wsInfo.mergeCells(noteRow.number, 1, noteRow.number, 4);
    noteRow.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F766E' } };

    wsInfo.addRow([]);
    var exTitle = wsInfo.addRow(['Exemplo de linha preenchida (apenas referência — não está na folha Equipa):']);
    wsInfo.mergeCells(exTitle.number, 1, exTitle.number, 4);
    exTitle.getCell(1).font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
    var exRow = wsInfo.addRow(['Dr.', 'Exemplo Silva', 'exemplo@hospital.pt', 'Med. 1-D | Especialista | Medicina Interna | Membro Clássico | 22 dias | Ativo']);
    wsInfo.mergeCells(exRow.number, 4, exRow.number, 4);
    styleDataRow(exRow, false, []);

    wsInfo.getColumn(1).width = 22;
    wsInfo.getColumn(2).width = 14;
    wsInfo.getColumn(3).width = 42;
    wsInfo.getColumn(4).width = 58;

    return wb;
  }

  async function downloadTeamTemplateXLSX() {
    var wb = buildTeamTemplateWorkbook();
    await downloadWorkbook(wb, 'modelo_equipa_gestao_pessoas.xlsx');
  }

  async function parseTeamXLSX(arrayBuffer) {
    if (!global.ExcelJS || !global.ExcelJS.Workbook) {
      throw new Error('Biblioteca ExcelJS não carregada.');
    }
    var wb = new global.ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);

    var ws = wb.worksheets.find(function (sheet) {
      return normalizeTextKey(sheet.name) === 'equipa';
    }) || wb.worksheets[0];

    if (!ws) {
      throw new Error('Nenhuma folha encontrada no ficheiro XLSX.');
    }

    var headerRowNum = -1;
    var colMap = {};
    var maxScan = Math.min(ws.rowCount || 1, 10);

    for (var r = 1; r <= maxScan; r++) {
      var row = ws.getRow(r);
      var candidate = {};
      row.eachCell({ includeEmpty: false }, function (cell, colNumber) {
        var key = normalizeTextKey(readCellRaw(cell));
        if (key === 'titulo') candidate.title = colNumber;
        else if (key === 'nome' || key === 'nome completo') candidate.name = colNumber;
        else if (key === 'email' || key === 'e-mail') candidate.email = colNumber;
        else if (key === 'sector' || key === 'setor' || key === 'enfermaria') candidate.sector = colNumber;
        else if (key === 'categoria') candidate.category = colNumber;
        else if (key === 'especialidade') candidate.specialty = colNumber;
        else if (key === 'perfil' || key === 'funcao' || key === 'perfil de acesso') candidate.role = colNumber;
        else if (key === 'permanencia inicio' || key === 'inicio permanencia') candidate.stayStartDate = colNumber;
        else if (key === 'permanencia fim' || key === 'fim permanencia') candidate.stayEndDate = colNumber;
        else if (key === 'plafond ferias' || key === 'plafond') candidate.vacationQuota = colNumber;
        else if (key === 'estado') candidate.active = colNumber;
        else if (key === 'data inicio internato' || key === 'inicio internato') candidate.internStartDate = colNumber;
        else if (key === 'orientador' || key === 'orientador de formacao' || key === 'tutor') candidate.tutor = colNumber;
        else if (key === 'servico / hospital origem' || key === 'servico/hospital origem' || key === 'servico origem' || key === 'hospital origem' || key === 'origem') candidate.originService = colNumber;
        else if (key === 'notas formacao' || key === 'notas de formacao') candidate.trainingNotes = colNumber;
        else if (key === 'nº mecanografico' || key === 'no mecanografico' || key === 'n mecanografico' || key === 'mecanografico' || key === 'numero mecanografico') candidate.mecanografico = colNumber;
        else if (key === 'nº om' || key === 'no om' || key === 'n om' || key === 'om' || key === 'numero om' || key === 'cedula om') candidate.omNumber = colNumber;
        else if (key === 'faculdade origem' || key === 'faculdade de origem' || key === 'faculdade') candidate.medicalSchool = colNumber;
        else if (key === 'nº aluno' || key === 'no aluno' || key === 'n aluno' || key === 'nº de aluno' || key === 'no de aluno' || key === 'n de aluno' || key === 'numero aluno' || key === 'numero de aluno') candidate.studentNumber = colNumber;
        else if (key === 'ano curricular' || key === 'ano curricular / uc' || key === 'ano curricular/uc' || key === 'ano aluno') candidate.curricularYear = colNumber;
      });
      if (candidate.name && candidate.sector) {
        headerRowNum = r;
        colMap = candidate;
        break;
      }
    }

    if (headerRowNum < 0) {
      throw new Error('Cabeçalho inválido. Utilize o Modelo XLSX oficial (colunas Nome e Sector/Enfermaria obrigatórias).');
    }

    var titleLookup = {};
    App.CONFIG.TITLES.forEach(function (t) { titleLookup[normalizeTextKey(t)] = t; });

    var sectorLookup = {};
    App.CONFIG.SECTORS.forEach(function (s) {
      sectorLookup[normalizeTextKey(s.id)] = s.id;
      sectorLookup[normalizeTextKey(s.label)] = s.id;
    });

    var categoryLookup = {
      'aluno(a)': 'Aluno',
      estudante: 'Aluno'
    };
    App.CONFIG.CATEGORIES.forEach(function (c) {
      categoryLookup[normalizeTextKey(c.id)] = c.id;
      categoryLookup[normalizeTextKey(c.label)] = c.id;
      categoryLookup[normalizeTextKey(c.short)] = c.id;
    });

    var roleLookup = {
      membro: 'membro',
      'membro classico': 'membro',
      'membro plus': 'membro_plus',
      membro_plus: 'membro_plus'
    };
    Object.keys(App.CONFIG.ROLES).forEach(function (k) {
      roleLookup[normalizeTextKey(k)] = k;
      roleLookup[normalizeTextKey(App.CONFIG.ROLES[k].label)] = k;
    });

    var specialtyLookup = {};
    App.CONFIG.MEDICAL_SPECIALTIES.forEach(function (sp) {
      specialtyLookup[normalizeTextKey(sp)] = sp;
    });

    var existingMembers = (App.Store && App.Store.getState) ? App.Store.getState().members : [];
    var existingByEmail = {};
    var existingByName = {};
    var tutorLookup = {};
    // (v2.29.0) Internos ainda sem enfermaria: só um Administrador os importa, porque a enfermaria provisória
    // «Por atribuir» pode ter de ser criada nesse momento (o que exige a Cloud).
    var canLeaveUnassigned = !!(App.Store && App.Store.canImportUnassigned && App.Store.canImportUnassigned());
    var unassignedKey = normalizeTextKey(App.UNASSIGNED.sectorId);
    existingMembers.forEach(function (m) {
      if (m.email) existingByEmail[m.email.trim().toLowerCase()] = m;
      if (m.name) existingByName[normalizeTextKey(m.name)] = m;
      if (App.isStudentTutorEligible(m)) {
        if (m.email) tutorLookup[normalizeTextKey(m.email)] = m.id;
        if (m.name) tutorLookup[normalizeTextKey(m.name)] = m.id;
        tutorLookup[normalizeTextKey(App.formatMemberName(m))] = m.id;
      }
    });

    var valid = [];
    var errors = [];
    var seenEmails = {};
    var createsCount = 0;
    var updatesCount = 0;

    for (var rowIdx = headerRowNum + 1; rowIdx <= ws.rowCount; rowIdx++) {
      var dataRow = ws.getRow(rowIdx);
      var rawTitle = colMap.title ? String(readCellRaw(dataRow.getCell(colMap.title))).trim() : '';
      var rawName = colMap.name ? String(readCellRaw(dataRow.getCell(colMap.name))).trim() : '';
      var rawEmail = colMap.email ? String(readCellRaw(dataRow.getCell(colMap.email))).trim().toLowerCase() : '';
      var rawSector = colMap.sector ? String(readCellRaw(dataRow.getCell(colMap.sector))).trim() : '';
      var rawCategory = colMap.category ? String(readCellRaw(dataRow.getCell(colMap.category))).trim() : '';
      var rawSpec = colMap.specialty ? String(readCellRaw(dataRow.getCell(colMap.specialty))).trim() : '';
      var rawRole = colMap.role ? String(readCellRaw(dataRow.getCell(colMap.role))).trim() : '';
      var rawStart = colMap.stayStartDate ? readCellRaw(dataRow.getCell(colMap.stayStartDate)) : '';
      var rawEnd = colMap.stayEndDate ? readCellRaw(dataRow.getCell(colMap.stayEndDate)) : '';
      var rawQuota = colMap.vacationQuota ? readCellRaw(dataRow.getCell(colMap.vacationQuota)) : '';
      var rawActive = colMap.active ? String(readCellRaw(dataRow.getCell(colMap.active))).trim() : '';
      var rawInternStart = colMap.internStartDate ? readCellRaw(dataRow.getCell(colMap.internStartDate)) : '';
      var rawTutor = colMap.tutor ? String(readCellRaw(dataRow.getCell(colMap.tutor))).trim() : '';
      var rawOrigin = colMap.originService ? String(readCellRaw(dataRow.getCell(colMap.originService))).trim() : '';
      var rawNotes = colMap.trainingNotes ? String(readCellRaw(dataRow.getCell(colMap.trainingNotes))).trim() : '';
      var rawMec = colMap.mecanografico ? String(readCellRaw(dataRow.getCell(colMap.mecanografico))).trim() : '';
      var rawOm = colMap.omNumber ? String(readCellRaw(dataRow.getCell(colMap.omNumber))).trim() : '';
      var rawSchool = colMap.medicalSchool ? String(readCellRaw(dataRow.getCell(colMap.medicalSchool))).trim() : '';
      var rawStuNum = colMap.studentNumber ? String(readCellRaw(dataRow.getCell(colMap.studentNumber))).trim() : '';
      var rawCurYear = colMap.curricularYear ? String(readCellRaw(dataRow.getCell(colMap.curricularYear))).trim() : '';

      var isBlank = !rawTitle && !rawName && !rawEmail && !rawSector && !rawCategory;
      if (isBlank) continue;
      if (rawTitle.indexOf('(c)') === 0 || rawTitle.indexOf('©') === 0 || rawName.indexOf('(c)') === 0 || rawName.indexOf('©') === 0) continue;

      var rowErrors = [];
      if (!rawName) rowErrors.push('Nome em falta');

      var titleKey = normalizeTextKey(rawTitle);
      var title = (!titleKey || titleKey === '(sem titulo)' || titleKey === 'sem titulo')
        ? ''
        : (titleLookup[titleKey] || '');
      var cleanName = rawName;
      if (title && cleanName.indexOf(title + ' ') === 0) {
        cleanName = cleanName.slice(title.length + 1).trim();
      }

      if (rawEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          rowErrors.push('Email inválido (' + rawEmail + ')');
        } else if (seenEmails[rawEmail]) {
          rowErrors.push('Email duplicado no ficheiro (' + rawEmail + ')');
        } else {
          seenEmails[rawEmail] = true;
        }
      }

      var category = categoryLookup[normalizeTextKey(rawCategory)];
      if (!category) {
        rowErrors.push('Categoria inválida (' + (rawCategory || 'vazio') + ')');
      }

      // Sem e-mail no ficheiro ou na ficha, a pessoa reconhece-se pelo nome.
      var sameName = existingByName[normalizeTextKey(cleanName)];
      var matched = (rawEmail && existingByEmail[rawEmail]) || (sameName && (!rawEmail || !sameName.email) ? sameName : null);

      var sectorKey = normalizeTextKey(rawSector);
      var sector = sectorLookup[sectorKey];
      if (!sectorKey || sectorKey === unassignedKey) {
        if (matched) {
          sector = matched.sector; // sem enfermaria no ficheiro: mantém a que está na ficha
        } else if (App.isInternCategory(category)) {
          sector = App.UNASSIGNED.sectorId;
          if (!canLeaveUnassigned) rowErrors.push('Sector em falta (só um Administrador, com sessão iniciada na Cloud, pode importar internos sem enfermaria)');
        }
      }
      if (!sector) {
        rowErrors.push('Sector inválido (' + (rawSector || 'vazio') + ')');
      }

      // (v3.0.2) Numa atualização, uma célula vazia ou uma coluna em falta mantém o que está na ficha; os valores por
      // omissão só servem para pessoas novas.
      if (matched && !title && titleKey !== '(sem titulo)' && titleKey !== 'sem titulo') title = matched.title || '';
      var defaultRole = (matched && matched.role) || (category === 'Aluno' ? 'sem_acesso' : 'membro');
      var role = rawRole ? roleLookup[normalizeTextKey(rawRole)] : defaultRole;
      if (!role) {
        rowErrors.push('Perfil inválido (' + rawRole + ')');
      }

      var specialty = rawSpec
        ? (specialtyLookup[normalizeTextKey(rawSpec)] || rawSpec)
        : ((matched && matched.specialty) || App.CONFIG.DEFAULT_SPECIALTY);

      var startRes = parseFlexibleDate(rawStart);
      if (!startRes.ok) rowErrors.push('Início permanência: ' + startRes.error);
      var endRes = parseFlexibleDate(rawEnd);
      if (!endRes.ok) rowErrors.push('Fim permanência: ' + endRes.error);
      var stayStart = startRes.value || (matched && matched.stayStartDate) || null;
      var stayEnd = endRes.value || (matched && matched.stayEndDate) || null;
      if (startRes.ok && endRes.ok && stayStart && stayEnd && stayEnd < stayStart) {
        rowErrors.push('Fim da permanência anterior ao início');
      }

      var internStartRes = colMap.internStartDate ? parseFlexibleDate(rawInternStart) : { ok: true, value: null };
      if (!internStartRes.ok) rowErrors.push('Início internato: ' + internStartRes.error);

      var quota = matched && matched.vacationQuota != null ? matched.vacationQuota : (category === 'Aluno' ? 0 : 22);
      if (rawQuota !== '' && rawQuota !== null && rawQuota !== undefined) {
        var qNum = Number(String(rawQuota).replace(',', '.'));
        if (isNaN(qNum) || qNum < 0 || qNum > 60) {
          rowErrors.push('Plafond de férias inválido (' + rawQuota + ')');
        } else {
          quota = qNum;
        }
      }

      var activeNorm = normalizeTextKey(rawActive);
      var isActive = !activeNorm && matched ? matched.active !== false : !(activeNorm === 'inativo' || activeNorm === 'nao' || activeNorm === 'false' || activeNorm === '0');

      if (rowErrors.length > 0) {
        errors.push({ rowNumber: rowIdx, name: rawName || rawEmail || ('Linha ' + rowIdx), messages: rowErrors });
        continue;
      }

      var action = matched ? 'update' : 'create';
      if (action === 'update') updatesCount++;
      else createsCount++;

      var resolvedTutorId = rawTutor ? (tutorLookup[normalizeTextKey(rawTutor)] || null) : null;

      valid.push({
        rowNumber: rowIdx,
        action: action,
        id: matched ? matched.id : null,
        userId: matched ? matched.userId : null,
        title: title,
        name: cleanName,
        email: rawEmail,
        sector: sector,
        category: category,
        specialty: specialty,
        role: role,
        stayStartDate: stayStart,
        stayEndDate: stayEnd,
        vacationQuota: quota,
        hasInternStartDate: !!colMap.internStartDate,
        internStartDate: colMap.internStartDate ? internStartRes.value : undefined,
        hasTutor: !!colMap.tutor,
        tutorId: colMap.tutor ? resolvedTutorId : undefined,
        tutorRaw: rawTutor,
        hasOriginService: !!colMap.originService,
        originService: colMap.originService ? rawOrigin : undefined,
        hasTrainingNotes: !!colMap.trainingNotes,
        trainingNotes: colMap.trainingNotes ? rawNotes : undefined,
        hasMecanografico: !!colMap.mecanografico,
        mecanografico: colMap.mecanografico ? (App.isMedicalCategory(category) ? rawMec : '') : undefined,
        hasOmNumber: !!colMap.omNumber,
        omNumber: colMap.omNumber ? (App.isMedicalCategory(category) ? rawOm : '') : undefined,
        hasMedicalSchool: !!colMap.medicalSchool,
        medicalSchool: colMap.medicalSchool ? (App.isStudentCategory(category) ? (rawSchool || (matched ? '' : App.CONFIG.DEFAULT_MEDICAL_SCHOOL)) : '') : undefined,
        hasStudentNumber: !!colMap.studentNumber,
        studentNumber: colMap.studentNumber ? (App.isStudentCategory(category) ? rawStuNum : '') : undefined,
        hasCurricularYear: !!colMap.curricularYear,
        curricularYear: colMap.curricularYear ? (App.isStudentCategory(category) ? (rawCurYear || (matched ? '' : App.CONFIG.DEFAULT_STUDENT_YEAR)) : '') : undefined,
        active: isActive
      });
    }

    return {
      valid: valid,
      errors: errors,
      createsCount: createsCount,
      updatesCount: updatesCount
    };
  }

  // 5. XLSX Internos, Estágios e Avaliações
  async function exportInternsXLSX(interns, rotations, evaluations, filtersSummary, year) {
    var wb = createWorkbook();
    var customHolidays = App.Store.getState().settings.customHolidays || [];
    var evalList = Array.isArray(evaluations) ? evaluations : [];

    var ws1 = wb.addWorksheet('Internos', { views: [{ state: 'frozen', ySplit: 4 }] });
    var h1 = ['Nome', 'Email', 'Nº Mecanográfico', 'Nº OM', 'Tipologia', 'Data Início Internato', 'Enfermaria', 'Área', 'Especialidade', 'Origem', 'Orientador', 'Permanência Início', 'Permanência Fim', 'Férias Gozadas', 'Plafond', 'Notas Formação'];
    setupSheetHeader(ws1, 'Lista de Internos (' + interns.length + ')', filtersSummary || 'IFE / IFG', h1.length);
    ws1.addRow(h1);
    styleHeaderRow(ws1, 4);

    interns.forEach(function (m, idx) {
      var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
      var vac = App.Store.getMemberVacationBalance(m.id, year);
      var row = ws1.addRow([
        App.formatMemberName(m),
        m.email || '',
        m.mecanografico || '',
        m.omNumber || '',
        m.category,
        m.internStartDate ? D.formatDatePT(m.internStartDate) : '',
        m.sector,
        areaOf(m.sector),
        m.specialty || App.CONFIG.DEFAULT_SPECIALTY,
        m.originService || '',
        tutor ? App.formatMemberName(tutor) : '',
        m.stayStartDate ? D.formatDatePT(m.stayStartDate) : 'Permanente',
        m.stayEndDate ? D.formatDatePT(m.stayEndDate) : 'Permanente',
        vac.usedDays,
        vac.quota,
        m.trainingNotes || ''
      ]);
      styleDataRow(row, idx % 2 === 1, [14, 15]);
      row.getCell(14).numFmt = '0.0';
    });
    ws1.autoFilter = { from: 'A4', to: 'P4' };
    autoFitColumns(ws1, 12, 34);
    addFooterRow(ws1, h1.length);

    var ws2 = wb.addWorksheet('Estágios e Rotações', { views: [{ state: 'frozen', ySplit: 4 }] });
    var h2 = ['Interno', 'Sector', 'Estágio / Rotação', 'Local / Serviço', 'Início', 'Fim', 'Dias Úteis', 'Tipo', 'Observações'];
    setupSheetHeader(ws2, 'Estágios e Rotações de Internos', filtersSummary || '', h2.length);
    ws2.addRow(h2);
    styleHeaderRow(ws2, 4);

    var internMap = {};
    interns.forEach(function (m) { internMap[m.id] = m; });
    rotations.filter(function (r) { return !!internMap[r.memberId]; }).forEach(function (r, idx) {
      var m = internMap[r.memberId];
      var calc = D.calculateAbsenceDays({ startDate: r.startDate, endDate: r.endDate, period: 'full' }, customHolidays);
      var row = ws2.addRow([
        App.formatMemberName(m),
        m.sector,
        r.title,
        r.location || '',
        D.formatDatePT(r.startDate),
        D.formatDatePT(r.endDate),
        calc.workingDays,
        r.rotationType === 'externo' ? 'Estágio Externo (Calendários)' : 'Estágio Interno',
        r.notes || ''
      ]);
      styleDataRow(row, idx % 2 === 1, [7]);
      row.getCell(7).numFmt = '0.0';
    });
    ws2.autoFilter = { from: 'A4', to: 'I4' };
    autoFitColumns(ws2, 12, 34);
    addFooterRow(ws2, h2.length);

    var ws3 = wb.addWorksheet('Avaliações', { views: [{ state: 'frozen', ySplit: 4 }] });
    var h3 = ['Interno', 'Especialidade', 'Sector', 'Tipo de Avaliação', 'Designação', 'Ano Internato', 'Data Avaliação', 'Júri 1', 'Júri 2', 'Júri 3', 'Classificação (1-20)', 'Observações'];
    setupSheetHeader(ws3, 'Avaliações de Internos', filtersSummary || '', h3.length);
    ws3.addRow(h3);
    styleHeaderRow(ws3, 4);

    evalList.filter(function (ev) { return !!internMap[ev.memberId]; }).forEach(function (ev, idx) {
      var m = internMap[ev.memberId];
      var evMeta = App.CONFIG.EVALUATION_TYPES[ev.evaluationType] || App.CONFIG.EVALUATION_TYPES.estagio;
      var row = ws3.addRow([
        App.formatMemberName(m),
        m.specialty || App.CONFIG.DEFAULT_SPECIALTY,
        m.sector,
        evMeta.label,
        ev.subject || '',
        ev.residencyYear || '',
        D.formatDatePT(ev.evaluationDate),
        ev.juryMember1 || '',
        ev.juryMember2 || '',
        ev.juryMember3 || '',
        (ev.score !== null && ev.score !== undefined) ? Number(ev.score) : 'Agendada',
        ev.notes || ''
      ]);
      styleDataRow(row, idx % 2 === 1, [11]);
      if (ev.score !== null && ev.score !== undefined) {
        row.getCell(11).numFmt = '0.0';
      }
    });
    ws3.autoFilter = { from: 'A4', to: 'L4' };
    autoFitColumns(ws3, 12, 32);
    addFooterRow(ws3, h3.length);

    await downloadWorkbook(wb, 'internos_' + D.todayISO() + '.xlsx');
  }

  // 6. XLSX Alunos e Avaliações
  async function exportStudentsXLSX(students, evaluations, filtersSummary) {
    var wb = createWorkbook();
    var evalList = Array.isArray(evaluations) ? evaluations : [];

    var ws1 = wb.addWorksheet('Alunos', { views: [{ state: 'frozen', ySplit: 4 }] });
    var h1 = ['Nome', 'Email', 'Nº Aluno', 'Faculdade', 'Ano Curricular', 'Enfermaria', 'Área', 'Tutor', 'Permanência Início', 'Permanência Fim', 'Observações'];
    setupSheetHeader(ws1, 'Lista de Alunos (' + students.length + ')', filtersSummary || 'Todos os alunos', h1.length);
    ws1.addRow(h1);
    styleHeaderRow(ws1, 4);

    students.forEach(function (m, idx) {
      var tutor = m.tutorId ? App.Store.getMemberById(m.tutorId) : null;
      var row = ws1.addRow([
        App.formatMemberName(m),
        m.email || '',
        m.studentNumber || '',
        m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL,
        m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR,
        m.sector,
        areaOf(m.sector),
        tutor ? App.formatMemberName(tutor) : '',
        m.stayStartDate ? D.formatDatePT(m.stayStartDate) : 'Permanente',
        m.stayEndDate ? D.formatDatePT(m.stayEndDate) : 'Permanente',
        m.trainingNotes || ''
      ]);
      styleDataRow(row, idx % 2 === 1, []);
    });
    ws1.autoFilter = { from: 'A4', to: 'K4' };
    autoFitColumns(ws1, 12, 34);
    addFooterRow(ws1, h1.length);

    var ws2 = wb.addWorksheet('Avaliações', { views: [{ state: 'frozen', ySplit: 4 }] });
    var h2 = ['Aluno', 'Faculdade', 'Ano Curricular', 'Sector', 'Designação', 'Data Avaliação', 'Júri 1', 'Júri 2', 'Júri 3', 'Classificação (0-20)', 'Observações'];
    setupSheetHeader(ws2, 'Avaliações de Alunos', filtersSummary || '', h2.length);
    ws2.addRow(h2);
    styleHeaderRow(ws2, 4);

    var stuMap = {};
    students.forEach(function (m) { stuMap[m.id] = m; });
    evalList.filter(function (ev) { return !!stuMap[ev.memberId]; }).forEach(function (ev, idx) {
      var m = stuMap[ev.memberId];
      var row = ws2.addRow([
        App.formatMemberName(m),
        m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL,
        m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR,
        m.sector,
        ev.subject || '',
        D.formatDatePT(ev.evaluationDate),
        ev.juryMember1 || '',
        ev.juryMember2 || '',
        ev.juryMember3 || '',
        (ev.score !== null && ev.score !== undefined) ? Number(ev.score) : 'Agendada',
        ev.notes || ''
      ]);
      styleDataRow(row, idx % 2 === 1, [10]);
      if (ev.score !== null && ev.score !== undefined) {
        row.getCell(10).numFmt = '0.0';
      }
    });
    ws2.autoFilter = { from: 'A4', to: 'K4' };
    autoFitColumns(ws2, 12, 32);
    addFooterRow(ws2, h2.length);

    await downloadWorkbook(wb, 'alunos_' + D.todayISO() + '.xlsx');
  }

  // XLSX Mapa Temporal (Gantt) de Internos ou Alunos (modelo de App.GanttMap)
  function buildGanttWorkbook(model, opts) {
    var wb = createWorkbook();
    var subtitle = (opts.filtersText ? opts.filtersText + '  |  ' : '') + App.GanttMap.RULE_NOTE;
    function solid(argb) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: argb } }; }
    function font(argb, bold, size) { return { name: 'Calibri', size: size || 10, bold: !!bold, color: { argb: argb || 'FF0F172A' } }; }
    function center(cell, wrap) { cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: !!wrap }; }

    // Folha 1: mapa (ou só totais) com «presentes/alocados» em texto.
    var ws = wb.addWorksheet('Mapa ' + model.year, {
      views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }],
      pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
    });
    var first = 3; // primeira coluna de meses
    var nCols = first + 11;
    setupSheetHeader(ws, model.title + ' - ' + model.year, subtitle, nCols);
    ws.addRow([model.personLabel + ' / Sector', model.isInterns ? 'Tipologia' : 'Faculdade / Ano'].concat(D.MONTH_SHORT));
    styleHeaderRow(ws, 4);

    function ratioRow(label, detail, months, bg, fg) {
      var row = ws.addRow([label, detail].concat(months.map(App.GanttMap.ratio)));
      styleDataRow(row, false);
      row.eachCell({ includeEmpty: true }, function (cell, n) {
        cell.fill = solid(bg);
        cell.font = font(n === 1 ? fg : null, true);
        if (n >= first) { center(cell); cell.numFmt = '@'; }
      });
    }
    model.groups.forEach(function (g) {
      ratioRow(g.meta.label, g.countLabel, g.months, hexArgb(g.meta.bg), hexArgb(g.meta.color));
      if (!opts.withPeople) return;
      g.rows.forEach(function (r) {
        var texts = r.cells.map(function (c) {
          return c && opts.withRotations ? c.rotations.map(function (x) { return x.title; }).join('\n') : '';
        });
        var row = ws.addRow([App.formatMemberName(r.member), App.GanttMap.memberDetail(model, r.member)].concat(texts));
        styleDataRow(row, false);
        var lines = 1;
        r.cells.forEach(function (c, mo) {
          if (!c) return;
          var cell = row.getCell(first + mo);
          var ext = c.rotations.some(function (x) { return x.rotationType === 'externo'; });
          cell.fill = solid(ext ? 'FFD97706' : c.rotations.length ? 'FF0284C7' : 'FF0F766E');
          cell.font = font('FFFFFFFF', true, 9);
          center(cell, true);
          var needed = texts[mo].split('\n').reduce(function (n, t) { return n + Math.max(1, Math.ceil(t.length / 13)); }, 0);
          lines = Math.max(lines, needed);
        });
        row.height = Math.max(19, lines * 12.5 + 4);
      });
    });
    model.footers.forEach(function (f) { ratioRow(f.label, '', f.months, f.strong ? 'FFE2E8F0' : 'FFF1F5F9', 'FF0F172A'); });
    ws.getColumn(1).width = 34;
    ws.getColumn(2).width = 26;
    for (var c = first; c <= nCols; c++) ws.getColumn(c).width = 14;

    if (opts.withPeople) {
      ws.addRow([]);
      var legend = [['FF0F766E', 'Permanência no sector']];
      if (model.isInterns) legend.push(['FFD97706', 'Estágio externo'], ['FF0284C7', 'Estágio interno']);
      legend.forEach(function (l) {
        var cell = ws.addRow([l[1]]).getCell(1);
        cell.fill = solid(l[0]);
        cell.font = font('FFFFFFFF', true);
      });
    }
    addFooterRow(ws, nCols);

    // Folha 2: presentes e alocados em colunas numéricas, para cálculos.
    var wt = wb.addWorksheet('Presentes e alocados', { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
    setupSheetHeader(wt, 'Presentes e alocados por mês - ' + model.year, subtitle, 25);
    var h1 = ['Sector / Total'];
    var h2 = [''];
    D.MONTH_SHORT.forEach(function (m) { h1.push(m, ''); h2.push('Presentes', 'Alocados'); });
    wt.addRow(h1);
    wt.addRow(h2);
    styleHeaderRow(wt, 4);
    styleHeaderRow(wt, 5);
    wt.mergeCells(4, 1, 5, 1);
    for (var mo = 0; mo < 12; mo++) wt.mergeCells(4, 2 + mo * 2, 4, 3 + mo * 2);
    function numberRow(label, months, strong) {
      var vals = [label];
      months.forEach(function (x) { vals.push(x.present, x.total); });
      var row = wt.addRow(vals);
      styleDataRow(row, false);
      row.eachCell(function (cell, n) {
        if (n > 1) center(cell);
        if (strong) { cell.font = font(null, true); cell.fill = solid('FFF1F5F9'); }
      });
    }
    model.groups.forEach(function (g) { numberRow(g.meta.label, g.months, false); });
    model.footers.forEach(function (f) { numberRow(f.label, f.months, true); });
    wt.getColumn(1).width = 28;
    for (var k = 2; k <= 25; k++) wt.getColumn(k).width = 10.5;
    addFooterRow(wt, 25);
    return wb;
  }

  async function exportGanttXLSX(model, opts, filename) {
    await downloadWorkbook(buildGanttWorkbook(model, opts), filename);
  }

  App.XlsxExport = {
    buildGanttWorkbook: buildGanttWorkbook,
    exportGanttXLSX: exportGanttXLSX,
    exportListXLSX: exportListXLSX,
    exportMonthlySummaryXLSX: exportMonthlySummaryXLSX,
    exportAnnualAggregatedXLSX: exportAnnualAggregatedXLSX,
    exportAnalyticsXLSX: exportAnalyticsXLSX,
    exportTeamXLSX: exportTeamXLSX,
    exportInternsXLSX: exportInternsXLSX,
    exportStudentsXLSX: exportStudentsXLSX,
    buildTeamTemplateWorkbook: buildTeamTemplateWorkbook,
    downloadTeamTemplateXLSX: downloadTeamTemplateXLSX,
    parseTeamXLSX: parseTeamXLSX
  };
})(window);
