(function (global) {
  'use strict';

  // Filtro por área reutilizável: botões «Todas / Área A–D / Coordenação/Direção» e,
  // opcionalmente, desdobramento por enfermaria (caixas de selecção das enfermarias da área escolhida).
  // Estado: { area: 'ALL' | 'A'..'D' | 'DIR', sectors: null | [ids], expanded: bool }
  // sectors === null significa «todas as enfermarias da área escolhida».
  var App = global.App = global.App || {};

  // Escolhas memorizadas neste dispositivo, por vista (chave opcional passada a create()).
  var PREFS_KEY = 'gpmi_area_filters_v1';

  function readPrefs() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(PREFS_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function persist(st) {
    if (!st || !st.storeKey || !global.localStorage) return;
    try {
      var all = readPrefs();
      all[st.storeKey] = { area: st.area, sectors: st.sectors, expanded: !!st.expanded };
      global.localStorage.setItem(PREFS_KEY, JSON.stringify(all));
    } catch (e) { /* ignorar */ }
  }

  function create(storeKey) {
    var st = { area: 'ALL', sectors: null, expanded: false, storeKey: storeKey || null };
    if (storeKey) {
      var saved = readPrefs()[storeKey];
      if (saved && typeof saved.area === 'string' && /^(ALL|[A-Z0-9]{1,3})$/.test(saved.area)) {
        st.area = saved.area;
        st.sectors = Array.isArray(saved.sectors) ? saved.sectors.filter(function (x) { return typeof x === 'string'; }) : null;
        st.expanded = !!saved.expanded;
      }
    }
    return st;
  }

  function visibleSectors() {
    return App.Store.Permissions.getVisibleSectors();
  }

  function areaSectors(st) {
    return visibleSectors().filter(function (s) {
      return st.area === 'ALL' || App.getSectorGroupKey(s.id) === st.area;
    });
  }

  function normalize(st) {
    var buttons = App.getAreaGroupButtons(visibleSectors());
    if (st.area !== 'ALL' && !buttons.some(function (b) { return b.id === st.area; })) {
      st.area = 'ALL';
      st.sectors = null;
    }
    if (st.sectors) {
      var ids = areaSectors(st).map(function (s) { return s.id; });
      st.sectors = st.sectors.filter(function (id) { return ids.indexOf(id) >= 0; });
      if (st.sectors.length === ids.length) st.sectors = null;
    }
    return buttons;
  }

  // Enfermarias permitidas pelo filtro (lista de objectos de sector).
  function allowedSectors(st) {
    var list = areaSectors(st);
    if (!st.sectors) return list;
    return list.filter(function (s) { return st.sectors.indexOf(s.id) >= 0; });
  }

  function allows(st, sectorId) {
    if (!st || (st.area === 'ALL' && !st.sectors)) return true;
    return allowedSectors(st).some(function (s) { return s.id === sectorId; });
  }

  function isActive(st) {
    return !!st && (st.area !== 'ALL' || !!st.sectors);
  }

  function summary(st) {
    if (!isActive(st)) return 'Todas as áreas';
    var label = st.area === 'ALL' ? 'Todas as áreas' : (st.area === 'DIR' ? 'Coordenação/Direção' : App.getAreaMeta(st.area).name);
    if (st.sectors) label += ' (' + allowedSectors(st).map(function (s) { return s.label; }).join(', ') + ')';
    return label;
  }

  function render(st, id) {
    var buttons = normalize(st);
    var list = areaSectors(st);
    if (buttons.length <= 1 && visibleSectors().length <= 1) return '';
    var key = App.escapeHtml(id);
    var seg = buttons.length > 1
      ? '<div class="segmented area-filter-seg" role="group" aria-label="Filtrar por área">' +
        '<button type="button" class="segmented-btn' + (st.area === 'ALL' ? ' active' : '') + '" data-af="' + key + '" data-af-area="ALL">Todas</button>' +
        buttons.map(function (b) {
          return '<button type="button" class="segmented-btn' + (st.area === b.id ? ' active' : '') + '" data-af="' + key + '" data-af-area="' + App.escapeHtml(b.id) + '">' +
            '<span class="team-area-dot" style="background:' + App.escapeHtml(b.color) + ';"></span>' + App.escapeHtml(b.label) + '</button>';
        }).join('') +
        '</div>'
      : '';
    var toggle = list.length > 1
      ? '<button type="button" class="btn btn-ghost btn-sm" data-af="' + key + '" data-af-toggle="1" aria-expanded="' + (st.expanded ? 'true' : 'false') + '">' +
        (st.expanded ? 'Ocultar enfermarias ▴' : 'Por enfermaria ▾') + (st.sectors && !st.expanded ? ' •' : '') + '</button>'
      : '';
    var pills = '';
    if (st.expanded && list.length > 1) {
      var all = !st.sectors;
      pills = '<div class="sector-checks area-filter-pills" role="group" aria-label="Enfermarias">' +
        '<label class="sector-check-pill' + (all ? ' checked' : '') + '"><input type="checkbox" data-af="' + key + '" data-af-all="1"' + (all ? ' checked' : '') + '> Todas</label>' +
        list.map(function (s) {
          var on = all || st.sectors.indexOf(s.id) >= 0;
          return '<label class="sector-check-pill' + (on ? ' checked' : '') + '"><input type="checkbox" data-af="' + key + '" data-af-sector="' + App.escapeHtml(s.id) + '"' + (on ? ' checked' : '') + '> ' + App.escapeHtml(s.label) + '</label>';
        }).join('') +
        '</div>';
    }
    return '<div class="area-filter no-print"><div class="cal-area-filter">' + seg + toggle + '</div>' + pills + '</div>';
  }

  function bind(container, st, id, onChangeRaw) {
    var onChange = function () { persist(st); onChangeRaw(); };
    var sel = '[data-af="' + id + '"]';
    Array.prototype.forEach.call(container.querySelectorAll(sel + '[data-af-area]'), function (btn) {
      btn.addEventListener('click', function () {
        st.area = btn.getAttribute('data-af-area');
        st.sectors = null;
        onChange();
      });
    });
    var tog = container.querySelector(sel + '[data-af-toggle]');
    if (tog) tog.addEventListener('click', function () { st.expanded = !st.expanded; onChange(); });
    var allBox = container.querySelector(sel + '[data-af-all]');
    if (allBox) allBox.addEventListener('change', function () { st.sectors = allBox.checked ? null : []; onChange(); });
    Array.prototype.forEach.call(container.querySelectorAll(sel + '[data-af-sector]'), function (box) {
      box.addEventListener('change', function () {
        var next = [];
        Array.prototype.forEach.call(container.querySelectorAll(sel + '[data-af-sector]'), function (b) {
          if (b.checked) next.push(b.getAttribute('data-af-sector'));
        });
        st.sectors = next;
        normalize(st);
        onChange();
      });
    });
  }

  function reset(st) {
    st.area = 'ALL';
    st.sectors = null;
    persist(st);
  }

  App.AreaFilter = {
    create: create, render: render, bind: bind, allows: allows, allowedSectors: allowedSectors,
    isActive: isActive, summary: summary, reset: reset
  };
})(window);
