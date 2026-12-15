(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  var MONTH_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  var MONTH_SHORT = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
  ];

  // Semana começa à Segunda-feira
  var WEEKDAYS_MON_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  var WEEKDAYS_MON_FULL = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function parseISO(iso) {
    if (!iso || typeof iso !== 'string') return new Date();
    var parts = iso.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0, 0);
  }

  function formatISO(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function todayISO() {
    return formatISO(new Date());
  }

  function addDaysISO(iso, delta) {
    var d = parseISO(iso);
    d.setDate(d.getDate() + delta);
    return formatISO(d);
  }

  function addMonthsISO(iso, delta) {
    var d = parseISO(iso);
    var day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + delta);
    var maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDay));
    return formatISO(d);
  }

  function daysInMonth(year, monthIndex0) {
    return new Date(year, monthIndex0 + 1, 0).getDate();
  }

  // 0 = Segunda .. 6 = Domingo
  function weekdayMon0(iso) {
    var jsDay = parseISO(iso).getDay(); // 0=Dom..6=Sáb
    return (jsDay + 6) % 7;
  }

  function startOfWeekISO(iso) {
    return addDaysISO(iso, -weekdayMon0(iso));
  }

  function endOfWeekISO(iso) {
    return addDaysISO(startOfWeekISO(iso), 6);
  }

  function isWeekend(iso) {
    var w = weekdayMon0(iso);
    return w === 5 || w === 6;
  }

  function eachDayBetween(startIso, endIso) {
    var out = [];
    if (!startIso || !endIso || startIso > endIso) return out;
    var cur = startIso;
    var guard = 0;
    while (cur <= endIso && guard < 1500) {
      out.push(cur);
      cur = addDaysISO(cur, 1);
      guard++;
    }
    return out;
  }

  // Algoritmo de Meeus/Jones/Butcher para Domingo de Páscoa Gregoriano
  function computeEasterSunday(year) {
    var a = year % 19;
    var b = Math.floor(year / 100);
    var c = year % 100;
    var d = Math.floor(b / 4);
    var e = b % 4;
    var f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4);
    var k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return year + '-' + pad2(month) + '-' + pad2(day);
  }

  var nationalCache = {};

  function getPortugueseNationalHolidays(year) {
    if (nationalCache[year]) return nationalCache[year];
    var easter = computeEasterSunday(year);
    var goodFriday = addDaysISO(easter, -2);
    var corpusChristi = addDaysISO(easter, 60);

    var list = [
      { date: year + '-01-01', name: 'Ano Novo', type: 'nacional' },
      { date: goodFriday, name: 'Sexta-Feira Santa', type: 'nacional' },
      { date: easter, name: 'Domingo de Páscoa', type: 'nacional' },
      { date: year + '-04-25', name: 'Dia da Liberdade', type: 'nacional' },
      { date: year + '-05-01', name: 'Dia do Trabalhador', type: 'nacional' },
      { date: corpusChristi, name: 'Corpo de Deus', type: 'nacional' },
      { date: year + '-06-10', name: 'Dia de Portugal', type: 'nacional' },
      { date: year + '-08-15', name: 'Assunção de Nossa Senhora', type: 'nacional' },
      { date: year + '-10-05', name: 'Implantação da República', type: 'nacional' },
      { date: year + '-11-01', name: 'Dia de Todos os Santos', type: 'nacional' },
      { date: year + '-12-01', name: 'Restauração da Independência', type: 'nacional' },
      { date: year + '-12-08', name: 'Imaculada Conceição', type: 'nacional' },
      { date: year + '-12-25', name: 'Natal', type: 'nacional' }
    ];

    list.sort(function (a, b) { return a.date.localeCompare(b.date); });
    nationalCache[year] = list;
    return list;
  }

  function getDefaultMunicipalHolidays(year) {
    var defs = (App.CONFIG && App.CONFIG.DEFAULT_MUNICIPAL_HOLIDAYS) || [];
    return defs.map(function (h) {
      return {
        date: year + '-' + h.monthDay,
        name: h.name,
        type: 'municipal',
        recurring: true
      };
    });
  }

  function getAllHolidaysForYear(year, customHolidays) {
    var nat = getPortugueseNationalHolidays(year);
    var defMunicipal = getDefaultMunicipalHolidays(year);
    var custom = (customHolidays || []).map(function (h) {
      if (!h) return null;
      if (h.monthDay) {
        return { date: year + '-' + h.monthDay, name: h.name || 'Feriado Local', type: 'municipal' };
      }
      if (h.date && h.date.slice(0, 4) === String(year)) {
        return { date: h.date, name: h.name || 'Feriado Local', type: 'municipal' };
      }
      return null;
    }).filter(Boolean);

    var byDate = {};
    nat.forEach(function (h) { byDate[h.date] = h; });
    defMunicipal.forEach(function (h) { if (!byDate[h.date]) byDate[h.date] = h; });
    custom.forEach(function (h) { byDate[h.date] = h; });

    return Object.keys(byDate).map(function (k) { return byDate[k]; }).sort(function (a, b) {
      return a.date.localeCompare(b.date);
    });
  }

  function getHoliday(iso, customHolidays) {
    if (!iso) return null;
    var year = Number(iso.slice(0, 4));
    var list = getAllHolidaysForYear(year, customHolidays);
    for (var i = 0; i < list.length; i++) {
      if (list[i].date === iso) return list[i];
    }
    return null;
  }

  function isWorkingDay(iso, customHolidays) {
    if (isWeekend(iso)) return false;
    return !getHoliday(iso, customHolidays);
  }

  function calculateAbsenceDays(absence, customHolidays) {
    var days = eachDayBetween(absence.startDate, absence.endDate);
    var factor = (absence.period === 'morning' || absence.period === 'afternoon') ? 0.5 : 1;
    var calendarDays = days.length * factor;
    var workingDays = 0;
    for (var i = 0; i < days.length; i++) {
      if (isWorkingDay(days[i], customHolidays)) {
        workingDays += factor;
      }
    }
    return {
      rawDays: days.length,
      calendarDays: calendarDays,
      workingDays: workingDays,
      effectiveDays: workingDays,
      factor: factor
    };
  }

  function parseDatePT(str) {
    if (!str || typeof str !== 'string') return null;
    var s = str.trim();
    if (!s) return null;
    var pt = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    var y, m, d;
    if (pt) {
      d = Number(pt[1]);
      m = Number(pt[2]);
      y = Number(pt[3]);
    } else {
      var iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (!iso) return null;
      y = Number(iso[1]);
      m = Number(iso[2]);
      d = Number(iso[3]);
    }
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
      return null;
    }
    return y + '-' + pad2(m) + '-' + pad2(d);
  }

  function formatDatePT(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    if (p.length !== 3) return iso;
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function formatDateLongPT(iso) {
    var d = parseISO(iso);
    var w = WEEKDAYS_MON_FULL[weekdayMon0(iso)];
    return w + ', ' + d.getDate() + ' de ' + MONTH_NAMES[d.getMonth()] + ' de ' + d.getFullYear();
  }

  function formatNumberPT(val) {
    if (Math.abs(val - Math.round(val)) < 0.001) return String(Math.round(val));
    return val.toFixed(1).replace('.', ',');
  }

  App.Dates = {
    MONTH_NAMES: MONTH_NAMES,
    MONTH_SHORT: MONTH_SHORT,
    WEEKDAYS_MON_SHORT: WEEKDAYS_MON_SHORT,
    WEEKDAYS_MON_FULL: WEEKDAYS_MON_FULL,
    pad2: pad2,
    parseISO: parseISO,
    formatISO: formatISO,
    todayISO: todayISO,
    addDaysISO: addDaysISO,
    addMonthsISO: addMonthsISO,
    daysInMonth: daysInMonth,
    weekdayMon0: weekdayMon0,
    startOfWeekISO: startOfWeekISO,
    endOfWeekISO: endOfWeekISO,
    isWeekend: isWeekend,
    eachDayBetween: eachDayBetween,
    getPortugueseNationalHolidays: getPortugueseNationalHolidays,
    getDefaultMunicipalHolidays: getDefaultMunicipalHolidays,
    getAllHolidaysForYear: getAllHolidaysForYear,
    getHoliday: getHoliday,
    isWorkingDay: isWorkingDay,
    calculateAbsenceDays: calculateAbsenceDays,
    formatDatePT: formatDatePT,
    parseDatePT: parseDatePT,
    formatDateLongPT: formatDateLongPT,
    formatNumberPT: formatNumberPT
  };
})(window);
