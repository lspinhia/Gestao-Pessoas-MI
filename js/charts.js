(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  function renderStackedBarChart(seriesData) {
    if (!seriesData || seriesData.length === 0) {
      return '<div class="empty-state">Sem dados para o período selecionado.</div>';
    }
    var reasons = App.CONFIG.ABSENCE_REASONS;
    var maxVal = 0;
    seriesData.forEach(function (item) {
      if (item.workingDays > maxVal) maxVal = item.workingDays;
    });
    if (maxVal === 0) maxVal = 5;

    var barCount = seriesData.length;
    var barWidth = Math.max(22, Math.min(44, Math.floor(620 / Math.max(1, barCount))));
    var gap = Math.max(10, Math.min(20, Math.floor(180 / Math.max(1, barCount))));
    var padLeft = 42;
    var padRight = 18;
    var padTop = 18;
    var padBottom = 38;
    var plotH = 180;
    var width = Math.max(520, padLeft + padRight + barCount * (barWidth + gap));
    var height = padTop + plotH + padBottom;

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + width + ' ' + height + '" width="100%" style="max-width:' + width + 'px;height:auto;display:block;">');

    // Grelha horizontal
    for (var g = 0; g <= 4; g++) {
      var val = (maxVal * g) / 4;
      var y = padTop + plotH - (plotH * g) / 4;
      svg.push('<line x1="' + padLeft + '" y1="' + y + '" x2="' + (width - padRight) + '" y2="' + y + '" stroke="var(--border)" stroke-dasharray="3,3"/>');
      svg.push('<text x="' + (padLeft - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="var(--text-light)">' + D.formatNumberPT(val) + '</text>');
    }

    seriesData.forEach(function (item, idx) {
      var x = padLeft + idx * (barWidth + gap) + gap / 2;
      var currentY = padTop + plotH;

      reasons.forEach(function (r) {
        var v = item.reasons[r.id] || 0;
        if (v <= 0) return;
        var segH = (v / maxVal) * plotH;
        currentY -= segH;
        svg.push(
          '<rect x="' + x + '" y="' + currentY.toFixed(1) + '" width="' + barWidth + '" height="' + segH.toFixed(1) + '" fill="' + r.color + '" rx="2">' +
          '<title>' + App.escapeHtml(item.month) + ' — ' + App.escapeHtml(r.label) + ': ' + D.formatNumberPT(v) + ' dias úteis</title>' +
          '</rect>'
        );
      });

      if (item.workingDays > 0) {
        svg.push('<text x="' + (x + barWidth / 2) + '" y="' + (currentY - 5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text-strong)">' + D.formatNumberPT(item.workingDays) + '</text>');
      }

      var parts = item.month.split('-');
      var mIdx = Number(parts[1]) - 1;
      var label = D.MONTH_SHORT[mIdx] + (barCount > 12 ? '/' + parts[0].slice(2) : '');
      svg.push('<text x="' + (x + barWidth / 2) + '" y="' + (padTop + plotH + 16) + '" text-anchor="middle" font-size="11" fill="var(--text-muted)">' + App.escapeHtml(label) + '</text>');
    });

    svg.push('</svg>');

    var legend = reasons.map(function (r) {
      return '<span class="legend-item"><span class="dot" style="background:' + r.color + '"></span>' + App.escapeHtml(r.label) + '</span>';
    }).join('');

    return '<div class="chart-box">' + svg.join('') + '</div><div class="chart-legend">' + legend + '</div>';
  }

  function renderHorizontalBarChart(items, unitLabel) {
    if (!items || items.length === 0) {
      return '<div class="empty-state">Sem dados disponíveis.</div>';
    }
    var maxVal = 0;
    items.forEach(function (it) { if (it.value > maxVal) maxVal = it.value; });
    if (maxVal === 0) maxVal = 1;

    var rows = items.map(function (it) {
      var pct = Math.min(100, Math.round((it.value / maxVal) * 100));
      return (
        '<div style="display:flex;flex-direction:column;gap:4px;margin-bottom:10px;">' +
        '  <div style="display:flex;justify-content:space-between;font-size:12.5px;">' +
        '    <span style="font-weight:600;color:var(--text-strong);">' + App.escapeHtml(it.label) + '</span>' +
        '    <span style="color:var(--text-muted);font-variant-numeric:tabular-nums;"><strong>' + D.formatNumberPT(it.value) + '</strong> ' + App.escapeHtml(unitLabel || 'dias') + (it.extra ? ' · ' + App.escapeHtml(it.extra) : '') + '</span>' +
        '  </div>' +
        '  <div style="height:10px;background:var(--surface-muted);border-radius:999px;overflow:hidden;">' +
        '    <div style="height:100%;width:' + pct + '%;background:' + (it.color || 'var(--primary)') + ';border-radius:999px;"></div>' +
        '  </div>' +
        '</div>'
      );
    }).join('');

    return '<div>' + rows + '</div>';
  }

  function renderDonutChart(slices) {
    var total = 0;
    slices.forEach(function (s) { total += s.value; });
    if (total <= 0) {
      return '<div class="empty-state">Sem ausências registadas neste período.</div>';
    }

    var cx = 85;
    var cy = 85;
    var r = 64;
    var circumference = 2 * Math.PI * r;
    var offset = 0;

    var circles = slices.filter(function (s) { return s.value > 0; }).map(function (s) {
      var len = (s.value / total) * circumference;
      var circle = (
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="transparent" ' +
        'stroke="' + s.color + '" stroke-width="24" ' +
        'stroke-dasharray="' + len.toFixed(2) + ' ' + circumference.toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-offset).toFixed(2) + '" ' +
        'transform="rotate(-90 ' + cx + ' ' + cy + ')">' +
        '<title>' + App.escapeHtml(s.label) + ': ' + D.formatNumberPT(s.value) + ' dias (' + Math.round((s.value / total) * 100) + '%)</title>' +
        '</circle>'
      );
      offset += len;
      return circle;
    }).join('');

    var svg = (
      '<svg viewBox="0 0 170 170" width="170" height="170" style="flex-shrink:0;">' +
      circles +
      '<text x="85" y="81" text-anchor="middle" font-size="20" font-weight="700" fill="var(--text)">' + D.formatNumberPT(total) + '</text>' +
      '<text x="85" y="99" text-anchor="middle" font-size="10.5" fill="var(--text-light)">dias úteis</text>' +
      '</svg>'
    );

    var legend = slices.map(function (s) {
      var pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
      return (
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:3px 0;font-size:12.5px;">' +
        '  <span class="legend-item"><span class="dot" style="background:' + s.color + '"></span>' + App.escapeHtml(s.label) + '</span>' +
        '  <span style="font-variant-numeric:tabular-nums;color:var(--text-strong);"><strong>' + D.formatNumberPT(s.value) + 'd</strong> (' + pct + '%)</span>' +
        '</div>'
      );
    }).join('');

    return (
      '<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">' +
      svg +
      '<div style="flex:1;min-width:200px;">' + legend + '</div>' +
      '</div>'
    );
  }

  App.Charts = {
    renderStackedBarChart: renderStackedBarChart,
    renderHorizontalBarChart: renderHorizontalBarChart,
    renderDonutChart: renderDonutChart
  };
})(window);
