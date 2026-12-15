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

  // Linha simples (ex.: taxa de presença mensal). points: [{ label, value }]; opts: { unit, color, min, max, ref, refLabel }
  function renderLineChart(points, opts) {
    opts = opts || {};
    if (!points || !points.length) return '<div class="empty-state">Sem dados para o período selecionado.</div>';
    var vals = points.map(function (p) { return p.value; });
    var lo = opts.min !== undefined ? opts.min : Math.min.apply(null, vals);
    var hi = opts.max !== undefined ? opts.max : Math.max.apply(null, vals);
    if (hi - lo < 1) { lo = Math.max(0, lo - 5); hi = hi + 5; }
    var padL = 44, padR = 18, padT = 16, padB = 34, plotH = 170;
    var step = Math.max(40, Math.min(80, Math.floor(620 / Math.max(1, points.length))));
    var width = Math.max(420, padL + padR + step * Math.max(1, points.length - 1) + 20);
    var height = padT + plotH + padB;
    var color = opts.color || 'var(--primary)';
    function yOf(v) { return padT + plotH - ((v - lo) / (hi - lo)) * plotH; }
    function xOf(i) { return padL + 10 + i * step; }
    var svg = ['<svg viewBox="0 0 ' + width + ' ' + height + '" width="100%" style="max-width:' + width + 'px;height:auto;display:block;">'];
    for (var g = 0; g <= 4; g++) {
      var gv = lo + ((hi - lo) * g) / 4;
      var gy = yOf(gv);
      svg.push('<line x1="' + padL + '" y1="' + gy + '" x2="' + (width - padR) + '" y2="' + gy + '" stroke="var(--border)" stroke-dasharray="3,3"/>');
      svg.push('<text x="' + (padL - 6) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="10" fill="var(--text-light)">' + D.formatNumberPT(Math.round(gv * 10) / 10) + (opts.unit || '') + '</text>');
    }
    if (opts.ref !== undefined && opts.ref >= lo && opts.ref <= hi) {
      var ry = yOf(opts.ref);
      svg.push('<line x1="' + padL + '" y1="' + ry + '" x2="' + (width - padR) + '" y2="' + ry + '" stroke="var(--warning)" stroke-width="1.5"/>');
      svg.push('<text x="' + (width - padR) + '" y="' + (ry - 4) + '" text-anchor="end" font-size="10" fill="var(--warning)">' + App.escapeHtml(opts.refLabel || '') + '</text>');
    }
    var path = points.map(function (p, i) { return (i ? 'L' : 'M') + xOf(i).toFixed(1) + ' ' + yOf(p.value).toFixed(1); }).join(' ');
    svg.push('<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round"/>');
    points.forEach(function (p, i) {
      svg.push('<circle cx="' + xOf(i).toFixed(1) + '" cy="' + yOf(p.value).toFixed(1) + '" r="4" fill="' + color + '"><title>' + App.escapeHtml(p.label + ': ' + D.formatNumberPT(p.value) + (opts.unit || '')) + '</title></circle>');
      svg.push('<text x="' + xOf(i).toFixed(1) + '" y="' + (yOf(p.value) - 8).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--text-strong)">' + D.formatNumberPT(p.value) + '</text>');
      svg.push('<text x="' + xOf(i).toFixed(1) + '" y="' + (padT + plotH + 18) + '" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">' + App.escapeHtml(p.label) + '</text>');
    });
    svg.push('</svg>');
    return '<div class="chart-box">' + svg.join('') + '</div>';
  }

  // Colunas verticais simples. items: [{ label, value, color }]
  function renderColumnChart(items, unitLabel) {
    if (!items || !items.length) return '<div class="empty-state">Sem dados disponíveis.</div>';
    var maxVal = 0;
    items.forEach(function (it) { if (it.value > maxVal) maxVal = it.value; });
    if (maxVal === 0) maxVal = 1;
    var padL = 36, padR = 12, padT = 18, padB = 34, plotH = 160;
    var bw = 46, gap = 22;
    var width = Math.max(360, padL + padR + items.length * (bw + gap));
    var height = padT + plotH + padB;
    var svg = ['<svg viewBox="0 0 ' + width + ' ' + height + '" width="100%" style="max-width:' + width + 'px;height:auto;display:block;">'];
    svg.push('<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (width - padR) + '" y2="' + (padT + plotH) + '" stroke="var(--border-strong)"/>');
    items.forEach(function (it, i) {
      var h = (it.value / maxVal) * plotH;
      var x = padL + i * (bw + gap) + gap / 2;
      var y = padT + plotH - h;
      svg.push('<rect x="' + x + '" y="' + y.toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="3" fill="' + (it.color || 'var(--primary)') + '"><title>' + App.escapeHtml(it.label + ': ' + D.formatNumberPT(it.value) + ' ' + (unitLabel || '')) + '</title></rect>');
      svg.push('<text x="' + (x + bw / 2) + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text-strong)">' + D.formatNumberPT(it.value) + '</text>');
      svg.push('<text x="' + (x + bw / 2) + '" y="' + (padT + plotH + 16) + '" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">' + App.escapeHtml(it.label) + '</text>');
    });
    svg.push('</svg>');
    return '<div class="chart-box">' + svg.join('') + '</div>';
  }

  App.Charts = {
    renderLineChart: renderLineChart,
    renderColumnChart: renderColumnChart,
    renderStackedBarChart: renderStackedBarChart,
    renderHorizontalBarChart: renderHorizontalBarChart,
    renderDonutChart: renderDonutChart
  };
})(window);
