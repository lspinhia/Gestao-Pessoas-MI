'use strict';

const fs = require('fs');
const os = require('os');
const vm = require('vm');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');

function createAppSandbox(initialStorage) {
  const storage = Object.assign({}, initialStorage || {});
  const sandbox = {
    window: null,
    self: null,
    globalThis: null,
    document: {
      addEventListener: function () {},
      removeEventListener: function () {},
      createElement: function () { return { style: {}, setAttribute: function () {}, getContext: function () { return null; } }; },
      createElementNS: function () { return { style: {}, setAttribute: function () {} }; }
    },
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
      setItem: function (k, v) { storage[k] = String(v); },
      removeItem: function (k) { delete storage[k]; }
    },
    navigator: { userAgent: 'node-test' },
    location: { href: 'http://localhost/' },
    atob: function (s) { return Buffer.from(s, 'base64').toString('binary'); },
    btoa: function (s) { return Buffer.from(s, 'binary').toString('base64'); },
    crypto: crypto.webcrypto,
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    Date: Date,
    Math: Math,
    JSON: JSON,
    Array: Array,
    Object: Object,
    String: String,
    Number: Number,
    Boolean: Boolean,
    RegExp: RegExp,
    Error: Error,
    Uint8Array: Uint8Array,
    TextEncoder: TextEncoder,
    TextDecoder: TextDecoder,
    ArrayBuffer: ArrayBuffer,
    DataView: DataView
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  function load(rel) {
    const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }

  load('vendor/jspdf.umd.min.js');
  load('vendor/jspdf.plugin.autotable.min.js');
  load('js/config.js');
  load('js/holidays.js');
  load('js/seed.js');
  load('js/store.js');
  load('js/lists.js');
  load('js/placement-check.js');
  load('js/vacations.js');
  load('js/duty.js');
  load('js/matrix-model.js');
  load('js/gantt-map.js');
  load('js/pdf-export.js');
  load('js/xlsx-export.js');
  load('js/ics-export.js');
  load('js/area-filter.js');
  load('js/views/calendars.js');
  load('js/views/ausencias.js');
  load('js/views/management.js');
  load('js/views/escalas.js');
  load('js/views/home.js');
  load('js/manual-content.js');
  load('js/manual.js');

  sandbox.App.Cloud = {
    isConfigured: function () { return false; },
    isSdkAvailable: function () { return false; }
  };

  return { sandbox, storage, load };
}

function makeMockContainer(html) {
  const mockElements = [];
  const regex = /<(button|tr|input|select|option|th|div|span)([^>]*)>/g;
  let m;
  while ((m = regex.exec(html)) !== null) {
    const tag = m[1];
    const attrStr = m[2];
    const attrs = { _tag: tag };
    const aRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
    let am;
    while ((am = aRe.exec(attrStr)) !== null) {
      if (am[1] === 'checked') attrs.checked = true;
      else if (am[1] === 'selected') attrs.selected = true;
      else attrs[am[1]] = am[2] !== undefined ? am[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&') : '';
    }
    mockElements.push({
      _attrs: attrs,
      _listeners: {},
      value: attrs.value || '',
      checked: !!attrs.checked,
      getAttribute: function (k) { return this._attrs[k] !== undefined ? this._attrs[k] : null; },
      addEventListener: function (ev, fn) {
        this._listeners[ev] = this._listeners[ev] || [];
        this._listeners[ev].push(fn);
      },
      trigger: function (ev, eObj) {
        const selfEl = this;
        (this._listeners[ev] || []).forEach(function (fn) {
          fn(eObj || { stopPropagation: function () {}, preventDefault: function () {}, target: selfEl });
        });
      }
    });
  }

  function matchesSelector(el, sel) {
    if (sel.startsWith('#')) return el._attrs.id === sel.slice(1);
    if (sel.startsWith('.')) return (el._attrs.class || '').split(/\s+/).indexOf(sel.slice(1)) >= 0;
    const mAttr = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
    if (mAttr) {
      const val = el._attrs[mAttr[1]];
      if (mAttr[2] !== undefined) return val === mAttr[2];
      return val !== undefined;
    }
    return false;
  }

  return {
    querySelectorAll: function (sel) { return mockElements.filter(function (el) { return matchesSelector(el, sel); }); },
    querySelector: function (sel) { return mockElements.find(function (el) { return matchesSelector(el, sel); }) || null; }
  };
}

function testVersionSync() {
  const cfgCode = fs.readFileSync(path.join(rootDir, 'js/config.js'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'desktop/package.json'), 'utf8'));
  const swCode = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
  const cfgMatch = cfgCode.match(/APP_VERSION:\s*'([^']+)'/);
  const swMatch = swCode.match(/CACHE_NAME\s*=\s*'gestao-pessoas-mi-v(\d+)'/);
  assert(cfgMatch && cfgMatch[1], 'APP_VERSION must exist in js/config.js');
  assert(swMatch && Number(swMatch[1]) >= 1, 'CACHE_NAME in sw.js must be bumped');
  assert.strictEqual(cfgMatch[1], pkg.version, 'js/config.js APP_VERSION must match desktop/package.json version');
  const relMatch = cfgCode.match(/APP_RELEASE_DATE:\s*'(\d{4})-(\d{2})-(\d{2})'/);
  assert(relMatch, 'APP_RELEASE_DATE (YYYY-MM-DD) must exist in js/config.js');
  const { sandbox } = createAppSandbox();
  const text = sandbox.App.getCopyrightText();
  assert.strictEqual(sandbox.App.CONFIG.COPYRIGHT_YEAR, Number(relMatch[1]), 'Copyright year must follow APP_RELEASE_DATE');
  assert.strictEqual(text, '© ' + relMatch[1] + ' Luís Santos Pinheiro - desenvolvido com Antigravity e Claude Code', 'Copyright text');
  assert(!/created with Antigravity/.test(fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8')), 'Old credit must be gone from index.html');
}

function testHolidaysAndWorkingDays() {
  const { sandbox } = createAppSandbox();
  const D = sandbox.App.Dates;

  const holidays2026 = D.getPortugueseNationalHolidays(2026);
  const dates2026 = holidays2026.map(function (h) { return h.date; });
  assert(dates2026.indexOf('2026-04-03') >= 0, '2026 Good Friday should be 2026-04-03');
  assert(dates2026.indexOf('2026-04-05') >= 0, '2026 Easter should be 2026-04-05');
  assert(dates2026.indexOf('2026-06-04') >= 0, '2026 Corpus Christi should be 2026-06-04');

  const mun2026 = D.getDefaultMunicipalHolidays(2026);
  assert(mun2026.some(function (h) { return h.date === '2026-06-13'; }), 'Santo António should be 2026-06-13');

  // Week with 2026-06-10 (Portugal Day, Wednesday): Mon-Fri = 4 working days
  const fullCalc = D.calculateAbsenceDays({
    startDate: '2026-06-08',
    endDate: '2026-06-12',
    period: 'full'
  }, []);
  assert.strictEqual(fullCalc.workingDays, 4, 'Week of 2026-06-08..12 should have 4 working days (10 Jun holiday)');

  // Half day on working day = 0.5
  const halfCalc = D.calculateAbsenceDays({
    startDate: '2026-06-08',
    endDate: '2026-06-08',
    period: 'morning'
  }, []);
  assert.strictEqual(halfCalc.workingDays, 0.5, 'Morning period on 1 working day should be 0.5');

  // Custom recurring holiday removes 1 working day
  const customCalc = D.calculateAbsenceDays({
    startDate: '2026-06-08',
    endDate: '2026-06-12',
    period: 'full'
  }, [{ monthDay: '06-09', name: 'Feriado Serviço' }]);
  assert.strictEqual(customCalc.workingDays, 3, 'Custom recurring holiday on 06-09 should reduce working days to 3');
}

function testPermissionsAndSectorIsolation() {
  const sampleData = {
    members: [
      { id: 'coord1', title: 'Dr.', name: 'Ana Coord', email: 'ana@x.pt', sector: 'Coord. C', category: 'Especialista', role: 'administrador', vacationAllowance: 22, active: true },
      { id: 'gest1', title: 'Dr.', name: 'Bruno Gestor', email: 'bruno@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'gestor_sector', vacationAllowance: 22, active: true },
      { id: 'plus1', title: 'Dr.ª', name: 'Carla Plus', email: 'carla@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'membro_plus', vacationAllowance: 22, active: true },
      { id: 'mem1', title: 'Dr.', name: 'Diogo Interno', email: 'diogo@x.pt', sector: 'Med. 1-D', category: 'Interno Formação Específica', role: 'membro', vacationAllowance: 22, active: true },
      { id: 'mem2', title: 'Dr.ª', name: 'Eva Outro', email: 'eva@x.pt', sector: 'Med. 2-A', category: 'Especialista', role: 'membro_plus', vacationAllowance: 22, active: true }
    ],
    absences: [
      { id: 'ab_coord', memberId: 'coord1', startDate: '2026-05-04', endDate: '2026-05-04', reason: 'Férias', period: 'full', status: 'aprovada' },
      { id: 'ab_mem1', memberId: 'mem1', startDate: '2026-05-04', endDate: '2026-05-04', reason: 'Férias', period: 'full', status: 'pendente' },
      { id: 'ab_plus1', memberId: 'plus1', startDate: '2026-05-04', endDate: '2026-05-04', reason: 'Férias', period: 'full', status: 'aprovada' },
      { id: 'ab_mem2', memberId: 'mem2', startDate: '2026-05-04', endDate: '2026-05-04', reason: 'Férias', period: 'full', status: 'aprovada' }
    ],
    internRotations: [],
    internEvaluations: [],
    coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'coord1'
  };

  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  App.Store.init();

  // Coordenador sees all 5 sectors and all 5 members
  assert.strictEqual(App.Store.Permissions.getVisibleSectors().length, App.CONFIG.SECTORS.length, 'Coordinator sees all sectors');
  assert.strictEqual(App.Store.getActiveMembers().length, 5, 'Coordinator sees all 5 members');

  // Gestor de Sector (1-D) sees only 1-D (excluding Coordenação and 2-A)
  App.Store.setDemoUser('gest1');
  assert.deepStrictEqual(Array.from(App.Store.Permissions.getVisibleSectors()).map(function (s) { return s.id; }), ['Med. 1-D'], 'Gestor sees only own sector');
  const gestorVisibleIds = Array.from(App.Store.getActiveMembers()).map(function (m) { return m.id; }).sort();
  assert.deepStrictEqual(gestorVisibleIds, ['gest1', 'mem1', 'plus1'], 'Gestor sees only 1-D non-coordinators');
  assert.strictEqual(App.Store.Permissions.canApproveAbsence(sampleData.absences[1]), true, 'Gestor can approve 1-D pending request');

  // Membro Plus (1-D) sees 1-D non-coordinators, cannot approve
  App.Store.setDemoUser('plus1');
  assert.deepStrictEqual(Array.from(App.Store.getActiveMembers()).map(function (m) { return m.id; }).sort(), ['gest1', 'mem1', 'plus1'], 'Membro Plus sees 1-D non-coordinators');
  assert.strictEqual(App.Store.Permissions.canApproveAbsence(sampleData.absences[1]), false, 'Membro Plus cannot approve');

  // Membro Clássico (mem1, 1-D) sees only self nominally, while aggregate includes 1-D
  App.Store.setDemoUser('mem1');
  assert.deepStrictEqual(Array.from(App.Store.getActiveMembers()).map(function (m) { return m.id; }), ['mem1'], 'Membro Clássico sees only own nominal record');
  assert.strictEqual(App.Store.getAggregateActiveMembers().length, 3, 'Membro Clássico aggregate sees all 3 non-coordinators in 1-D');
}

function testCalendarsAndPdfExports() {
  const sampleData = {
    members: [
      { id: 'm1', title: 'Dr.', name: 'Ana Silva', email: 'ana@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'administrador', vacationAllowance: 22, active: true },
      { id: 'm2', title: 'Dr.', name: 'Bruno Costa', email: 'bruno@x.pt', sector: 'Med. 1-D', category: 'Interno Formação Específica', role: 'membro', vacationAllowance: 22, active: true },
      { id: 'm3', title: 'Dr.ª', name: 'Carla Dias', email: 'carla@x.pt', sector: 'Med. 2-A', category: 'Especialista', role: 'gestor_sector', vacationAllowance: 22, active: true },
      { id: 'm4', title: 'Dr.', name: 'Diogo Neves', email: 'diogo@x.pt', sector: 'Med. 2-A', category: 'Interno Formação Geral', role: 'membro', vacationAllowance: 22, active: true }
    ],
    absences: [
      { id: 'a1', memberId: 'm1', startDate: '2026-07-10', endDate: '2026-07-10', reason: 'Férias', period: 'full', status: 'aprovada', notes: '' },
      { id: 'a2', memberId: 'm2', startDate: '2025-07-10', endDate: '2025-07-10', reason: 'Estágio', period: 'full', status: 'aprovada', notes: '' }
    ],
    internRotations: [],
    internEvaluations: [],
    coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'm1'
  };

  const { sandbox, storage, load } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  App.Store.init();
  const C = App.Views.Calendars;

  // Annual heatmap month click -> Mensal
  C.setSubView('anual');
  const cHeat = makeMockContainer(C.render());
  C.bind(cHeat, function () {});
  cHeat.querySelector('[data-open-month]').trigger('click');
  assert(C.render().indexOf('month-grid-wrap') >= 0, 'Clicking month in Annual heatmap opens Mensal');

  // Annual Gantt month click + person click
  C.setSubView('anual');
  const cAnnual = makeMockContainer(C.render());
  C.bind(cAnnual, function () {});
  cAnnual.querySelectorAll('[data-annual-mode]').find(function (b) { return b.getAttribute('data-annual-mode') === 'gantt'; }).trigger('click');
  const htmlGantt = C.render();
  assert(htmlGantt.indexOf('gantt-month-jump-btn') >= 0, 'Annual Gantt renders clickable month headers');
  const cGantt = makeMockContainer(htmlGantt);
  C.bind(cGantt, function () {});
  assert(cGantt.querySelector('[data-jump-member]'), 'People in the Gantt lead to their list of absences');

  // Mensal (Resumo) & Semanal 2-level collapsible grouping
  C.setSubView('mensal_resumo');
  const htmlSum = C.render();
  assert(htmlSum.indexOf('mp-group-row') >= 0 && htmlSum.indexOf('mp-subgroup-row') >= 0, 'Mensal Resumo renders nested groups');
  assert(htmlSum.indexOf('data-lvl-sel="nom|0"') >= 0, 'Nominal matrix offers level selectors');
  const cSum = makeMockContainer(htmlSum);
  C.bind(cSum, function () {});
  cSum.querySelectorAll('[data-nom-toggle]').find(function (el) { return el.getAttribute('data-nom-toggle').indexOf('/sector=') >= 0; }).trigger('click');
  assert(C.render().indexOf('aria-expanded="false"') >= 0, 'Mensal Resumo subgroup collapses');
  // Nominal: Categoria como único nível
  const cSum2 = makeMockContainer(C.render());
  C.bind(cSum2, function () {});
  const nomSel1 = cSum2.querySelector('[data-lvl-sel="nom|0"]');
  nomSel1.value = 'category'; nomSel1.trigger('change');
  const cSum3 = makeMockContainer(C.render());
  C.bind(cSum3, function () {});
  ['1', '2'].forEach(function (i) { const sl = cSum3.querySelector('[data-lvl-sel="nom|' + i + '"]'); sl.value = ''; sl.trigger('change'); });
  const htmlNomCat = C.render();
  assert(htmlNomCat.indexOf('data-nom-toggle="category=Especialista"') >= 0 && htmlNomCat.indexOf('mp-subgroup-row') < 0, 'Nominal with a single Categoria level');

  C.setSubView('semanal');
  const htmlWk = C.render();
  assert(htmlWk.indexOf('mp-group-row') >= 0 && htmlWk.indexOf('mp-subgroup-row') >= 0, 'Semanal renders 2-level groups');
  assert(htmlWk.indexOf('id="wk-toggle-all"') >= 0, 'Semanal renders toggle-all button');
  const cWk = makeMockContainer(htmlWk);
  C.bind(cWk, function () {});
  cWk.querySelector('#wk-toggle-all').trigger('click');
  assert(C.render().indexOf('aria-expanded="false"') >= 0, 'Semanal #wk-toggle-all collapses all groups');

  // Verify calendar prefs persisted in localStorage and restored on reload
  const rawPrefs = storage[App.CONFIG.CALENDAR_PREFS_KEY];
  assert(rawPrefs, 'Calendar preferences should be saved to localStorage');
  const parsedPrefs = JSON.parse(rawPrefs);
  assert.strictEqual(parsedPrefs.subView, 'semanal', 'Saved subView should match');

  load('js/views/calendars.js'); // reload module cleanly against same localStorage
  assert(App.Views.Calendars.render().indexOf('id="wk-toggle-all"') >= 0, 'Reloaded Calendars restores persisted semanal view');

  // Test PDF generation (Weekly 2-level + Monthly Summary 2-page) with zero width overflow warnings
  const savedPdfs = [];
  const pdfWarnings = [];
  const origWarn = sandbox.console.warn;
  const origLog = sandbox.console.log;
  sandbox.console.warn = function () {
    const msg = Array.prototype.slice.call(arguments).join(' ');
    if (msg.indexOf('could not fit page') >= 0) pdfWarnings.push(msg);
  };
  sandbox.console.log = function () {
    const msg = Array.prototype.slice.call(arguments).join(' ');
    if (msg.indexOf('could not fit page') >= 0) pdfWarnings.push(msg);
  };
  try {
    const JsPdfCtor = (sandbox.jspdf && sandbox.jspdf.jsPDF) || sandbox.jsPDF;
    JsPdfCtor.API.save = function (filename) {
      savedPdfs.push({ filename: filename, pages: this.getNumberOfPages(), bytes: this.output('arraybuffer').byteLength });
    };
    App.PdfExport.exportWeeklyPDF('2026-07-06', 'sector', { filters: { sectors: ['Med. 1-D', 'Med. 2-A'], category: 'ALL', memberId: 'ALL' }, reason: 'ALL', includePending: true });
    const days = Array.from({ length: 31 }, function (_, idx) {
      return '2026-07-' + String(idx + 1).padStart(2, '0');
    });
    const snapshots = days.map(function (iso) { return App.Store.getDaySnapshot(iso, { includePending: true, reason: 'ALL', filters: { sectors: ['Med. 1-D', 'Med. 2-A'], category: 'ALL', memberId: 'ALL' } }); });
    App.PdfExport.exportMonthlySummaryPDF({ year: 2026, month: 6, days: days, snapshots: snapshots }, { filters: { sectors: ['Med. 1-D', 'Med. 2-A'], category: 'ALL', memberId: 'ALL' }, reason: 'ALL', includePending: true });
    const yDays = [];
    for (let dd = new Date(Date.UTC(2026, 0, 1)); dd.getUTCFullYear() === 2026; dd.setUTCDate(dd.getUTCDate() + 1)) yDays.push(dd.toISOString().slice(0, 10));
    const ySnaps = yDays.map(function (iso) { return App.Store.getDaySnapshot(iso, { includePending: true, reason: 'ALL', filters: { sectors: ['Med. 1-D', 'Med. 2-A'], category: 'ALL', memberId: 'ALL' } }); });
    App.PdfExport.exportAnnualAggregatedPDF(App.Matrix.buildAnnualAggregated({ year: 2026, days: yDays, snapshots: ySnaps }, {}), { filters: { sectors: ['Med. 1-D', 'Med. 2-A'], category: 'ALL', memberId: 'ALL' }, reason: 'ALL', includePending: true });
  } finally {
    sandbox.console.warn = origWarn;
    sandbox.console.log = origLog;
  }

  assert.strictEqual(pdfWarnings.length, 0, '31-day Monthly Summary and Annual PDFs must have zero width overflow warnings: ' + pdfWarnings.join('; '));
  assert.strictEqual(savedPdfs.length, 3, 'Weekly, Monthly Summary and Annual Aggregated PDFs should generate without errors');
  assert(savedPdfs[1].pages >= 5, 'Monthly Summary PDF: one page per block (4) + person matrix');
  assert(savedPdfs[2].pages >= 4, 'Annual PDF: one page per block');
}

function testAggregatedMatrices() {
  const sampleData = {
    members: [
      { id: 'm1', title: 'Dr.', name: 'Ana Silva', email: 'ana@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'administrador', vacationAllowance: 22, active: true },
      { id: 'm2', title: 'Dr.', name: 'Bruno Costa', email: 'bruno@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'membro', vacationAllowance: 22, active: true },
      { id: 'm3', title: 'Dr.ª', name: 'Carla Dias', email: 'carla@x.pt', sector: 'Med. 2-A', category: 'Especialista', role: 'membro', vacationAllowance: 22, active: true },
      { id: 'm4', title: 'Dr.', name: 'Diogo Neves', email: 'diogo@x.pt', sector: 'Med. 3-B', category: 'Interno Formação Geral', role: 'membro', vacationAllowance: 22, active: true }
    ],
    absences: [
      // Ana: férias toda a semana de 6 a 10 de Julho de 2026 (5 dias úteis); Bruno: manhã de 7/7.
      { id: 'a1', memberId: 'm1', startDate: '2026-07-06', endDate: '2026-07-10', reason: 'Férias', period: 'full', status: 'aprovada', notes: '' },
      { id: 'a2', memberId: 'm2', startDate: '2026-07-07', endDate: '2026-07-07', reason: 'Formação', period: 'morning', status: 'aprovada', notes: '' }
    ],
    internRotations: [],
    internEvaluations: [],
    coverageRules: [{ id: 'r1', sector: 'Med. 1-D', category: 'Especialista', minPresent: 2 }],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'm1'
  };
  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  App.Store.init();
  const M = App.Matrix;
  const flt = { sectors: App.CONFIG.SECTORS.map(function (s) { return s.id; }), category: 'ALL', memberId: 'ALL' };
  const days = Array.from({ length: 31 }, function (_, i) { return '2026-07-' + String(i + 1).padStart(2, '0'); });
  const snaps = days.map(function (iso) { return App.Store.getDaySnapshot(iso, { includePending: true, reason: 'ALL', filters: flt }); });
  assert(Array.isArray(snaps[0].memberRows) && snaps[0].memberRows.length === 4, 'Snapshot exposes anonymous per-person rows');

  // Mensal, Área › Sector › Categoria
  const mm = M.buildMonthlyAggregated({ year: 2026, month: 6, days: days, snapshots: snaps }, { levels: ['area', 'sector', 'category'] });
  assert.strictEqual(mm.workingDays, 23, 'July 2026 has 23 working days');
  const pNodes = mm.rows.filter(function (r) { return r.type === 'node' && r.block === 'P'; });
  const secC = pNodes.find(function (r) { return r.key === 'area=C/sector=Med. 1-D'; });
  const catC = pNodes.find(function (r) { return r.key === 'area=C/sector=Med. 1-D/category=Especialista'; });
  const areaC = pNodes.find(function (r) { return r.key === 'area=C'; });
  assert(secC && catC && areaC, 'Nested nodes exist for Área C › Med. 1-D › Especialista');
  // 7 de Julho (índice 6): Ana ausente, Bruno meio-dia -> 0,5 presentes no sector
  assert.strictEqual(secC.cells[6].v, 0.5, 'Sector present FTE on 7 July');
  assert.strictEqual(catC.cells[6].alert, 'red', 'Exact rule row (sector + category) is red');
  assert.strictEqual(secC.cells[6].alert, 'amber', 'Sector subtotal above the rule is amber');
  assert.strictEqual(areaC.cells[6].alert, 'amber', 'Area subtotal is amber');
  const areaA = pNodes.find(function (r) { return r.key === 'area=A'; });
  assert(areaA && !areaA.cells[6].alert, 'Other areas carry no alert');
  // Média dos dias úteis: 2 pessoas x 23 dias = 46; ausências = 5 + 0,5 -> presentes 40,5 / 23 = 1,76 -> 1,8
  assert.strictEqual(secC.avg.v, 1.8, 'Working-day mean for the sector');
  const totP = mm.rows.find(function (r) { return r.type === 'total' && r.block === 'P'; });
  assert.strictEqual(totP.cells[4].v, 4, 'Weekend day counts everyone as present (raw daily value)');
  // Recolher: a área recolhida esconde os seus sectores em todos os blocos
  const mmC = M.buildMonthlyAggregated({ year: 2026, month: 6, days: days, snapshots: snaps }, { levels: ['area', 'sector', 'category'], collapsed: { 'area=C': true } });
  assert(!mmC.rows.some(function (r) { return r.key && r.key.indexOf('area=C/') === 0; }), 'Collapsed area hides its children');
  assert(mmC.levelKeys[1].indexOf('area=C/sector=Med. 1-D') >= 0, 'Level keys still list hidden groups');
  // Só Categoria: alerta da regra fica âmbar (sem linha exacta)
  const mcat = M.buildMonthlyAggregated({ year: 2026, month: 6, days: days, snapshots: snaps }, { levels: ['category', '', ''] });
  const espRow = mcat.rows.find(function (r) { return r.type === 'node' && r.block === 'P' && r.key === 'category=Especialista'; });
  assert.strictEqual(espRow.cells[6].alert, 'amber', 'Category-only view marks the rule as amber');
  assert.strictEqual(M.sanitizeLevels(['sector', 'sector', 'xx']).join(','), 'sector,,', 'Levels are de-duplicated and validated');
  // Pop-ups com nomes (2.16.0)
  const ri = function (model, block, key) { return model.rows.findIndex(function (r) { return r.block === block && r.key === key; }); };
  const tipP = M.cellTipHtml(mm, ri(mm, 'P', 'area=C/sector=Med. 1-D'), 6);
  assert(tipP.indexOf('Bruno Costa') >= 0 && tipP.indexOf('só de tarde') >= 0 && tipP.indexOf('Ana Silva') < 0, 'Present tip lists Bruno (afternoon only), not Ana: ' + tipP);
  assert(tipP.indexOf('rt-alert') >= 0, 'Tip carries the coverage alert');
  const tipA = M.cellTipHtml(mm, ri(mm, 'A', 'area=C/sector=Med. 1-D'), 6);
  assert(tipA.indexOf('Ana Silva') >= 0 && tipA.indexOf('Férias') >= 0 && tipA.indexOf('Bruno Costa') >= 0 && tipA.indexOf('(manhã)') >= 0, 'Absent tip lists names, reason and half day: ' + tipA);
  const tipAvg = M.cellTipHtml(mm, ri(mm, 'A', 'area=C/sector=Med. 1-D'), 'avg');
  assert(/Ana Silva.*\(5\)/.test(tipAvg), 'Average tip shows days per person: ' + tipAvg);

  // Anual
  const yDays = [];
  for (let dd = new Date(Date.UTC(2026, 0, 1)); dd.getUTCFullYear() === 2026; dd.setUTCDate(dd.getUTCDate() + 1)) yDays.push(dd.toISOString().slice(0, 10));
  const ySnaps = yDays.map(function (iso) { return App.Store.getDaySnapshot(iso, { includePending: true, reason: 'ALL', filters: flt }); });
  const ym = M.buildAnnualAggregated({ year: 2026, days: yDays, snapshots: ySnaps }, { levels: ['area', 'sector', 'category'] });
  assert.strictEqual(ym.columns.length, 12, 'Annual matrix has 12 month columns');
  const ySec = ym.rows.find(function (r) { return r.type === 'node' && r.block === 'P' && r.key === 'area=C/sector=Med. 1-D'; });
  assert.strictEqual(ySec.cells[6].v, 1.8, 'July column = mean of July working days');
  assert.strictEqual(ySec.cells[0].v, 2, 'January column without absences = 2');
  const totalWd = ym.workingDays;
  assert(totalWd > 240 && totalWd < 260, 'Year working days computed: ' + totalWd);
  const expectedYear = Math.round(((2 * totalWd - 5.5) / totalWd) * 10) / 10;
  assert.strictEqual(ySec.avg.v, expectedYear, 'Annual mean over all working days of the year');
  const alertRow = ym.rows.find(function (r) { return r.block === 'L' && r.type === 'total'; });
  assert(alertRow && alertRow.cells[6].v === 5, 'July shows 5 days with coverage alert');
  assert.strictEqual(alertRow.avg.v, 5, 'Annual total of alert days');
  const tipY = M.cellTipHtml(ym, ym.rows.findIndex(function (r) { return r.block === 'A' && r.key === 'area=C/sector=Med. 1-D'; }), 6);
  assert(/Ana Silva.*\(5\)/.test(tipY) && tipY.indexOf('Férias 5') >= 0, 'Annual month tip shows absence days and reasons: ' + tipY);
  const tipL = M.cellTipHtml(ym, ym.rows.indexOf(alertRow), 6);
  assert(tipL.indexOf('06/07/2026') >= 0, 'Alert-days tip lists the dates: ' + tipL);

  // Matriz anual com nomes (2.17.1): iniciais mês a mês, só quem tem mais de 10 dias úteis no mês.
  assert.strictEqual(M.initialsOf('Dr.ª Maria da Silva dos Santos'), 'MSS', 'Initials skip title and particles');
  ym.withNames = true;
  const yLeaf = M.namesRowIndexes(ym).find(function (i) { return ym.rows[i].block === 'P' && M.namesByColumn(ym, i)[0].length; });
  assert(yLeaf !== undefined, 'Annual names rows exist');
  const yAbs = M.namesRowIndexes(ym).filter(function (i) { return ym.rows[i].block === 'A'; });
  assert(yAbs.every(function (i) { return M.namesByColumn(ym, i)[6].length === 0; }), 'Absences of 5 days (≤ 10) not named in July');
  assert(M.initialsLegend(ym).length > 0 && M.initialsLegend(ym).every(function (e) { return e.initials && e.name.indexOf('Dr') !== 0; }), 'Legend maps initials to names');
  delete ym.withNames;
  // Matriz mensal (2.17.2): iniciais em cada dia, com ½ nos meios-dias.
  mm.withNames = true;
  const mAbs = M.namesRowIndexes(mm).filter(function (i) { return mm.rows[i].block === 'A'; });
  const dayCells = [].concat.apply([], mAbs.map(function (i) { return Array.from(M.namesByColumn(mm, i)[6]); }));
  assert(dayCells.indexOf('AS') >= 0 && dayCells.some(function (x) { return x === 'BC½'; }), 'Daily initials with half-day mark: ' + dayCells.join(','));
  assert(M.initialsLegend(mm).some(function (e) { return e.initials === 'BC'; }), 'Monthly legend includes half-day people');
  const wkCol = mm.columns.findIndex(function (c) { return c.weekend; });
  assert(wkCol >= 0 && M.namesRowIndexes(mm).every(function (i) { return M.namesByColumn(mm, i)[wkCol].length === 0; }), 'No initials on weekends');
  delete mm.withNames;

  // Nomes nas exportações (2.17.0): linha «Pessoas» sob as linhas mais finas de Presentes e Ausentes.
  assert(M.hasNamedPeople(mm), 'Model has named people for an admin');
  const idxs = M.namesRowIndexes(mm);
  assert(idxs.length > 0 && idxs.every(function (i) { return ['P', 'A'].indexOf(mm.rows[i].block) >= 0; }), 'Names only under Presentes/Ausentes rows');
  const absLeaf = idxs.find(function (i) { return mm.rows[i].block === 'A' && /Ana Silva/.test(M.peopleText(mm, i)); });
  assert(absLeaf !== undefined && /Ana Silva \(5: Férias 5\)/.test(M.peopleText(mm, absLeaf)), 'Absent names text with days and reason: ' + (absLeaf !== undefined ? M.peopleText(mm, absLeaf) : ''));

  // Vista: separador anual, clique num mês abre a Matriz Mensal Agregada
  const C = App.Views.Calendars;
  C.setSubView('mensal_resumo');
  const c0 = makeMockContainer(C.render());
  C.bind(c0, function () {});
  c0.querySelector('[data-month-tab="anual"]').trigger('click');
  const htmlYear = C.render();
  assert(htmlYear.indexOf('Matriz Anual Agregada') >= 0 && htmlYear.indexOf('data-open-agg-month') >= 0, 'Annual aggregated tab renders');
  assert(htmlYear.indexOf('Dias com alerta') >= 0, 'Annual tab shows alert-days row');
  const c1 = makeMockContainer(htmlYear);
  C.bind(c1, function () {});
  c1.querySelector('[data-agg-toggle]').trigger('click');
  assert(C.render().indexOf('aria-expanded="false"') >= 0, 'Annual group collapses');
  const c2 = makeMockContainer(C.render());
  C.bind(c2, function () {});
  c2.querySelector('[data-lvl-act="agg|all|expand"]').trigger('click');
  const c3 = makeMockContainer(C.render());
  C.bind(c3, function () {});
  c3.querySelectorAll('[data-open-agg-month]')[6].trigger('click');
  const htmlMonthAgg = C.render();
  assert(htmlMonthAgg.indexOf('Matriz Mensal Agregada</h3>') >= 0 && htmlMonthAgg.indexOf('id="summary-export-csv"') >= 0, 'Clicking a month opens the monthly aggregated tab');
  assert(htmlMonthAgg.indexOf('alert-cell') >= 0, 'Monthly aggregated shows alert cells');
}

async function testSectorCorrectionVsMove() {
  const iso = function (offset) { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
  const sampleData = {
    members: [
      { id: 'dir', title: 'Dr.', name: 'Director', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'cat', title: 'Dr.ª', name: 'Catarina Teste', sector: 'Med. 3-B', category: 'Especialista', role: 'membro', active: true },
      { id: 'mov', title: 'Dr.', name: 'Rui Teste', sector: 'Med. 1-D', category: 'Especialista', role: 'membro', active: true }
    ],
    assignments: [
      { id: 'c1', memberId: 'cat', sectorId: 'Med. 1-A', startDate: iso(-400), endDate: iso(-201) },
      { id: 'c2', memberId: 'cat', sectorId: 'Med. 3-B', startDate: iso(-200), endDate: null },
      { id: 'r1', memberId: 'mov', sectorId: 'Med. 1-D', startDate: iso(-300), endDate: null }
    ],
    absences: [], internRotations: [], internEvaluations: [], coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'dir'
  };
  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const S = sandbox.App.Store;
  S.init();
  const base = function (id, sector, change) {
    const m = S.getMemberById(id);
    return { id: id, title: m.title, name: m.name, sector: sector, category: m.category, role: m.role, sectorChange: change };
  };
  // Correção: a colocação actual passa a Med. 2-B desde o seu início; a anterior (Med. 1-A) fica intacta.
  await S.saveMember(base('cat', 'Med. 2-B', { mode: 'correction' }));
  const hc = S.getMemberAssignments('cat');
  assert.strictEqual(hc.length, 2, 'Correction keeps the number of placements');
  assert.strictEqual(hc[1].sectorId, 'Med. 2-B', 'Current placement corrected');
  assert.strictEqual(hc[1].startDate, iso(-200), 'Corrected placement keeps its start date');
  assert.strictEqual(hc[0].sectorId, 'Med. 1-A', 'Earlier placement untouched');
  assert.strictEqual(S.getMemberById('cat').sector, 'Med. 2-B', 'Current ward follows the correction');
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('cat'), iso(-30)), 'Med. 2-B', 'Past days count in the corrected ward');
  // Mudança com data passada: até à véspera na enfermaria antiga, depois na nova.
  await S.saveMember(base('mov', 'Med. 2-D', { mode: 'move', date: iso(-10) }));
  const hm = S.getMemberAssignments('mov');
  assert.strictEqual(hm.length, 2, 'Move creates a new placement');
  assert.strictEqual(hm[0].endDate, iso(-11), 'Previous placement ends the day before');
  assert.strictEqual(hm[1].sectorId, 'Med. 2-D');
  assert.strictEqual(S.getMemberById('mov').sector, 'Med. 2-D');
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('mov'), iso(-20)), 'Med. 1-D');
  // Mudança com data anterior ao início da colocação actual é recusada.
  await assert.rejects(S.saveMember(base('mov', 'Med. 1-A', { mode: 'move', date: iso(-50) })), /posterior ao início/);
  // Sem escolha (compatibilidade): comporta-se como antes, mudança a partir de hoje.
  await S.saveMember(base('mov', 'Med. 1-A'));
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('mov'), iso(0)), 'Med. 1-A');
}

async function testPlacementCheck() {
  const iso = function (offset) { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
  const sampleData = {
    members: [
      { id: 'dir', title: 'Dr.', name: 'Director', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'auto', title: 'Dr.ª', name: 'Auto Mudança', sector: 'Med. 2-B', category: 'Especialista', role: 'membro', active: true },
      { id: 'conf', title: 'Dr.', name: 'Mudança Real', sector: 'Med. 2-D', category: 'Especialista', role: 'membro', active: true },
      { id: 'diff', title: 'Dr.', name: 'Ficha Diferente', sector: 'Med. 1-A', category: 'Especialista', role: 'membro', active: true },
      { id: 'gap', title: 'Dr.', name: 'Com Intervalo', sector: 'Med. 1-B', category: 'Especialista', role: 'membro', active: true },
      { id: 'ok', title: 'Dr.', name: 'Tudo Certo', sector: 'Med. 1-C', category: 'Especialista', role: 'membro', active: true }
    ],
    assignments: [
      { id: 'a1', memberId: 'auto', sectorId: 'Med. 3-B', startDate: iso(-300), endDate: iso(-11), notes: 'Colocação inicial' },
      { id: 'a2', memberId: 'auto', sectorId: 'Med. 2-B', startDate: iso(-10), endDate: null, notes: 'Mudança de enfermaria' },
      { id: 'b1', memberId: 'conf', sectorId: 'Med. 3-C', startDate: iso(-300), endDate: iso(-6), notes: '' },
      { id: 'b2', memberId: 'conf', sectorId: 'Med. 2-D', startDate: iso(-5), endDate: null, notes: 'Mudança de enfermaria' },
      { id: 'd1', memberId: 'diff', sectorId: 'Med. 2-F', startDate: iso(-100), endDate: null, notes: '' },
      { id: 'g1', memberId: 'gap', sectorId: 'Med. 1-B', startDate: iso(-100), endDate: iso(-50), notes: '' },
      { id: 'g2', memberId: 'gap', sectorId: 'Med. 1-B', startDate: iso(-40), endDate: null, notes: '' },
      { id: 'o1', memberId: 'ok', sectorId: 'Med. 1-C', startDate: iso(-100), endDate: null, notes: 'Mudança de enfermaria (data indicada na ficha)' }
    ],
    absences: [], internRotations: [], internEvaluations: [], coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'dir'
  };
  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  const S = App.Store;
  S.init();
  S.getMemberById('diff').sector = 'Med. 1-A'; // simula ficha desfasada do histórico
  const PC = App.PlacementCheck;
  const issues = PC.run();
  const byMember = function (id) { return Array.from(issues.filter(function (i) { return i.member.id === id; }).map(function (i) { return i.type; })); };
  assert.deepStrictEqual(byMember('auto'), ['por-confirmar'], 'Automatic move flagged for confirmation');
  assert.deepStrictEqual(byMember('diff'), ['actual-diferente'], 'Ficha vs history mismatch flagged');
  assert.deepStrictEqual(byMember('gap'), ['intervalo'], 'Gap between placements flagged');
  assert.deepStrictEqual(byMember('ok'), [], 'Coherent history not flagged');

  // «Foi correção»: o período anterior passa à nova enfermaria e a mudança desaparece.
  const autoIssue = issues.find(function (i) { return i.member.id === 'auto'; });
  await PC.treatAsCorrection(autoIssue.assignmentId, autoIssue.prevId);
  const ha = S.getMemberAssignments('auto');
  assert.strictEqual(ha.length, 1, 'Correction merges the two placements');
  assert.strictEqual(ha[0].sectorId, 'Med. 2-B');
  assert.strictEqual(ha[0].endDate, null);
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('auto'), iso(-100)), 'Med. 2-B', 'Past days now count in the corrected ward');

  // «Foi mudança»: fica confirmada e deixa de ser assinalada; o histórico não muda.
  const confIssue = PC.run().find(function (i) { return i.member.id === 'conf'; });
  await PC.confirmMove(confIssue.assignmentId);
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('conf'), iso(-100)), 'Med. 3-C', 'Confirmed move keeps the earlier ward');

  // Fechar intervalo e acertar ficha.
  const gapIssue = PC.run().find(function (i) { return i.member.id === 'gap'; });
  await PC.closeGap(gapIssue.assignmentId, gapIssue.prevId);
  const diffIssue = PC.run().find(function (i) { return i.member.id === 'diff'; });
  await PC.syncCurrent(diffIssue.assignmentId);
  assert.strictEqual(S.getMemberById('diff').sector, 'Med. 2-F', 'Ficha follows the current placement');
  assert.strictEqual(PC.run().length, 0, 'No issues left after the fixes');

}

async function testMonthlySummaryXlsx() {
  const sampleData = {
    members: [
      { id: 'm1', title: 'Dr.', name: 'Ana Silva', email: 'ana@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'administrador', vacationAllowance: 22, active: true },
      { id: 'm2', title: 'Dr.', name: 'Bruno Costa', email: 'bruno@x.pt', sector: 'Med. 2-A', category: 'Interno Formação Específica', role: 'membro', vacationAllowance: 22, active: true }
    ],
    absences: [
      { id: 'a1', memberId: 'm1', startDate: '2026-07-10', endDate: '2026-07-10', reason: 'Férias', period: 'full', status: 'aprovada', notes: '' }
    ],
    internRotations: [],
    internEvaluations: [],
    coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'm1'
  };
  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const sheetsCreated = [];
  function FakeCell() { return { value: null, font: null, fill: null, border: null, alignment: null, numFmt: null }; }
  function FakeRow(num, vals) {
    const cells = [];
    const arr = Array.isArray(vals) ? vals : [];
    for (let i = 0; i < arr.length; i++) {
      const c = FakeCell();
      c.value = arr[i];
      cells.push(c);
    }
    return {
      number: num,
      height: 18,
      getCell: function (idx) { while (cells.length < idx) cells.push(FakeCell()); return cells[idx - 1]; },
      eachCell: function (_opts, fn) {
        const cb = typeof _opts === 'function' ? _opts : fn;
        for (let i = 0; i < cells.length; i++) cb(cells[i], i + 1);
      }
    };
  }
  sandbox.ExcelJS = {
    Workbook: function () {
      this.addWorksheet = function (name) {
        const rows = [];
        const cols = {};
        const sheet = {
          name: name,
          rows: rows,
          addRow: function (vals) { const r = FakeRow(rows.length + 1, vals); rows.push(r); return r; },
          getRow: function (n) { while (rows.length < n) rows.push(FakeRow(rows.length + 1, [])); return rows[n - 1]; },
          getColumn: function (n) { if (!cols[n]) cols[n] = { width: 10, eachCell: function () {} }; return cols[n]; },
          mergeCells: function () {},
          columns: []
        };
        sheetsCreated.push(sheet);
        return sheet;
      };
      this.xlsx = { writeBuffer: async function () { return new ArrayBuffer(16); } };
    }
  };
  sandbox.Blob = function (parts) { this.parts = parts; };
  sandbox.URL = { createObjectURL: function () { return 'blob:test'; }, revokeObjectURL: function () {} };
  sandbox.document.body = { appendChild: function () {}, removeChild: function () {} };
  sandbox.document.createElement = function () { return { href: '', download: '', click: function () {}, style: {}, setAttribute: function () {} }; };

  sandbox.App.Store.init();
  const days = Array.from({ length: 31 }, function (_, idx) { return '2026-07-' + String(idx + 1).padStart(2, '0'); });
  const snapshots = days.map(function (iso) { return sandbox.App.Store.getDaySnapshot(iso, { includePending: true, reason: 'ALL', filters: { sectors: ['Med. 1-D', 'Med. 2-A'], category: 'ALL', memberId: 'ALL' } }); });
  await sandbox.App.XlsxExport.exportMonthlySummaryXLSX({ year: 2026, month: 6, days: days, snapshots: snapshots }, 'Sectores: Todos', {
    groupBy: 'sector',
    filters: { sectors: ['Med. 1-D', 'Med. 2-A'], category: 'ALL', memberId: 'ALL' },
    reason: 'ALL',
    includePending: true
  });

  const names = sheetsCreated.map(function (s) { return s.name; });
  assert.deepStrictEqual(names, ['Resumo Mensal', 'Matriz por Pessoa', 'Alertas e Feriados'], 'XLSX should include Matriz por Pessoa 2nd sheet');
  const personSheet = sheetsCreated[1];
  const rowTexts = personSheet.rows.map(function (r) { return String(r.getCell(1).value || ''); });
  assert(rowTexts.some(function (t) { return t.indexOf('Sector Med. 1-D') >= 0; }), 'Matriz por Pessoa sheet should include Sector Med. 1-D banner');
  assert(rowTexts.some(function (t) { return t.indexOf('Ana Silva') >= 0; }), 'Matriz por Pessoa sheet should include member rows');
}

function testIcsExport() {
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const ics = App.IcsExport.buildAbsencesICS([{
    absence: { id: 'abs-1', memberId: 'm1', startDate: '2026-08-10', endDate: '2026-08-12', period: 'full', reason: 'Férias', status: 'aprovada', notes: 'Verão' },
    member: { id: 'm1', title: 'Dr.', name: 'Ana Silva', sector: 'Med. 1-D', category: 'Especialista' }
  }]);
  assert(ics.indexOf('\r\n') >= 0, 'ICS must use CRLF line endings');
  assert(ics.indexOf('BEGIN:VCALENDAR') === 0 && ics.indexOf('END:VCALENDAR') >= 0, 'ICS must contain VCALENDAR');
  assert(ics.indexOf('DTSTART;VALUE=DATE:20260810') >= 0, 'ICS DTSTART must be 20260810');
  assert(ics.indexOf('DTEND;VALUE=DATE:20260813') >= 0, 'ICS DTEND must be exclusive (+1 day = 20260813)');

  const internIcs = App.IcsExport.buildInternEventsICS(
    [{ id: 'r1', memberId: 'm2', title: 'Cardiologia', location: 'Piso 4', rotationType: 'externo', startDate: '2026-09-01', endDate: '2026-09-30', notes: '' }],
    [{ id: 'e1', memberId: 'm2', evaluationType: 'anual', residencyYear: '2.º Ano', subject: 'Avaliação 2.º Ano', evaluationDate: '2026-10-15', juryMember1: 'Dr. A', notes: '' }]
  );
  assert(internIcs.indexOf('Estágio:') >= 0 && internIcs.indexOf('Avaliação:') >= 0, 'Intern ICS should contain rotation and evaluation events');
}

async function testAuditAndUpcomingAlerts() {
  const today = new Date();
  function addDays(n) {
    const d = new Date(today.getTime() + n * 86400000);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const evalIso = addDays(5);
  const absIso = addDays(1);

  const sampleData = {
    members: [
      { id: 'coord1', title: 'Dr.', name: 'Ana Coord', email: 'ana@x.pt', sector: 'Coord. C', category: 'Especialista', role: 'administrador', vacationAllowance: 22, active: true },
      { id: 'gest1', title: 'Dr.', name: 'Bruno Gestor', email: 'bruno@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'gestor_sector', vacationAllowance: 22, active: true },
      { id: 'int1', title: 'Dr.', name: 'Diogo Interno', email: 'diogo@x.pt', sector: 'Med. 1-D', category: 'Interno Formação Específica', role: 'membro', vacationAllowance: 22, active: true }
    ],
    absences: [
      { id: 'p1', memberId: 'int1', startDate: absIso, endDate: absIso, reason: 'Férias', period: 'full', status: 'pendente', notes: '' }
    ],
    internRotations: [],
    internEvaluations: [
      { id: 'ev1', memberId: 'int1', evaluationType: 'anual', residencyYear: '1.º Ano', evaluationDate: evalIso, juryMember1: 'Dr. X', notes: '' }
    ],
    coverageRules: [
      { id: 'r1', sector: 'Med. 1-D', category: 'TOTAL', minPresent: 5 }
    ],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'coord1'
  };

  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  App.Store.init();

  const upcoming = App.Store.getUpcomingAlerts({ evalDaysAhead: 30, covDaysAhead: 14 });
  assert.strictEqual(upcoming.pendingApprovals.length, 1, 'Should detect 1 pending approval');
  assert.strictEqual(upcoming.upcomingEvaluations.length, 1, 'Should detect 1 upcoming evaluation within 30 days');
  assert(upcoming.upcomingCoverageAlerts.length > 0, 'Should detect upcoming coverage alerts for minPresent=5');

  // Coordinator action creates audit log hidden from Gestor de Sector, while Gestor action is visible to both
  await App.Store.saveAbsence({ memberId: 'coord1', startDate: absIso, endDate: absIso, reason: 'Folgas', period: 'full' });
  App.Store.setDemoUser('gest1');
  await App.Store.decideAbsence('p1', 'aprovada', 'OK');

  const gestorLogs = App.Store.getVisibleAuditLogs();
  assert.strictEqual(gestorLogs.length, 1, 'Gestor should see only non-coordinator audit logs in own sector');
  assert.strictEqual(gestorLogs[0].action, 'aprovar');

  App.Store.setDemoUser('coord1');
  assert.strictEqual(App.Store.getVisibleAuditLogs().length, 2, 'Coordinator should see all audit logs');
}

function testNoNativeDialogsAndGenerateChecksums() {
  const jsFiles = [];
  function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile() && /\.js$/i.test(e.name)) jsFiles.push(full);
    });
  }
  walk(path.join(rootDir, 'js'));
  jsFiles.forEach(function (f) {
    const code = fs.readFileSync(f, 'utf8');
    assert(!/\b(global|window)\.(confirm|prompt|alert)\s*\(/.test(code), 'Native confirm/prompt/alert should not exist in ' + path.relative(rootDir, f));
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gp-sha-test-'));
  try {
    const distDir = path.join(tmpDir, 'dist');
    fs.mkdirSync(distDir, { recursive: true });
    fs.copyFileSync(path.join(rootDir, 'desktop/generate-checksums.js'), path.join(tmpDir, 'generate-checksums.js'));
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'test', version: '1.3.0' }), 'utf8');
    fs.writeFileSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Setup-1.3.0.exe'), 'setup-bytes');
    fs.writeFileSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Portable.exe'), 'portable-bytes');

    execFileSync(process.execPath, [path.join(tmpDir, 'generate-checksums.js')], { cwd: tmpDir, stdio: 'pipe' });
    const sums = fs.readFileSync(path.join(distDir, 'SHA256SUMS.txt'), 'utf8');
    assert(/^[a-f0-9]{64}  Gestao-de-Pessoas-MI-Setup-1\.3\.0\.exe$/m.test(sums), 'SHA256SUMS.txt should include Setup checksum');
    assert(/^[a-f0-9]{64}  Gestao-de-Pessoas-MI-Portable\.exe$/m.test(sums), 'SHA256SUMS.txt should include Portable checksum');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function testAboutDownloadButtons() {
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  App.Cloud.loadSavedConfig = function () { return null; };
  App.Store.init();
  const aboutHtml = App.Views.About.render();
  const ver = App.CONFIG.APP_VERSION;
  const repo = App.CONFIG.GITHUB_REPO;
  assert(aboutHtml.indexOf('id="btn-download-win-installer"') >= 0, 'About view should render Windows Installer download button');
  assert(aboutHtml.indexOf('https://github.com/' + repo + '/releases/download/v' + ver + '/Gestao-de-Pessoas-MI-Setup-' + ver + '.exe') >= 0, 'Installer URL should match current version');
  assert(aboutHtml.indexOf('id="btn-download-win-portable"') >= 0, 'About view should render Windows Portable download button');
  assert(aboutHtml.indexOf('https://github.com/' + repo + '/releases/latest/download/Gestao-de-Pessoas-MI-Portable.exe') >= 0, 'Portable URL should point to latest release asset');
  assert(aboutHtml.indexOf('id="btn-view-releases"') >= 0, 'About view should render link to Releases page');
  assert(aboutHtml.indexOf('id="btn-check-updates"') >= 0, 'About view should render manual Check Updates button');
}

function testUpdateBannerAndSemver() {
  const { sandbox, load } = createAppSandbox();
  let insertedBanner = null;
  const fakeParent = {
    insertBefore: function (el) { insertedBanner = el; },
    removeChild: function () { insertedBanner = null; }
  };
  const fakeMain = { parentNode: fakeParent };
  sandbox.document.getElementById = function (id) {
    if (id === 'main-content') return fakeMain;
    if (id === 'app-update-banner') return insertedBanner;
    return null;
  };
  sandbox.document.createElement = function () {
    return {
      id: '',
      className: '',
      innerHTML: '',
      style: {},
      parentNode: fakeParent,
      setAttribute: function () {},
      getContext: function () { return null; }
    };
  };

  load('js/app.js');
  const UI = sandbox.App.UI;
  assert.strictEqual(UI.compareSemver('1.2.2', '1.2.1'), 1, '1.2.2 > 1.2.1');
  assert.strictEqual(UI.compareSemver('1.10.0', '1.2.9'), 1, '1.10.0 > 1.2.9');
  assert.strictEqual(UI.compareSemver('v1.2.2', '1.2.2'), 0, 'v1.2.2 == 1.2.2');
  assert.strictEqual(UI.compareSemver('1.2.0', '1.2.2'), -1, '1.2.0 < 1.2.2');

  UI.showUpdateBanner('1.3.0', 'https://github.com/lspinhia/Gestao-Pessoas-MI/releases/tag/v1.3.0');
  assert(insertedBanner && insertedBanner.innerHTML, 'showUpdateBanner should insert banner above main-content');
  assert(insertedBanner.innerHTML.indexOf('id="update-banner-installer"') >= 0, 'Banner should contain direct Installer link');
  assert(insertedBanner.innerHTML.indexOf('Gestao-de-Pessoas-MI-Setup-1.3.0.exe') >= 0, 'Banner Installer link should target v1.3.0');
  assert(insertedBanner.innerHTML.indexOf('id="update-banner-portable"') >= 0, 'Banner should contain direct Portable link');
  assert(insertedBanner.innerHTML.indexOf('Gestao-de-Pessoas-MI-Portable.exe') >= 0, 'Banner Portable link should target latest Portable exe');
  assert(insertedBanner.innerHTML.indexOf('id="update-banner-release"') >= 0, 'Banner should contain Release link');
}

function testArchivePreviousDist() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gp-archive-test-'));
  try {
    const distDir = path.join(tmpDir, 'dist');
    fs.mkdirSync(distDir, { recursive: true });
    fs.copyFileSync(path.join(rootDir, 'desktop/archive-previous-dist.js'), path.join(tmpDir, 'archive-previous-dist.js'));
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'test', version: '2.0.0' }), 'utf8');

    // Create simulated old executables (1.9.0) and current executable (2.0.0)
    fs.writeFileSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Setup-1.9.0.exe'), 'old-setup');
    fs.writeFileSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Setup-1.9.0.exe.blockmap'), 'old-blockmap');
    fs.writeFileSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Portable.exe'), 'old-portable');
    fs.writeFileSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Setup-2.0.0.exe'), 'curr-setup');

    execFileSync(process.execPath, [path.join(tmpDir, 'archive-previous-dist.js')], { cwd: tmpDir, stdio: 'pipe' });

    assert(fs.existsSync(path.join(distDir, 'Versoes_anteriores', 'v1.9.0', 'Gestao-de-Pessoas-MI-Setup-1.9.0.exe')), 'Old Setup should be archived to v1.9.0');
    assert(fs.existsSync(path.join(distDir, 'Versoes_anteriores', 'v1.9.0', 'Gestao-de-Pessoas-MI-Portable-1.9.0.exe')), 'Old Portable should be archived and renamed to v1.9.0');
    assert(!fs.existsSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Setup-1.9.0.exe.blockmap')), 'Stale blockmap should be cleaned');
    assert(fs.existsSync(path.join(distDir, 'Gestao-de-Pessoas-MI-Setup-2.0.0.exe')), 'Current-version executable must remain in dist/');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function testStudentCategoryAndMemberIds() {
  const { sandbox, load } = createAppSandbox();
  load('js/views/internos.js');
  load('js/views/alunos.js');
  const App = sandbox.App;
  App.Cloud.loadSavedConfig = function () { return null; };
  App.UI = {
    getTheme: function () { return 'light'; },
    getPalette: function () { return 'teal'; },
    getFont: function () { return 'system'; }
  };
  App.Store.init();

  assert(App.CONFIG.CATEGORIES.some(function (c) { return c.id === 'Aluno'; }), 'Aluno category must exist in CONFIG.CATEGORIES');
  assert.strictEqual(App.CONFIG.DEFAULT_MEDICAL_SCHOOL, 'FMUL', 'Default medical school must be FMUL');
  assert.strictEqual(App.CONFIG.DEFAULT_STUDENT_YEAR, '6.º Ano', 'Default curricular year must be 6.º Ano');
  assert(!!App.CONFIG.ROLES.sem_acesso, 'sem_acesso role must exist in CONFIG.ROLES');

  await App.Store.saveMember({
    id: 'coord-1',
    title: 'Dr.',
    name: 'João Especialista',
    email: 'joao@hosp.pt',
    sector: 'Med. 1-D',
    category: 'Especialista',
    role: 'administrador',
    mecanografico: '11223',
    omNumber: '55443',
    medicalSchool: 'FMUL',
    studentNumber: '99999',
    vacationQuota: 22
  });
  await App.Store.saveMember({
    id: 'ife-1',
    title: 'Dr.ª',
    name: 'Maria Interna',
    email: 'maria@hosp.pt',
    sector: 'Med. 1-D',
    category: 'Interno Formação Específica',
    role: 'membro',
    mecanografico: '33445',
    omNumber: '66778',
    vacationQuota: 22
  });
  await App.Store.saveMember({
    id: 'ifg-1',
    title: 'Dr.',
    name: 'Pedro IFG',
    email: 'pedro@hosp.pt',
    sector: 'Med. 2-A',
    category: 'Interno Formação Geral',
    role: 'membro',
    mecanografico: '44556',
    omNumber: '77889',
    vacationQuota: 22
  });
  await App.Store.saveMember({
    id: 'stu-1',
    title: 'Aluno(a)',
    name: 'Beatriz Estudante',
    email: 'beatriz@edu.pt',
    sector: 'Med. 1-D',
    category: 'Aluno',
    specialty: 'Não aplicável / Outra',
    role: 'sem_acesso',
    mecanografico: '98765',
    omNumber: '87654',
    studentNumber: '20260042',
    tutorId: 'ife-1',
    vacationQuota: 0
  });
  App.Store.setDemoUser('coord-1');

  const esp = App.Store.getMemberById('coord-1');
  assert.strictEqual(esp.mecanografico, '11223', 'Especialista should persist mecanografico');
  assert.strictEqual(esp.omNumber, '55443', 'Especialista should persist omNumber');
  assert.strictEqual(esp.medicalSchool, '', 'Especialista should clear student school');
  assert.strictEqual(esp.studentNumber, '', 'Especialista should clear student number');

  const stu = App.Store.getMemberById('stu-1');
  assert.strictEqual(stu.medicalSchool, 'FMUL', 'Aluno without explicit school should default to FMUL');
  assert.strictEqual(stu.curricularYear, '6.º Ano', 'Aluno without explicit curricularYear should default to 6.º Ano');
  assert.strictEqual(stu.studentNumber, '20260042', 'Aluno should persist studentNumber');
  assert.strictEqual(stu.mecanografico, '', 'Aluno should clear mecanografico');
  assert.strictEqual(stu.omNumber, '', 'Aluno should clear omNumber');
  assert.strictEqual(stu.tutorId, 'ife-1', 'Aluno should allow IFE as clinical tutor');

  // Verify sem_acesso completely blocks app access and permissions
  App.Store.setDemoUser('stu-1');
  assert.strictEqual(App.Store.Permissions.hasAppAccess(), false, 'sem_acesso must have hasAppAccess() === false');
  assert.strictEqual(App.Store.Permissions.canViewSector('Med. 1-D'), false, 'sem_acesso must not view any sector');
  assert.strictEqual(App.Store.Permissions.getVisibleSectors().length, 0, 'sem_acesso must have 0 visible sectors');
  assert.strictEqual(App.Store.Permissions.canViewMember(stu), false, 'sem_acesso must not view members');
  assert.strictEqual(App.Store.Permissions.canViewStudentsTab(), false, 'sem_acesso must not view Alunos tab');
  assert.strictEqual(App.Store.Permissions.canViewInternsTab(), false, 'sem_acesso must not view Internos tab');
  assert.strictEqual(App.Store.Permissions.canCreateAbsence(), false, 'sem_acesso must not create absences');
  App.Store.setDemoUser('coord-1');

  // Coverage alerts must exclude Alunos (neither category rule nor TOTAL)
  // Sector 1-D has 1 Especialista + 1 IFE + 1 Aluno (= 2 non-student, 3 in 1-D; 4 total across sectors)
  await App.Store.saveCoverageRule('Med. 1-D', 'TOTAL', 3);
  const snapBeforeAbs = App.Store.getDaySnapshot('2026-07-15');
  assert.strictEqual(snapBeforeAbs.categoryTotals['Aluno'].total, 1, 'Day snapshot should still count Aluno category');
  assert.strictEqual(snapBeforeAbs.totals.presentFTE, 4, 'Day snapshot TOTAL presentFTE still includes Aluno');
  assert(
    snapBeforeAbs.coverageAlerts.some(function (al) { return al.sector === 'Med. 1-D' && al.category === 'TOTAL' && al.actualPresent === 2; }),
    'Coverage alert for TOTAL=3 must count only 2 non-student members (excluding Aluno)'
  );
  // Set TOTAL=2 -> now 1-D has 2 non-student members, even if Aluno is absent, no TOTAL alert!
  await App.Store.saveCoverageRule('Med. 1-D', 'TOTAL', 2);
  await App.Store.saveAbsence({
    memberId: 'stu-1',
    startDate: '2026-07-15',
    endDate: '2026-07-15',
    period: 'full',
    reason: 'Outro',
    status: 'aprovada'
  });
  const snapStuAbs = App.Store.getDaySnapshot('2026-07-15');
  assert.strictEqual(snapStuAbs.coverageAlerts.length, 0, 'Absent Aluno must not trigger TOTAL coverage alert');
  assert.strictEqual(snapStuAbs.totals.presentFTE, 3, 'Calendars day snapshot still reflects absent Aluno');

  const analytics = App.Store.computeAnalytics('2026-07-01', '2026-07-31');
  assert(analytics.byCategory.some(function (c) { return c.category === 'Aluno' && c.membersCount === 1; }), 'Analytics should include Aluno category');

  const settingsHtml = App.Views.Settings.render();
  assert(settingsHtml.indexOf('data-rule-cat="Aluno"') === -1, 'Settings coverage matrix must NOT include Aluno column');

  const teamHtml = App.Views.Team.render();
  assert(teamHtml.indexOf('11223') >= 0 && teamHtml.indexOf('55443') >= 0, 'Team table should show Mec. and OM numbers');
  assert(teamHtml.indexOf('FMUL') >= 0 && teamHtml.indexOf('6.º Ano') >= 0 && teamHtml.indexOf('20260042') >= 0, 'Team table should show FMUL, curricular year, and student number');

  // Simplified student evaluations (0-20 scale) + cross-evaluation conflicts with Internos + Upcoming Alerts
  const evalDate = sandbox.App.Dates.addDaysISO(sandbox.App.Dates.todayISO(), 5);
  await App.Store.saveInternEvaluation({
    id: 'int-ev-1',
    memberId: 'ife-1',
    evaluationType: 'anual',
    residencyYear: '1.º Ano',
    subject: 'Avaliação 1.º Ano',
    evaluationDate: evalDate,
    juryMember1: 'Dr. João Especialista',
    score: null
  });
  let badScoreErr = null;
  try {
    await App.Store.saveStudentEvaluation({ memberId: 'stu-1', evaluationDate: evalDate, score: '20.5' });
  } catch (e) { badScoreErr = e; }
  assert(badScoreErr, 'Student evaluation should reject score > 20');

  const stuEv = await App.Store.saveStudentEvaluation({
    id: 'stu-ev-1',
    memberId: 'stu-1',
    subject: 'Prova Clínica Final',
    evaluationDate: evalDate,
    juryMember1: 'Dr. João Especialista',
    score: '0'
  });
  assert.strictEqual(stuEv.score, 0, 'Student evaluation should allow 0.0 score');
  const stuConflict = App.Store.getEvaluationConflicts(stuEv);
  assert.strictEqual(stuConflict.hasSameDay, true, 'Student evaluation should detect same-day Intern evaluation');
  assert.strictEqual(stuConflict.hasJuryConflict, true, 'Student evaluation should detect shared jury with Intern evaluation');

  const upcoming = App.Store.getUpcomingAlerts({ evalDaysAhead: 30, covDaysAhead: 14 });
  assert(upcoming.upcomingEvaluations.some(function (u) { return u.id === 'stu-ev-1' && u.evaluationKind === 'student'; }), 'Upcoming alerts should include scheduled Student evaluations');

  // Alunos view renders all 3 sub-tabs (Lista, Avaliações, Mapa Temporal)
  App.Views.Students.setSubTab('lista');
  const stuListHtml = App.Views.Students.render();
  assert(stuListHtml.indexOf('Beatriz Estudante') >= 0 && stuListHtml.indexOf('FMUL') >= 0 && stuListHtml.indexOf('6.º Ano') >= 0, 'Alunos Lista should render student details');
  App.Views.Students.setSubTab('avaliacoes');
  const stuEvalHtml = App.Views.Students.render();
  assert(stuEvalHtml.indexOf('Prova Clínica Final') >= 0 && stuEvalHtml.indexOf('Júri em comum') >= 0, 'Alunos Avaliações should render evaluation and cross-jury badge');
  App.Views.Students.setSubTab('mapa');
  const stuGanttHtml = App.Views.Students.render();
  assert(stuGanttHtml.indexOf('Mapa Temporal de Alunos') >= 0 && stuGanttHtml.indexOf('Total Alunos') >= 0, 'Alunos Mapa Temporal should render Gantt table');

  // Real ExcelJS round-trip test in single Node realm (avoids vm cross-realm Array mismatch with exceljs.min.js)
  const xlsxRoundTripScript = `
    const path = require('path');
    const assert = require('assert');
    const root = process.cwd();
    global.window = global;
    global.self = global;
    global.ExcelJS = require(path.join(root, 'vendor/exceljs.min.js'));
    require(path.join(root, 'js/config.js'));
    require(path.join(root, 'js/holidays.js'));
    require(path.join(root, 'js/xlsx-export.js'));
    (async () => {
      const tplWb = App.XlsxExport.buildTeamTemplateWorkbook();
      const wsEq = tplWb.getWorksheet('Equipa');
      const hdrs = wsEq.getRow(1).values.slice(1);
      assert(hdrs.indexOf('Nº Mecanográfico') >= 0 && hdrs.indexOf('Nº OM') >= 0 && hdrs.indexOf('Faculdade Origem') >= 0 && hdrs.indexOf('Nº Aluno') >= 0 && hdrs.indexOf('Ano Curricular') >= 0, 'Template headers must include all identification columns');
      wsEq.addRow(['Dr.', 'Carlos Novo', 'carlos@hosp.pt', 'Med. 2-A', 'Especialista', 'Medicina Interna', 'Membro Clássico', '', '', 22, 'Ativo', '', '', '', '', '99881', '61234', '', '', '']);
      wsEq.addRow(['Aluno(a)', 'Rita Nova', 'rita@edu.pt', 'Med. 2-A', 'Aluno', 'Não aplicável / Outra', '', '', '', '', 'Ativo', '', '', '', '', '', '', '', '20269911', '']);
      const tplBuf = await tplWb.xlsx.writeBuffer();
      const parsedNew = await App.XlsxExport.parseTeamXLSX(tplBuf);

      const legacyWb = new global.ExcelJS.Workbook();
      const legacyWs = legacyWb.addWorksheet('Equipa');
      legacyWs.addRow(['Título', 'Nome', 'Email', 'Sector', 'Categoria', 'Especialidade', 'Perfil', 'Estado']);
      legacyWs.addRow(['Dr.', 'João Especialista', 'joao@hosp.pt', 'Med. 1-D', 'Especialista', 'Medicina Interna', 'Coordenador', 'Ativo']);
      const legacyBuf = await legacyWb.xlsx.writeBuffer();
      const parsedLegacy = await App.XlsxExport.parseTeamXLSX(legacyBuf);

      process.stdout.write(JSON.stringify({ parsedNew, parsedLegacy }));
    })().catch((e) => { console.error(e); process.exit(1); });
  `;
  const roundTripOut = execFileSync(process.execPath, ['-e', xlsxRoundTripScript], { cwd: rootDir, encoding: 'utf8' });
  const { parsedNew, parsedLegacy } = JSON.parse(roundTripOut);

  assert.strictEqual(parsedNew.errors.length, 0, 'Template import should succeed without errors: ' + JSON.stringify(parsedNew.errors));
  assert.strictEqual(parsedNew.valid.length, 2, 'Should parse 2 members');
  assert.strictEqual(parsedNew.valid[0].mecanografico, '99881');
  assert.strictEqual(parsedNew.valid[0].omNumber, '61234');
  assert.strictEqual(parsedNew.valid[1].category, 'Aluno');
  assert.strictEqual(parsedNew.valid[1].role, 'sem_acesso', 'Blank role on imported Aluno must default to sem_acesso');
  assert.strictEqual(parsedNew.valid[1].vacationQuota, 0, 'Blank vacationQuota on imported Aluno must default to 0');
  assert.strictEqual(parsedNew.valid[1].medicalSchool, 'FMUL', 'Blank school on imported Aluno must default to FMUL');
  assert.strictEqual(parsedNew.valid[1].curricularYear, '6.º Ano', 'Blank curricularYear on imported Aluno must default to 6.º Ano');
  assert.strictEqual(parsedNew.valid[1].studentNumber, '20269911');

  await App.Store.importTeamMembers(parsedNew.valid);
  const importedStu = App.Store.getState().members.find(function (m) { return m.email === 'rita@edu.pt'; });
  assert(importedStu && importedStu.role === 'sem_acesso' && importedStu.medicalSchool === 'FMUL' && importedStu.curricularYear === '6.º Ano' && importedStu.studentNumber === '20269911');

  assert.strictEqual(parsedLegacy.errors.length, 0);
  parsedLegacy.valid[0].id = 'coord-1';
  await App.Store.importTeamMembers(parsedLegacy.valid);
  const espAfterLegacy = App.Store.getMemberById('coord-1');
  assert.strictEqual(espAfterLegacy.mecanografico, '11223', 'Legacy XLSX import without ID columns must preserve mecanografico');
  assert.strictEqual(espAfterLegacy.omNumber, '55443', 'Legacy XLSX import without ID columns must preserve omNumber');

  // Run Team/Interns/Students XLSX + PDF + Daily PDF + Student ICS exports cleanly
  sandbox.ExcelJS = {
    Workbook: function () {
      this.addWorksheet = function (name) {
        const rows = [];
        return {
          name: name,
          addRow: function (vals) {
            const cells = (vals || []).map(function (v) { return { value: v, font: {}, fill: {}, border: {}, alignment: {}, numFmt: '' }; });
            const r = {
              number: rows.length + 1,
              height: 19,
              getCell: function (idx) { while (cells.length < idx) cells.push({ value: '', font: {}, fill: {}, border: {}, alignment: {}, numFmt: '' }); return cells[idx - 1]; },
              eachCell: function (_o, fn) { const cb = typeof _o === 'function' ? _o : fn; cells.forEach(function (c, i) { cb(c, i + 1); }); }
            };
            rows.push(r);
            return r;
          },
          getRow: function (n) { return rows[n - 1] || this.addRow([]); },
          getColumn: function () { return { width: 10, eachCell: function () {} }; },
          mergeCells: function () {},
          columns: []
        };
      };
      this.xlsx = { writeBuffer: async function () { return new ArrayBuffer(16); } };
    }
  };
  sandbox.Blob = function (parts) { this.parts = parts; };
  sandbox.URL = { createObjectURL: function () { return 'blob:test'; }, revokeObjectURL: function () {} };
  sandbox.document.body = { appendChild: function () {}, removeChild: function () {} };
  sandbox.document.createElement = function () { return { href: '', download: '', click: function () {}, style: {}, setAttribute: function () {} }; };

  const teamMembers = App.Views.Team.getFilteredTeamMembers();
  await App.XlsxExport.exportTeamXLSX(teamMembers, 'Todos', 2026);
  const internsOnly = App.Store.getInterns();
  await App.XlsxExport.exportInternsXLSX(internsOnly, [], [], 'Todos', 2026);
  const studentsOnly = App.Store.getStudents();
  await App.XlsxExport.exportStudentsXLSX(studentsOnly, [stuEv], 'Todos');

  const stuIcs = App.IcsExport.buildStudentEvaluationsICS([stuEv], 'Avaliações Alunos');
  assert(stuIcs.indexOf('Avaliação (Aluno):') >= 0 && stuIcs.indexOf('Prova Clínica Final') >= 0, 'Student ICS should export evaluation event');

  const savedPdfs = [];
  const JsPdfCtor = (sandbox.jspdf && sandbox.jspdf.jsPDF) || sandbox.jsPDF;
  JsPdfCtor.API.save = function (filename) {
    savedPdfs.push({ filename: filename, bytes: this.output('arraybuffer').byteLength });
  };
  App.PdfExport.exportTeamPDF(teamMembers, 'Todos', 2026);
  App.PdfExport.exportInternsPDF(internsOnly, [], [], 'Todos', 2026);
  App.PdfExport.exportStudentsPDF(studentsOnly, [stuEv], 'Todos');
  App.PdfExport.exportDailyPDF('2026-07-15', {});
  assert.strictEqual(savedPdfs.length, 4, 'Should generate Team, Interns, Students, and Daily PDFs without errors');
  savedPdfs.forEach(function (p) { assert(p.bytes > 1000, 'PDF should be non-empty: ' + p.filename); });
}


async function testSecurityBackupAndPrivacy() {
  // 1. Supabase library bundled locally (no external CDN) and precached
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert(!/cdn\.jsdelivr\.net|unpkg\.com/.test(indexHtml), 'index.html must not load scripts from external CDNs');
  assert(indexHtml.includes('vendor/supabase.umd.min.js'), 'index.html must load the bundled Supabase library');
  assert(indexHtml.indexOf('js/backup.js') > indexHtml.indexOf('js/store.js'), 'backup.js must load after store.js');
  const swCode = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
  assert(swCode.includes("'./vendor/supabase.umd.min.js'") && swCode.includes("'./js/backup.js'"), 'sw.js must precache the bundled Supabase library and backup.js');
  assert(fs.statSync(path.join(rootDir, 'vendor/supabase.umd.min.js')).size > 100000, 'Bundled Supabase library must exist');

  // 2. Database rules: sign-up restricted to registered emails, no auto-promotion, audit stamped server-side
  const schema = fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8');
  assert(/create trigger enforce_registered_signup\s+before insert on auth\.users/.test(schema), 'Sign-up trigger on auth.users required');
  assert(/create trigger stamp_audit_log\s+before insert on public\.audit_logs/.test(schema), 'Audit stamping trigger required');
  assert(/create table if not exists public\.audit_logs \(/.test(schema), 'audit_logs table definition must be complete');
  assert(!/where role = 'coordenador' and user_id is not null\)\s+into v_has_coord/.test(schema), 'Auto-promotion when coordinator unlinked must be removed');
  // 2b. Gestão de Pessoas MI: áreas, enfermarias, colocações por período, Administrador e vista do Serviço
  ['public.areas', 'public.sectors', 'public.member_assignments'].forEach(function (t) {
    assert(new RegExp('create table if not exists ' + t.replace('.', '\\.') + ' \\(').test(schema), t + ' table required');
  });
  assert(/'administrador', 'coordenador', 'gestor_sector'/.test(schema), 'administrador role required');
  assert(/create or replace function public\.get_service_overview\(p_from date, p_to date\)/.test(schema), 'Service overview RPC required');
  assert(!/ulssm|min-saude/i.test(schema), 'Public schema must not contain team e-mails');

  // 3. Desktop preload is packaged and exposes only the backup bridge
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'desktop/package.json'), 'utf8'));
  assert(pkg.build.files.includes('preload.js'), 'preload.js must be packaged');
  const mainJs = fs.readFileSync(path.join(rootDir, 'desktop/main.js'), 'utf8');
  assert(mainJs.includes("preload: path.join(__dirname, 'preload.js')") && mainJs.includes("ipcMain.handle('backup:save'"), 'Desktop backup IPC must be wired');

  // 4. Friendly Portuguese auth errors and password recovery API
  const cloudBox = createAppSandbox();
  cloudBox.load('js/supabase-client.js');
  const Cloud = cloudBox.sandbox.App.Cloud;
  assert(/não está registado na equipa/.test(Cloud.translateAuthError({ message: 'Database error saving new user', code: 'unexpected_failure' })), 'Unregistered sign-up must be explained');
  assert(/limite de envio/.test(Cloud.translateAuthError({ message: 'email rate limit exceeded', code: 'over_email_send_rate_limit' })), 'E-mail rate limit must be explained');
  assert(/incorretos/.test(Cloud.translateAuthError({ message: 'Invalid login credentials' })), 'Invalid credentials must be explained');
  ['resetPassword', 'updatePassword', 'setRecoveryHandler', 'consumeRecoveryRedirect'].forEach(function (fn) {
    assert.strictEqual(typeof Cloud[fn], 'function', 'App.Cloud.' + fn + ' must exist');
  });
  assert.strictEqual(Cloud.consumeRecoveryRedirect(), false, 'No recovery redirect without #type=recovery');
  const recBox = createAppSandbox();
  recBox.sandbox.location = { href: 'https://x/#access_token=a&type=recovery', hash: '#access_token=a&type=recovery', pathname: '/', search: '' };
  recBox.sandbox.history = { replaceState: function () {} };
  recBox.load('js/supabase-client.js');
  assert.strictEqual(recBox.sandbox.App.Cloud.consumeRecoveryRedirect(), true, 'Recovery link must be detected');
  assert.strictEqual(recBox.sandbox.App.Cloud.consumeRecoveryRedirect(), false, 'Recovery link must be consumed only once');

  // 5. Weekly automatic backup
  const box = createAppSandbox();
  box.load('js/backup.js');
  const App = box.sandbox.App;
  const toasts = [];
  App.UI = { toast: function (m, t) { toasts.push([m, t]); } };
  const saved = [];
  box.sandbox.desktopBridge = { saveBackup: async function (name, content) { saved.push({ name, content }); return { ok: true, path: 'C:\\Docs\\' + name }; } };
  App.Store.getState().mode = 'local';
  if (!App.Store.getState().members.length) {
    App.Store.getState().members.push({ id: 'm1', name: 'Teste', role: 'administrador', sector: 'Med. 1-D', active: true });
  }
  const first = await App.Backup.maybeRunWeekly();
  assert(first && first.desktop, 'First weekly backup must run');
  assert.strictEqual(saved.length, 1, 'One backup file saved');
  assert(/^backup_automatico_local_\d{4}-\d{2}-\d{2}_\d{4}\.json$/.test(saved[0].name), 'Backup file name format');
  assert(Array.isArray(JSON.parse(saved[0].content).members), 'Backup must be valid JSON with members');
  assert.strictEqual(await App.Backup.maybeRunWeekly(), null, 'Backup must not repeat within 7 days');
  const eightDaysAgo = new Date(Date.now() - 8 * 86400000).toISOString();
  box.storage[App.Backup.META_KEY] = JSON.stringify({ local: eightDaysAgo });
  assert(App.Backup.isDue('local'), 'Backup due after 7 days');
  assert(await App.Backup.maybeRunWeekly(), 'Backup runs again after 7 days');
  assert.strictEqual(App.Backup.isEligible({ mode: 'cloud', cloudProfileLinked: false, members: [] }), false, 'Unlinked cloud account must not back up');

  // 6. Privacy notice in About
  const aboutHtml = App.Views.About.render ? App.Views.About.render() : '';
  assert(/Privacidade e Proteção de Dados Pessoais \(RGPD\)/.test(String(aboutHtml)), 'About must include the privacy notice');
}

async function testServiceAreasAndAssignments() {
  // Datas relativas a hoje para que a colocação "actual" seja determinística
  const iso = function (offset) { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
  const sampleData = {
    members: [
      { id: 'dir', title: 'Dr.', name: 'Director', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'cA', title: 'Dr.ª', name: 'Coord A', sector: 'Coord. A', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'cB', title: 'Dr.ª', name: 'Coord B', sector: 'Coord. B', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'cD', title: 'Dr.ª', name: 'Coord D', sector: 'Coord. D', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'g3b', title: 'Dr.', name: 'Gestor 3B', sector: 'Med. 3-B', category: 'Especialista', role: 'gestor_sector', active: true },
      { id: 'm3b', title: 'Dr.', name: 'Membro 3B', sector: 'Med. 3-B', category: 'Especialista', role: 'membro_plus', active: true },
      { id: 'mov', title: 'Dr.', name: 'Interno que muda', sector: 'Med. 2-F', category: 'Interno Formação Específica', role: 'membro', active: true }
    ],
    assignments: [
      { id: 'as1', memberId: 'mov', sectorId: 'Med. 1-A', startDate: iso(-100), endDate: iso(-11) },
      { id: 'as2', memberId: 'mov', sectorId: 'Med. 2-F', startDate: iso(-10), endDate: null }
    ],
    absences: [
      { id: 'a_old', memberId: 'mov', startDate: iso(-50), endDate: iso(-45), reason: 'Férias', period: 'full', status: 'pendente' },
      { id: 'a_new', memberId: 'mov', startDate: iso(5), endDate: iso(8), reason: 'Férias', period: 'full', status: 'pendente' },
      { id: 'a_3b', memberId: 'm3b', startDate: iso(1), endDate: iso(2), reason: 'Férias', period: 'full', status: 'pendente' }
    ],
    internRotations: [], internEvaluations: [], coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'dir'
  };
  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  const S = App.Store;
  const P = S.Permissions;
  S.init();
  const ids = function (arr) { return Array.from(arr).map(function (x) { return x.id; }).sort(); };
  const abs = function (id) { return S.getState().absences.find(function (a) { return a.id === id; }); };

  // Configuração: 4 áreas, cada uma com Coordenação; Área C com Med. 1-D/2-A/2-C e UCIMI
  assert.deepStrictEqual(Array.from(App.CONFIG.AREAS).map(function (a) { return a.id; }), ['A', 'B', 'C', 'D']);
  ['A', 'B', 'C', 'D'].forEach(function (a) {
    assert(App.getAreaSectors(a).some(function (s) { return s.isCoordination; }), 'Área ' + a + ' must have a Coordenação sector');
  });
  assert.deepStrictEqual(ids(App.getAreaSectors('C')), ['Coord. C', 'Med. 1-D', 'Med. 2-A', 'Med. 2-C', 'UCIMI']);

  // Administrador: tudo
  assert.strictEqual(S.getActiveMembers().length, 7, 'Administrador sees everyone');
  assert(P.canApproveAbsence(abs('a_new')) && P.canManageSettings(), 'Administrador approves and manages settings');
  assert.deepStrictEqual(Array.from(P.getAssignableRoles()).indexOf('administrador') >= 0, true);

  // Colocação por data
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('mov'), iso(-50)), 'Med. 1-A');
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('mov'), iso(0)), 'Med. 2-F');

  // Coordenadora A (v2.13.0): consulta todas as áreas, altera só a sua
  S.setDemoUser('cA');
  assert.deepStrictEqual(ids(S.getActiveMembers()), ['cA', 'cB', 'cD', 'dir', 'g3b', 'm3b', 'mov'], 'Coord A views every area');
  assert(P.canViewSector('Med. 2-F') && P.canViewSector('Med. 1-A'), 'Coord A views wards of other areas');
  assert.deepStrictEqual(Array.from(P.getVisibleAreas()).map(function (a) { return a.id; }), ['A', 'B', 'C', 'D'], 'Coord A sees every area button');
  assert(P.canViewAbsence(abs('a_new')) && P.canViewMember(S.getMemberById('mov')), 'Coord A views people and absences of other areas');
  assert(!P.canManageMember(S.getMemberById('mov')) && !P.canEditAbsence(abs('a_new')) && !P.canManageAssignments(S.getMemberById('mov')) && !P.canManageRotation('mov'), 'Coord A only views other areas (read-only)');
  assert(!P.canManageCoverageRules('Med. 2-F') && P.canManageCoverageRules('Med. 3-B'), 'Coord A edits coverage rules of own area only');
  assert(P.canViewSector('Direção') && P.canViewSector('Coord. B'), 'Coordinators view Direção/Coordenações sectors');
  assert(!P.canManageMember(S.getMemberById('cB')) && !P.canEditAbsence({ id: 'x', memberId: 'cB', startDate: iso(1), endDate: iso(1), status: 'aprovada' }), 'Coord A only views other coordinators');
  assert(P.canApproveAbsence(abs('a_3b')), 'Coord A approves Med. 3-B');
  assert(!P.canApproveAbsence(abs('a_new')) && !P.canApproveAbsence(abs('a_old')), 'Coord A cannot approve other areas');
  assert(!P.canManageSettings(), 'Coordinator cannot manage service-wide settings');
  assert(Array.from(P.getAssignableRoles()).indexOf('administrador') < 0 && Array.from(P.getAssignableRoles()).indexOf('coordenador') < 0, 'Coordinator cannot grant leadership roles');
  assert.deepStrictEqual(ids(P.getAssignableSectors()), ['Coord. A', 'Med. 3-B', 'Med. 3-C']);
  assert(P.canViewServiceOverview(), 'Coordinator can view the service overview');
  await assert.rejects(S.saveMember({ name: 'X', sector: 'Med. 1-A', category: 'Outro', role: 'membro' }), /enfermarias da sua área/);
  await assert.rejects(S.saveMember({ id: 'm3b', name: 'Membro 3B', sector: 'Med. 3-B', category: 'Especialista', role: 'administrador' }), /Administrador/);

  // Pessoa que muda de área: B aprova o período antigo, D o novo
  S.setDemoUser('cB');
  assert(P.canApproveAbsence(abs('a_old')) && !P.canApproveAbsence(abs('a_new')), 'Coord B approves absences while the person was in Área B');
  S.setDemoUser('cD');
  assert(P.canApproveAbsence(abs('a_new')) && !P.canApproveAbsence(abs('a_old')), 'Coord D approves absences after the move');

  // Coordenadora A muda o Membro 3B para a Área B daqui a 30 dias (histórico de colocações)
  S.setDemoUser('cA');
  const cur = S.getMemberAssignments('m3b');
  assert.strictEqual(cur.length, 0, 'No history yet for m3b (uses current sector)');
  await S.saveAssignment({ memberId: 'm3b', sectorId: 'Med. 3-B', startDate: iso(-365), endDate: iso(29) });
  await S.saveAssignment({ memberId: 'm3b', sectorId: 'Med. 1-B', startDate: iso(30) });
  await assert.rejects(S.saveAssignment({ memberId: 'm3b', sectorId: 'Med. 1-C', startDate: iso(40) }), /sobrepõe-se/);
  assert.strictEqual(S.getMemberById('m3b').sector, 'Med. 3-B', 'Current sector unchanged until the move date');
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('m3b'), iso(31)), 'Med. 1-B');

  // Gestor 3B: só a sua enfermaria; não vê coordenadores
  S.setDemoUser('g3b');
  assert.deepStrictEqual(ids(S.getActiveMembers()), ['g3b', 'm3b']);
  assert(!P.canViewServiceOverview(), 'Gestor cannot view the service overview');

  // Vista do Serviço (modo local): motivos de saúde não são revelados
  S.setDemoUser('cA');
  const ov = await S.getServiceOverview(iso(0), iso(30));
  assert.strictEqual(ov.members.length, 7, 'Overview lists all active people');
  assert(Array.from(ov.absences).every(function (a) { return a.reason !== 'Baixa/Atestado'; }));
}

async function testAreaFilterHistoryAndServiceView() {
  const iso = function (offset) { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
  const sampleData = {
    members: [
      { id: 'dir', title: 'Dr.', name: 'Director', email: 'dir@x.pt', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'cA', title: 'Dr.ª', name: 'Coord A', email: 'ca@x.pt', sector: 'Coord. A', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'cB', title: 'Dr.ª', name: 'Coord B', email: 'cb@x.pt', sector: 'Coord. B', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'p3b', title: 'Dr.', name: 'Pessoa 3B', email: 'p3b@x.pt', sector: 'Med. 3-B', category: 'Especialista', role: 'membro', active: true },
      { id: 'p1a', title: 'Dr.', name: 'Pessoa 1A', email: 'p1a@x.pt', sector: 'Med. 1-A', category: 'Especialista', role: 'membro', active: true },
      { id: 'mov', title: 'Dr.', name: 'Muda de área', sector: 'Med. 1-A', category: 'Interno Formação Específica', role: 'membro', active: true }
    ],
    assignments: [
      { id: 'as1', memberId: 'mov', sectorId: 'Med. 3-B', startDate: iso(-120), endDate: iso(-61) },
      { id: 'as2', memberId: 'mov', sectorId: 'Med. 1-A', startDate: iso(-60), endDate: null }
    ],
    absences: [
      { id: 'a1', memberId: 'p3b', startDate: iso(1), endDate: iso(1), reason: 'Baixa/Atestado', period: 'full', status: 'aprovada' },
      { id: 'a2', memberId: 'p1a', startDate: iso(1), endDate: iso(1), reason: 'Férias', period: 'full', status: 'aprovada' },
      { id: 'a3', memberId: 'p3b', startDate: iso(2), endDate: iso(2), reason: 'Férias', period: 'morning', status: 'aprovada' }
    ],
    internRotations: [], internEvaluations: [],
    coverageRules: [{ id: 'r1', sector: 'Med. 3-B', category: 'TOTAL', minPresent: 2 }],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'dir'
  };
  const { sandbox, storage } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  const S = App.Store;
  S.init();

  // 1. Filtro por área: botões, permissões e memória das escolhas
  const AF = App.AreaFilter;
  const st = AF.create('teste');
  assert(!AF.isActive(st) && AF.allows(st, 'Med. 1-A'), 'Default filter shows everything');
  const html = AF.render(st, 'x');
  ['data-af-area="A"', 'data-af-area="B"', 'data-af-area="C"', 'data-af-area="D"', 'data-af-area="DIR"', 'Por enfermaria'].forEach(function (frag) {
    assert(html.includes(frag), 'Area filter must render ' + frag);
  });
  st.area = 'A';
  assert(AF.allows(st, 'Med. 3-B') && !AF.allows(st, 'Med. 1-A'), 'Área A filter keeps only Área A wards');
  st.sectors = ['Med. 3-C'];
  assert(!AF.allows(st, 'Med. 3-B') && AF.allows(st, 'Med. 3-C'), 'Ward selection narrows the area');
  assert(/Área A \(Med\. 3-C\)/.test(AF.summary(st)), 'Summary names area and wards');
  st.sectors = null;
  // bind() memoriza a escolha neste dispositivo
  const fakeBtn = { getAttribute: function (k) { return k === 'data-af-area' ? 'B' : null; }, addEventListener: function (ev, fn) { this.fn = fn; } };
  const fakeContainer = { querySelectorAll: function (sel) { return sel.indexOf('[data-af-area]') >= 0 ? [fakeBtn] : []; }, querySelector: function () { return null; } };
  let changed = 0;
  AF.bind(fakeContainer, st, 'x', function () { changed += 1; });
  fakeBtn.fn();
  assert.strictEqual(changed, 1);
  assert.strictEqual(JSON.parse(storage.gpmi_area_filters_v1).teste.area, 'B', 'Area choice persisted');
  assert.strictEqual(AF.create('teste').area, 'B', 'Persisted choice restored');

  // 2. Histórico de colocações nas contagens
  assert.strictEqual(S.getMemberSectorOn(S.getMemberById('mov'), iso(-90)), 'Med. 3-B');
  assert.strictEqual(S.getMemberMainSector(S.getMemberById('mov'), iso(-100), iso(-70)), 'Med. 3-B');
  const past = S.filterMembers({ sectors: ['Med. 3-B'] }, iso(-90));
  assert(Array.from(past).some(function (m) { return m.id === 'mov'; }), 'Person counted in the ward where they were on that date');
  const now = S.filterMembers({ sectors: ['Med. 3-B'] }, iso(0));
  assert(!Array.from(now).some(function (m) { return m.id === 'mov'; }), 'Not counted there after moving');
  const snapPast = S.getDaySnapshot(iso(-90), {});
  assert.strictEqual(snapPast.sectorMatrix['Med. 3-B'].total, 2, 'Day snapshot uses the placement of that day');

  // 3. Vista Serviço: coordenadores vêem os motivos de todas as áreas (v3.1.0: também as baixas); mínimos de cobertura incluídos
  S.setDemoUser('cA');
  const ov = await S.getServiceOverview(iso(0), iso(7));
  const r = function (id) { return Array.from(ov.absences).find(function (a) { return a.memberId === id && a.startDate === iso(id === 'p3b' ? 2 : 1); }); };
  assert.strictEqual(r('p3b').reason, 'Férias', 'Own area: holiday reason shown');
  assert.strictEqual(r('p1a').reason, 'Férias', 'Other area: reason shown to coordinators (v2.13.0)');
  assert(Array.from(ov.absences).some(function (a) { return a.reason === 'Baixa/Atestado'; }), 'Coordinators see the real reason in every area (v3.1.0)');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ov.rules)), [{ sector: 'Med. 3-B', category: 'TOTAL', minPresent: 2 }]);
  S.setDemoUser('dir');
  const ovAdmin = await S.getServiceOverview(iso(0), iso(7));
  assert.strictEqual(Array.from(ovAdmin.absences).find(function (a) { return a.memberId === 'p1a'; }).reason, 'Férias', 'Administrator sees reasons everywhere');

  // 3b. Direção/Coordenações: regra conjunta; gestor de enfermaria não vê coordenadores
  S.setDemoUser('dir');
  await S.saveCoverageRule('Direção', 'TOTAL', 4);
  // Dia útil a partir de hoje+3 (os alertas só contam em dias úteis; o teste não pode depender do dia da semana)
  let dOff = 3;
  while (App.Dates.isWeekend(iso(dOff)) || App.Dates.getHoliday(iso(dOff), [])) dOff++;
  const snapDir = S.getDaySnapshot(iso(dOff), {});
  assert(Array.from(snapDir.coverageAlerts).some(function (al) { return al.sector === 'Direção' && al.totalInGroup === 3 && al.actualPresent === 3; }), 'Joint Direção/Coordenações rule counts dir+coordinators');
  S.setDemoUser('cB');
  assert(!S.Permissions.canManageCoverageRules('Direção'), 'Only administrators set the joint rule');

  // 4. Backup semanal e estado da ausência também para o Administrador; coluna Área nas exportações
  const backupCode = fs.readFileSync(path.join(rootDir, 'js/backup.js'), 'utf8');
  assert(/isLeadershipRole\(user\.role\)/.test(backupCode), 'Weekly backup must include Administrador');
  const modalsCode = fs.readFileSync(path.join(rootDir, 'js/modals.js'), 'utf8');
  assert(/App\.isLeadershipRole\(user\.role\) && canEdit/.test(modalsCode), 'Absence status field for Administrador');
  assert.strictEqual(App.getSectorAreaLabel('Med. 2-F'), 'Área D');
  assert.strictEqual(App.getSectorAreaLabel('Direção'), 'Direção do Serviço');
  const xlsxCode = fs.readFileSync(path.join(rootDir, 'js/xlsx-export.js'), 'utf8');
  assert(!/'1-D \|/.test(xlsxCode), 'Template example must use the new ward names');
  assert((xlsxCode.match(/'Enfermaria', 'Área'/g) || []).length >= 2, 'Exports must include the Área column');

  // 5. Ecrã de entrada, textos do Serviço e migração SQL
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert(indexHtml.includes('id="login-gate"') && indexHtml.includes('assets/logotipo.png'), 'Login screen with logo');
  const css = fs.readFileSync(path.join(rootDir, 'css/styles.css'), 'utf8');
  assert(css.includes('fundo-login-16x9.jpg') && css.includes('fundo-login-9x16.jpg'), 'Login background images');
  const about = String(App.Views.About.render());
  assert(!/Área C do Serviço/.test(about), 'Privacy notice must describe the whole Service');
  assert(/Vista do Serviço/.test(about), 'Privacy notice must explain the Service view');
  // Manuais (v2.11.0): fonte única, imagens e PDF presentes, ids únicos, manual navegável na app.
  const MC = App.ManualContent;
  assert(MC && MC.manuals.resumido && MC.manuals.detalhado, 'Both manuals exist');
  const ids = new Set();
  MC.order.forEach(function (k) {
    const m = MC.manuals[k];
    assert(fs.existsSync(path.join(rootDir, 'manuais', m.file)), 'PDF exists: ' + m.file);
    m.chapters.forEach(function (ch) {
      assert(!ids.has(ch.id), 'Unique chapter id ' + ch.id); ids.add(ch.id);
      ch.sections.forEach(function (sec) {
        assert(!ids.has(sec.id), 'Unique section id ' + sec.id); ids.add(sec.id);
        sec.blocks.forEach(function (b) {
          if (b.t === 'fig') assert(fs.existsSync(path.join(rootDir, 'manuais/img', b.src)), 'Manual image exists: ' + b.src);
        });
      });
    });
  });
  const det = JSON.stringify(MC.manuals.detalhado);
  assert(/Colocações por período/.test(det) && /Administrador/.test(det) && /Terminar sessão/.test(det), 'Detailed manual covers placements, roles and account menu');
  const mHtml = App.Manual.renderHtml();
  assert(mHtml.includes('id="mn-search"') && mHtml.includes('data-mn-download="resumido"') && mHtml.includes('data-mn-download="detalhado"') && mHtml.includes('<details class="mn-chapter"'), 'In-app manual is searchable, collapsible and offers both PDFs');
  assert(!/<script/i.test(mHtml), 'Manual HTML has no scripts');
  const sync = fs.readFileSync(path.join(rootDir, 'desktop/sync-web.js'), 'utf8');
  assert(sync.includes("'manuais'"), 'Desktop build copies the manuals');
  const mig = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.3.1_vista_servico.sql'), 'utf8');
  const schema = fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8');
  assert(/private\.member_in_area\(a\.member_id, v_area/.test(mig) && /'rules'/.test(mig), 'Migration hides other-area reasons and returns rules');
  const fnOf = function (src) { return src.slice(src.indexOf('create or replace function public.get_service_overview'), src.indexOf('grant execute on function public.get_service_overview')); };
  // A versão mais recente da função está na actualização 3.1.0 (motivo real para os Coordenadores).
  const mig310 = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/3.1.0_decisoes_da_auditoria.sql'), 'utf8');
  const mig2130 = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.13.0_coordenadores_consulta_total.sql'), 'utf8');
  assert.strictEqual(fnOf(mig310), fnOf(schema), 'Latest migration and schema.sql must define the same function');
  const polOf = function (src, pol) { const i = src.indexOf('create policy ' + pol); return src.slice(i, src.indexOf('  );', i)); };
  ['rules_select', 'audit_logs_select'].forEach(function (pol) {
    assert.strictEqual(polOf(mig2130, pol), polOf(schema, pol), 'Migration 2.13.0 and schema.sql define the same ' + pol);
  });
  // 2.14.0: Gestor de Sector gere o seu sector; Membro Plus recebe só o diretório da enfermaria
  const mig2140 = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.14.0_gestor_e_membro_plus.sql'), 'utf8');
  assert.strictEqual(polOf(mig310, 'absences_select'), polOf(schema, 'absences_select'), 'Migration 3.1.0 and schema.sql define the same absences_select');
  ['members_select', 'members_update', 'members_delete'].forEach(function (pol) {
    assert.strictEqual(polOf(mig2140, pol), polOf(schema, pol), 'Migration 2.14.0 and schema.sql define the same ' + pol);
  });
  const fnSrc = function (src, name) { const i = src.indexOf('create or replace function ' + name); return src.slice(i, src.indexOf('$$;', i)); };
  assert.strictEqual(fnSrc(mig310, 'public.get_sector_directory'), fnSrc(schema, 'public.get_sector_directory'), 'Latest directory (3.1.0) and schema.sql match');
  ['private.gestor_manages'].forEach(function (f) {
    assert.strictEqual(fnSrc(mig2140, f), fnSrc(schema, f), 'Migration 2.14.0 and schema.sql define the same ' + f);
  });
  assert(!/in \('gestor_sector', 'consulta', 'membro_plus'\)/.test(polOf(schema, 'members_select')), 'Membro Plus no longer reads full member records');
  assert(/private\.coord_sees[\s\S]*?= 'coordenador', false\) and p_member is not null/.test(mig2130), 'Coordinators view every area in 2.13.0');
}

async function testCreateAndRemoveAreas() {
  const box = createAppSandbox();
  const App = box.sandbox.App;
  const S = App.Store;
  const db = {
    areas: App.CONFIG.AREAS.map(function (a, i) { return { id: a.id, name: a.name, color: a.color, sortOrder: i + 1, active: true }; }),
    sectors: App.CONFIG.SECTORS.map(function (x, i) { return Object.assign({ sortOrder: i * 10, active: true }, x); }),
    members: [
      { id: 'dir', userId: 'u-dir', name: 'Director', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'cA', userId: 'u-ca', name: 'Coord A', sector: 'Coord. A', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'cD', userId: 'u-cd', name: 'Coord D', sector: 'Coord. D', category: 'Especialista', role: 'coordenador', active: true }
    ]
  };
  const deleted = [];
  App.Cloud = {
    isConfigured: function () { return true; },
    isSdkAvailable: function () { return true; },
    upsertArea: async function (a) { db.areas = db.areas.filter(function (x) { return x.id !== a.id; }).concat([Object.assign({}, a)]); },
    deleteArea: async function (id) { deleted.push(id); db.areas = db.areas.filter(function (x) { return x.id !== id; }); },
    upsertSector: async function (x) { db.sectors = db.sectors.filter(function (y) { return y.id !== x.id; }).concat([Object.assign({}, x)]); },
    fetchAllData: async function () {
      return { members: db.members, absences: [], assignments: [], areas: db.areas.slice().sort(function (a, b) { return a.sortOrder - b.sortOrder; }), sectors: db.sectors, coverageRules: [], settings: {} };
    }
  };
  const st = S.getState();
  st.mode = 'cloud';
  st.members = db.members.slice();
  st.cloudUser = { id: 'u-dir' };

  // Criar a Área E com a respetiva Coordenação
  await S.saveArea({ isNew: true, id: 'e', name: '', color: '#8b5cf6', createCoordination: true });
  assert(App.CONFIG.AREAS.some(function (a) { return a.id === 'E' && a.name === 'Área E'; }), 'New area E is active');
  assert(/^data:image\/svg\+xml/.test(App.getAreaMeta('E').badge), 'New area gets a generated badge');
  assert.strictEqual(App.getAreaMeta('A').badge, 'icons/areas/area-A.png', 'A–D keep their drawn badges');
  assert(App.CONFIG.SECTORS.some(function (x) { return x.id === 'Coord. E' && x.areaId === 'E' && x.isCoordination; }), 'Coord. E created');
  await assert.rejects(S.saveArea({ isNew: true, id: 'E', name: 'Outra', color: '#000000' }), /Já existe/);
  await assert.rejects(S.saveArea({ isNew: true, id: 'DIR', name: 'X', color: '#000000' }), /código/);

  // Área D tem pessoas ativas: não pode ser removida
  await assert.rejects(S.removeArea('D'), /pessoa ativa/);
  // Área E (só com a Coordenação, sem pessoas) é removida: fica inativa com a Coordenação desativada
  await S.removeArea('E');
  assert(!App.CONFIG.AREAS.some(function (a) { return a.id === 'E'; }), 'Area E no longer listed');
  assert.strictEqual(App.getAreaMeta('E').name, 'Área E', 'Removed area name kept for history');
  assert(!App.CONFIG.SECTORS.some(function (x) { return x.id === 'Coord. E'; }), 'Coord. E deactivated');
  await assert.rejects(S.saveArea({ isNew: true, id: 'E', name: 'Área E', color: '#000000' }), /Reative-a/);
  await S.restoreArea('E');
  assert(App.CONFIG.AREAS.some(function (a) { return a.id === 'E'; }) && App.CONFIG.SECTORS.some(function (x) { return x.id === 'Coord. E'; }), 'Area E and its coordination reactivated');

  // Área sem enfermarias é apagada de vez
  await S.saveArea({ isNew: true, id: 'F', name: 'Área F', color: '#123456', createCoordination: false });
  await S.removeArea('F');
  assert.deepStrictEqual(deleted, ['F'], 'Empty area is deleted');

  // Só os Administradores
  st.cloudUser = { id: 'u-ca' };
  await assert.rejects(S.saveArea({ isNew: true, id: 'G', name: 'Área G', color: '#123456' }), /Administrador/);
  await assert.rejects(S.removeArea('E'), /Administrador/);

}

async function testBackupWarningAndAdminAudit() {
  const box = createAppSandbox();
  box.load('js/backup.js');
  const App = box.sandbox.App;
  const S = App.Store;
  const st = S.getState();
  st.members = [
    { id: 'dir', userId: 'u-dir', name: 'Director', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
    { id: 'cA', userId: 'u-ca', name: 'Coord A', sector: 'Coord. A', category: 'Especialista', role: 'coordenador', active: true },
    { id: 'cC', userId: 'u-cc', name: 'Coord C', sector: 'Coord. C', category: 'Especialista', role: 'coordenador', active: true }
  ];
  st.mode = 'cloud';
  st.cloudUser = { id: 'u-dir' };
  st.settings = Object.assign({}, st.settings, { lastBackupAt: null });
  const recorded = [];
  App.Cloud = { isConfigured: () => true, isSdkAvailable: () => true, recordServiceBackup: async () => { recorded.push(1); return new Date().toISOString(); }, insertAuditLog: async () => {} };
  assert(App.Backup.needsAdminWarning(), 'Administrator warned when there is no service backup');
  st.settings.lastBackupAt = new Date(Date.now() - 8 * 86400000).toISOString();
  assert(App.Backup.needsAdminWarning(), 'Administrator warned after 7 days');
  st.settings.lastBackupAt = new Date(Date.now() - 2 * 86400000).toISOString();
  assert(!App.Backup.needsAdminWarning(), 'No warning with a recent service backup');
  st.settings.lastBackupAt = null;
  App.UI = { toast: function () {} };
  box.sandbox.desktopBridge = { saveBackup: async function (name) { return { ok: true, path: 'C:\\' + name }; } };
  await App.Backup.maybeRunWeekly({ force: true });
  assert.strictEqual(recorded.length, 1, 'Administrator backup is recorded for the whole Service');
  assert(!App.Backup.needsAdminWarning(), 'Warning cleared after backup');
  st.cloudUser = { id: 'u-ca' };
  assert(!App.Backup.needsAdminWarning(), 'Coordinators never get the Service backup warning');

  // Auditoria (v2.13.0): o Coordenador consulta o registo de todas as áreas
  st.auditLogs = [];
  st.cloudUser = { id: 'u-dir' };
  st.auditLogs.push(
    { id: 'a1', actorRole: 'administrador', sector: 'Med. 3-B', area: 'A', summary: 'admin 3-B' },
    { id: 'a2', actorRole: 'administrador', sector: '', area: '', summary: 'admin geral' },
    { id: 'a3', actorRole: 'administrador', sector: 'Med. 1-D', area: 'C', summary: 'admin 1-D' }
  );
  st.cloudUser = { id: 'u-ca' };
  assert.deepStrictEqual(Array.from(S.getVisibleAuditLogs()).map(e => e.id), ['a1', 'a2', 'a3'], 'Coord A sees the audit log of every area');
  st.cloudUser = { id: 'u-dir' };
  assert.strictEqual(S.getVisibleAuditLogs().length, 3, 'Administrator sees everything');
}

async function testNonTeamUsersAndScopes() {
  const sampleData = {
    members: [
      { id: 'adm', name: 'Admin', email: 'adm@x.pt', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'sec', name: 'Secretária', email: 'sec@x.pt', sector: 'Med. 1-A', category: 'Outro', role: 'coordenador', active: true, teamMember: false, jobTitle: 'Secretariado', accessScopes: ['area:B', 'area:D'] },
      { id: 'con', name: 'Auditor', email: 'con@x.pt', sector: 'Med. 1-D', category: 'Outro', role: 'consulta', active: true, teamMember: false, jobTitle: 'Auditoria', accessScopes: ['sector:Med. 1-D', 'sector:Med. 3-B'] },
      { id: 'gesB', name: 'Gestor B', email: 'g@x.pt', sector: 'Med. 1-B', category: 'Especialista', role: 'gestor_sector', active: true, accessScopes: ['sector:Med. 2-B'] },
      { id: 'pa', name: 'Pessoa A', email: 'pa@x.pt', sector: 'Med. 3-B', category: 'Especialista', role: 'membro', active: true },
      { id: 'pb', name: 'Pessoa B', email: 'pb@x.pt', sector: 'Med. 1-B', category: 'Especialista', role: 'membro', active: true },
      { id: 'pc', name: 'Pessoa C', email: 'pc@x.pt', sector: 'Med. 1-D', category: 'Especialista', role: 'membro', active: true },
      { id: 'pd', name: 'Pessoa D', email: 'pd@x.pt', sector: 'Med. 2-B', category: 'Especialista', role: 'membro', active: true }
    ],
    absences: [
      { id: 'a1', memberId: 'pa', startDate: '2026-05-04', endDate: '2026-05-04', reason: 'Férias', period: 'full', status: 'pendente' },
      { id: 'a2', memberId: 'pb', startDate: '2026-05-04', endDate: '2026-05-04', reason: 'Férias', period: 'full', status: 'pendente' },
      { id: 'a4', memberId: 'pd', startDate: '2026-05-04', endDate: '2026-05-04', reason: 'Férias', period: 'full', status: 'pendente' }
    ],
    internRotations: [], internEvaluations: [], coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'adm'
  };
  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  const App = sandbox.App;
  const S = App.Store;
  S.init();
  const ids = function (list) { return Array.from(list).map(function (m) { return m.id; }).sort(); };

  // Administrador: os utilizadores fora da equipa não entram na lista da equipa nem nas contagens
  assert.deepStrictEqual(ids(S.getActiveMembers()), ['adm', 'gesB', 'pa', 'pb', 'pc', 'pd'], 'Non-team users excluded from team lists');
  await assert.rejects(S.saveAbsence({ memberId: 'sec', startDate: '2026-06-01', endDate: '2026-06-01', reason: 'Férias', period: 'full' }), /fora da equipa/);
  // Utilizador fora da equipa sem âmbito (e sem ser administrador) é recusado
  await assert.rejects(S.saveMember({ name: 'Sem âmbito', email: 'x@x.pt', sector: 'Med. 1-A', category: 'Outro', role: 'consulta', teamMember: false, accessScopes: [] }), /âmbito/);
  const saved = await S.saveMember({ name: 'RH', email: 'rh@x.pt', sector: 'Med. 1-A', category: 'Especialista', role: 'consulta', teamMember: false, jobTitle: 'Recursos Humanos', accessScopes: ['area:C', 'area:XYZ', 'area:C'] });
  assert.strictEqual(saved.category, 'Outro', 'Non-team user forced to category Outro');
  assert.strictEqual(saved.vacationQuota, 0, 'Non-team user has no vacation quota');
  assert.deepStrictEqual(Array.from(saved.accessScopes), ['area:C'], 'Scopes are validated and de-duplicated');

  // Secretariado com perfil de Coordenador nas Áreas B e D
  S.setDemoUser('sec');
  assert.deepStrictEqual(Array.from(S.Permissions.getMyAreas()).sort(), ['B', 'D'], 'Secretary areas from scopes only');
  assert.deepStrictEqual(ids(S.getActiveMembers()), ['adm', 'gesB', 'pa', 'pb', 'pc', 'pd'], 'Secretary with Coordinator profile views every area (v2.13.0)');
  assert.strictEqual(S.Permissions.canApproveAbsence(sampleData.absences[1]), true, 'Secretary (coordinator) approves in area B');
  assert.strictEqual(S.Permissions.canApproveAbsence(sampleData.absences[2]), true, 'Secretary (coordinator) approves in area D');
  assert.strictEqual(S.Permissions.canApproveAbsence(sampleData.absences[0]), false, 'Secretary cannot approve in area A');
  assert.ok(S.Permissions.getAssignableSectors().every(function (x) { return x.areaId === 'B' || x.areaId === 'D'; }), 'Assignable sectors limited to B and D');
  await assert.rejects(S.saveMember({ id: 'pb', name: 'Pessoa B', email: 'pb@x.pt', sector: 'Med. 1-B', category: 'Especialista', role: 'membro', accessScopes: ['area:A'] }), /Administrador/);

  // Consulta com duas enfermarias de áreas diferentes
  S.setDemoUser('con');
  assert.deepStrictEqual(ids(S.getActiveMembers()), ['pa', 'pc'], 'Consultation user sees its two wards');
  assert.deepStrictEqual(Array.from(S.Permissions.getVisibleSectors()).map(function (x) { return x.id; }).sort(), ['Med. 1-D', 'Med. 3-B'], 'Visible wards = scopes');

  // Membro da equipa com âmbito adicional
  S.setDemoUser('gesB');
  assert.deepStrictEqual(ids(S.getActiveMembers()), ['gesB', 'pb', 'pd'], 'Ward manager sees own ward plus extra ward');
  assert.strictEqual(S.Permissions.canApproveAbsence(sampleData.absences[2]), true, 'Ward manager approves in the extra ward');

  // Base de dados: migração 2.9.0 cria colunas, âmbitos e protecção dos campos de Administrador
  const mig = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.9.0_convites_e_ambitos.sql'), 'utf8');
  ['team_member', 'access_scopes', 'invited_at', 'private.my_has_sector', 'private.member_in_my_areas', 'protect_admin_member_fields'].forEach(function (k) {
    assert.ok(mig.includes(k), 'Migration 2.9.0 includes ' + k);
  });
  const fn = fs.readFileSync(path.join(rootDir, 'supabase/functions/convidar-utilizador/index.ts'), 'utf8');
  assert.ok(/role !== 'administrador'/.test(fn) && /inviteUserByEmail/.test(fn) && !/SERVICE_ROLE_KEY['"]?\s*[:=]\s*['"]ey/.test(fn), 'Invite function checks admin and never embeds keys');
}

async function testCoordinatorReadOnlyOtherAreas() {
  const sampleData = {
    members: [
      { id: 'adm', name: 'Admin', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'cA', name: 'Coord A', sector: 'Coord. A', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'iA', name: 'Interno A', sector: 'Med. 3-B', category: 'Interno Formação Específica', role: 'membro', active: true },
      { id: 'iB', name: 'Interno B', sector: 'Med. 1-A', category: 'Interno Formação Específica', role: 'membro', active: true },
      { id: 'sA', name: 'Aluno A', sector: 'Med. 3-C', category: 'Aluno', role: 'sem_acesso', active: true },
      { id: 'sB', name: 'Aluno B', sector: 'Med. 2-B', category: 'Aluno', role: 'sem_acesso', active: true }
    ],
    absences: [],
    internRotations: [
      { id: 'rA', memberId: 'iA', title: 'Cardiologia', startDate: '2026-12-01', endDate: '2026-12-31', rotationType: 'externo', location: '' },
      { id: 'rB', memberId: 'iB', title: 'Nefrologia', startDate: '2026-12-01', endDate: '2026-12-31', rotationType: 'externo', location: '' }
    ],
    internEvaluations: [], studentEvaluations: [], coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'cA'
  };
  const { sandbox, load } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  load('js/views/internos.js');
  load('js/views/alunos.js');
  const App = sandbox.App;
  App.Cloud.loadSavedConfig = function () { return null; };
  App.UI = { getTheme: function () { return 'light'; }, getPalette: function () { return 'teal'; }, getFont: function () { return 'system'; }, toast: function () {} };
  const S = App.Store;
  S.init();
  const attrIds = function (html, attr) { const re = new RegExp(attr + '="([^"]+)"', 'g'); const out = []; let m; while ((m = re.exec(html))) out.push(m[1]); return Array.from(new Set(out)).sort(); };
  App.Views.Interns.setSubTab('lista');
  const iHtml = App.Views.Interns.render();
  assert.deepStrictEqual(attrIds(iHtml, 'data-edit-intern'), ['iA'], 'Coordinator edits interns of own area only');
  assert.deepStrictEqual(attrIds(iHtml, 'data-delete-intern'), ['iA'], 'Coordinator removes interns of own area only');
  assert(iHtml.indexOf('Interno B') >= 0 && iHtml.indexOf('Só consulta') >= 0, 'Interns of other areas are shown read-only');
  App.Views.Interns.setSubTab('estagios');
  assert.deepStrictEqual(attrIds(App.Views.Interns.render(), 'data-del-rot'), ['rA'], 'Coordinator manages rotations of own area only');
  App.Views.Students.setSubTab('lista');
  const sHtml = App.Views.Students.render();
  assert.deepStrictEqual(attrIds(sHtml, 'data-edit-student'), ['sA'], 'Coordinator edits students of own area only');
  assert.deepStrictEqual(attrIds(sHtml, 'data-delete-student'), ['sA'], 'Coordinator removes students of own area only');
  assert(sHtml.indexOf('Aluno B') >= 0, 'Students of other areas are visible');
  await assert.rejects(S.saveMember({ id: 'sB', name: 'Aluno B2', sector: 'Med. 2-B', category: 'Aluno', role: 'sem_acesso' }), /Sem permissão/);
  S.setDemoUser('adm');
  assert.deepStrictEqual(attrIds(App.Views.Students.render(), 'data-edit-student'), ['sA', 'sB'], 'Administrator edits every student');
}

async function testGestorAndMemberPlusProfiles() {
  const sampleData = {
    members: [
      { id: 'cA', name: 'Coord A', sector: 'Coord. A', category: 'Especialista', role: 'coordenador', active: true },
      { id: 'gs', name: 'Gestor 3B', email: 'gs@x.pt', sector: 'Med. 3-B', category: 'Especialista', role: 'gestor_sector', active: true },
      { id: 'mp', name: 'Plus 3B', email: 'mp@x.pt', sector: 'Med. 3-B', category: 'Especialista', role: 'membro_plus', active: true },
      { id: 'mc', name: 'Classico 3B', email: 'mc@x.pt', sector: 'Med. 3-B', category: 'Especialista', role: 'membro', active: true, mecanografico: '777' },
      { id: 'iA', name: 'Interno 3B', email: 'i@x.pt', sector: 'Med. 3-B', category: 'Interno Formação Específica', role: 'membro', active: true, mecanografico: '4242' },
      { id: 'oC', name: 'Outro 3C', sector: 'Med. 3-C', category: 'Especialista', role: 'membro', active: true }
    ],
    absences: [
      { id: 'a1', memberId: 'mc', startDate: '2026-12-10', endDate: '2026-12-11', period: 'full', reason: 'Baixa/Atestado', notes: 'privado', status: 'aprovada' }
    ],
    internRotations: [{ id: 'rA', memberId: 'iA', title: 'Cardiologia', startDate: '2026-12-01', endDate: '2026-12-31', rotationType: 'externo', location: '' }],
    internEvaluations: [{ id: 'eA', memberId: 'iA', evaluationDate: '2026-12-05', score: 17, notes: 'x' }],
    studentEvaluations: [], coverageRules: [],
    settings: { customHolidays: [], alertOnlyWorkingDays: true },
    demoUserId: 'gs'
  };
  const { sandbox, load } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  load('js/views/internos.js');
  const App = sandbox.App;
  App.Cloud.loadSavedConfig = function () { return null; };
  App.UI = { getTheme: function () { return 'light'; }, getPalette: function () { return 'teal'; }, getFont: function () { return 'system'; }, toast: function () {} };
  const S = App.Store, P = S.Permissions;
  S.init();
  // Gestor de Sector
  assert.deepStrictEqual(Array.from(P.getAssignableRoles()), ['membro_plus', 'membro', 'consulta', 'sem_acesso'], 'Gestor assigns roles up to Membro Plus');
  assert.deepStrictEqual(Array.from(P.getAssignableSectors()).map(function (x) { return x.id; }), ['Med. 3-B'], 'Gestor assigns only own sector');
  assert(P.canManageMember(S.getMemberById('mp')) && P.canManageMember(S.getMemberById('iA')), 'Gestor manages people of own sector');
  assert(!P.canManageMember(S.getMemberById('gs')) && !P.canManageMember(S.getMemberById('oC')), 'Gestor does not manage self or other sectors');
  assert(P.canViewAnalyticsTab() && P.canManageInterns(), 'Gestor keeps Análises and manages interns');
  await S.saveMember({ name: 'Novo 3B', email: 'n@x.pt', sector: 'Med. 3-B', category: 'Especialista', role: 'membro', active: true, teamMember: true });
  await assert.rejects(S.saveMember({ name: 'Novo 3C', sector: 'Med. 3-C', category: 'Especialista', role: 'membro', active: true, teamMember: true }), /seu sector/);
  await assert.rejects(S.saveMember({ name: 'Novo G', sector: 'Med. 3-B', category: 'Especialista', role: 'gestor_sector', active: true, teamMember: true }));
  await assert.rejects(S.saveMember(Object.assign({}, S.getMemberById('mc'), { sector: 'Med. 3-C' })));
  await S.deleteMember('mc');
  assert(!S.getMemberById('mc'), 'Gestor removes a member of own sector');
  // Membro Plus (Modo Local: a vista é mascarada como na Cloud)
  sampleData.demoUserId = 'mp';
  const sb2 = createAppSandbox({ gpmi_dados_v1: JSON.stringify(sampleData) });
  sb2.load('js/views/internos.js');
  const A2 = sb2.sandbox.App;
  A2.Cloud.loadSavedConfig = function () { return null; };
  A2.UI = App.UI;
  A2.Store.init();
  const P2 = A2.Store.Permissions;
  assert(P2.isLimitedViewer() && !P2.canViewAnalyticsTab() && !P2.canViewEvaluations(), 'Membro Plus: limited, no Análises, no evaluations');
  const st2 = A2.Store.getState();
  const abs = st2.absences.find(function (a) { return a.id === 'a1'; });
  assert.notStrictEqual(abs.reason, 'Ausência', 'Membro Plus sees the reason of ward colleagues (3.0.1)');
  assert.strictEqual(abs.notes, '', 'Membro Plus does not see absence notes');
  assert.strictEqual(st2.internEvaluations.length, 0, 'Membro Plus sees no evaluations');
  assert.strictEqual(A2.Store.getMemberById('mc').email, '', 'Membro Plus does not see e-mails of others');
  assert.strictEqual(A2.Store.getMemberById('mc').mecanografico, '', 'Membro Plus does not see identification of specialists');
  assert.strictEqual(A2.Store.getMemberById('iA').mecanografico, '4242', 'Membro Plus sees identification of interns');
  const teamHtml = A2.Views.Team.render();
  assert(teamHtml.indexOf('Pessoas do Sector') >= 0 && teamHtml.indexOf('mc@x.pt') < 0 && teamHtml.indexOf('Exportar') < 0, 'Membro Plus Equipa shows names only');
  A2.Views.Interns.setSubTab('lista');
  const iHtml = A2.Views.Interns.render();
  assert(iHtml.indexOf('Interno 3B') >= 0 && iHtml.indexOf('4242') >= 0 && iHtml.indexOf('i@x.pt') < 0, 'Membro Plus interns list: name and identification');
  // Membro Clássico
  A2.Store.setDemoUser('mc');
  assert(!A2.Store.Permissions.canViewAnalyticsTab(), 'Membro Clássico has no Análises');
  assert(!A2.Store.Permissions.canViewMember(A2.Store.getMemberById('mp')), 'Membro Clássico does not see other members');
  // SQL 2.14.0
  const sql = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.14.0_gestor_e_membro_plus.sql'), 'utf8');
  ['private.gestor_manages', 'public.get_sector_directory', 'assignments_select', 'private.i_am_dir'].forEach(function (k) {
    assert(sql.indexOf(k) >= 0, '2.14.0 SQL contains ' + k);
  });
}

// v2.18.0: correções da auditoria independente (segurança, inatividade, cópias, notificações, acessibilidade).
async function testAuditFixes218() {
  const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');
  const { sandbox, storage, load } = createAppSandbox();
  const App = sandbox.App;

  // Inatividade: valor por omissão, 0 = nunca, limites.
  assert.strictEqual(App.idleLogoutMinutes({}), 30);
  assert.strictEqual(App.idleLogoutMinutes({ idleLogoutMinutes: 0 }), 0);
  assert.strictEqual(App.idleLogoutMinutes({ idleLogoutMinutes: '15' }), 15);
  assert.strictEqual(App.idleLogoutMinutes({ idleLogoutMinutes: 999 }), 480);
  assert.strictEqual(App.idleLogoutMinutes({ idleLogoutMinutes: -3 }), 30);

  // Temporizador: aviso no último minuto e fim de sessão ao atingir o limite (relógio simulado).
  let now = 1000000;
  const FakeDate = function () { return new Date(now); };
  FakeDate.now = function () { return now; };
  sandbox.Date = Object.assign(FakeDate, { parse: Date.parse, UTC: Date.UTC });
  sandbox.addEventListener = function () {};
  sandbox.setInterval = function () { return 1; };
  const appended = [];
  sandbox.document.body = { appendChild: function (el) { appended.push(el); el.parentNode = { removeChild: function () { appended.splice(appended.indexOf(el), 1); } }; } };
  sandbox.document.createElement = function () {
    return { style: {}, setAttribute: function () {}, querySelector: function () { return { addEventListener: function () {}, focus: function () {}, textContent: '' }; } };
  };
  load('js/idle-logout.js');
  let loggedOut = 0;
  let active = true;
  sandbox.App.IdleLogout.start({ getMinutes: () => 30, isActive: () => active, onTimeout: () => { loggedOut++; } });
  now += 28 * 60000; await sandbox.App.IdleLogout.check();
  assert.strictEqual(appended.length, 0, 'No warning before the last minute');
  now += 90000; await sandbox.App.IdleLogout.check();
  assert.strictEqual(appended.length, 1, 'Warning shown in the last minute');
  sandbox.App.IdleLogout.markActivity(true);
  assert.strictEqual(appended.length, 0, 'Activity hides the warning');
  now += 31 * 60000; await sandbox.App.IdleLogout.check();
  assert.strictEqual(loggedOut, 1, 'Session ends after the idle limit');
  // Atividade noutro separador (localStorage partilhado) adia o fim de sessão.
  now += 29 * 60000; storage[sandbox.App.IdleLogout.ACTIVITY_KEY] = String(now); now += 2 * 60000;
  await sandbox.App.IdleLogout.check();
  assert.strictEqual(loggedOut, 1, 'Activity in another tab keeps the session');
  active = false; now += 120 * 60000; await sandbox.App.IdleLogout.check();
  assert.strictEqual(loggedOut, 1, 'Local mode is never logged out');
  sandbox.Date = Date;

  // Cópia semanal na Web: pede confirmação; «Agora não» não descarrega e adia um dia.
  load('js/backup.js');
  App.Store.getState().members.push({ id: 'zz', name: 'X', active: true });
  let asked = 0;
  App.Modals = { openConfirmModal: async function () { asked++; return false; } };
  const r = await App.Backup.maybeRunWeekly();
  assert.strictEqual(r, null);
  assert.strictEqual(asked, 1, 'Web asks before downloading the weekly backup');
  const meta = JSON.parse(storage[App.Backup.META_KEY] || '{}');
  assert.ok(meta.webSnoozeUntil && !meta.local, 'Declining snoozes and does not record a backup');
  await App.Backup.maybeRunWeekly();
  assert.strictEqual(asked, 1, 'No second question on the same day');

  // (2.18.1) E-mail repetido: mensagem clara, indicando a ficha existente.
  const st = App.Store.getState();
  const base = st.members.find((m) => m.active !== false && m.teamMember !== false);
  await App.Store.saveMember({ name: 'Original Teste', email: 'dup.teste@exemplo.pt', sector: base.sector, category: 'Especialista', role: 'membro' });
  const someone = st.members.find((m) => m.email === 'dup.teste@exemplo.pt');
  assert.ok(someone, 'Test member with e-mail created');
  {
    let msg = '';
    try {
      await App.Store.saveMember({ name: 'Duplicado Teste', email: someone.email.toUpperCase(), sector: someone.sector, category: 'Especialista', role: 'membro' });
    } catch (e) { msg = e.message; }
    assert.ok(/já está na ficha de/.test(msg), 'Duplicate e-mail gives a clear message: ' + msg);
  }
  assert.ok(/delete\(\)\.eq\('id', id\)\.select\('id'\)/.test(read('js/supabase-client.js')), 'Member delete checks the deleted row');

  // Ficheiros: SQL, função de convites, publicação Web, acessibilidade, mapeamentos.
  const schema = read('supabase/schema.sql');
  const mig = read('supabase/migracoes/2.18.0_seguranca_e_definicoes.sql');
  for (const sql of [schema, mig]) {
    assert.ok(/email_confirmed_at is not null/.test(sql), 'claim_member_profile requires a confirmed e-mail');
    assert.ok(/function public\.purge_audit_logs/.test(sql) && /greatest\(coalesce\(p_months, 24\), 12\)/.test(sql));
    assert.ok(/idle_logout_minutes/.test(sql) && /email_notifications/.test(sql));
    assert.ok(/function public\.absence_notification_payload/.test(sql) && /to service_role/.test(sql));
  }
  const inv = read('supabase/functions/convidar-utilizador/index.ts');
  assert.ok(inv.includes("'http://localhost:', 'http://localhost/'") && !inv.includes("'http://localhost']"), 'Strict localhost redirect prefixes');
  assert.ok(/existing\.email_confirmed_at/.test(inv), 'Unconfirmed accounts are not linked by invitation');
  const notif = read('supabase/functions/notificar/index.ts');
  assert.ok(/absence_notification_payload/.test(notif) && /secure: port === 465/.test(notif));
  const pages = read('.github/workflows/pages.yml');
  assert.ok(pages.indexOf('node scripts/test.js') > 0 && pages.indexOf('node scripts/test.js') < pages.indexOf('upload-pages-artifact'), 'Tests run before the Pages deploy');
  assert.ok(/cp -r [^\n]*manuais _site\//.test(pages), 'Manuals folder published on the web');
  const mgmt = read('js/views/management.js');
  assert.ok(/rule-input[^\n]*aria-label="' \+ App\.escapeHtml\('Mínimo de presentes/.test(mgmt), 'Coverage inputs have aria-labels');
  const client = read('js/supabase-client.js');
  assert.ok(/idle_logout_minutes: App\.idleLogoutMinutes\(settings\)/.test(client) && /email_notifications: settings\.emailNotifications === true/.test(client));
  assert.ok(read('sw.js').includes("'./js/idle-logout.js'") && read('index.html').includes('js/idle-logout.js'));
  assert.ok(/nav-placement-badge/.test(read('index.html')));
  assert.ok(/Version 4\./.test(read('vendor/jspdf.umd.min.js').slice(0, 400)), 'jsPDF 4.x bundled');
  const pkg = JSON.parse(read('desktop/package.json'));
  assert.ok(parseInt(String(pkg.devDependencies.electron).replace(/\D*/, ''), 10) >= 43, 'Supported Electron major');
  // (2.30.1) Instalador mais leve: só as línguas usadas (main.js pede pt-PT; en-US é a reserva do Chromium)
  assert.deepStrictEqual(pkg.build.electronLanguages, ['pt-PT', 'en-US'], 'Only the needed browser languages are packaged');
  assert.strictEqual(pkg.build.nsis.differentialPackage, false, 'Installer must use full compression (no differential updates)');
}

// (2.19.0) Mapa Temporal (Gantt): contagem «presentes/alocados» e exportações.
async function testGanttMap219() {
  const { sandbox, load } = createAppSandbox();
  load('js/views/internos.js');
  load('js/views/alunos.js');
  const App = sandbox.App;
  const st = App.Store.getState();
  const IFE = 'Interno Formação Específica';
  const IFG = 'Interno Formação Geral';
  const person = (id, category, sector, extra) => Object.assign({ id: id, name: 'Pessoa ' + id, title: '', sector: sector, category: category, role: 'membro', active: true, vacationQuota: 22 }, extra || {});
  st.members = st.members.concat([
    person('g-move', IFE, 'Med. 2-A'),
    person('g-rot', IFE, 'Med. 1-D'),
    person('g-ifg', IFG, 'Med. 1-D', { stayStartDate: '2026-03-16', stayEndDate: '2026-05-31' }),
    person('g-alu', 'Aluno', 'Med. 1-D', { stayStartDate: '2026-03-02', stayEndDate: '2026-03-13' })
  ]);
  // Mudou de enfermaria a 10 de Abril: em Abril passou mais dias na nova.
  st.assignments = [
    { id: 'a1', memberId: 'g-move', sectorId: 'Med. 1-D', startDate: '2026-01-01', endDate: '2026-04-09' },
    { id: 'a2', memberId: 'g-move', sectorId: 'Med. 2-A', startDate: '2026-04-10', endDate: null }
  ];
  const abs = (id, memberId, startDate, endDate, status, period) => ({ id: id, memberId: memberId, startDate: startDate, endDate: endDate, status: status || 'aprovada', period: period || 'full', reason: 'Férias' });
  st.absences = [
    // Junho de 2026: 20 dias úteis (feriados a 4 e a 10). 10 ausentes = metade exacta, não conta como presente.
    abs('b1', 'g-move', '2026-06-15', '2026-06-26'),
    // Julho: 23 dias úteis, 11 ausentes = 12 presentes, conta como presente.
    abs('b2', 'g-move', '2026-07-01', '2026-07-15'),
    // Pendentes e rejeitadas não descontam; meios-dias descontam metade.
    abs('b3', 'g-move', '2026-08-01', '2026-08-31', 'pendente'),
    abs('b4', 'g-move', '2026-09-01', '2026-09-30', 'rejeitada'),
    abs('b5', 'g-move', '2026-10-01', '2026-10-31', 'aprovada', 'morning'),
    // IFG: permanência desde 16 de Março (12 dias úteis); 7 ausentes na 2.ª quinzena.
    abs('b6', 'g-ifg', '2026-03-16', '2026-03-24')
  ];
  st.internRotations = [
    { id: 'r1', memberId: 'g-rot', title: 'Cardiologia', rotationType: 'externo', startDate: '2026-02-01', endDate: '2026-02-28' },
    { id: 'r2', memberId: 'g-rot', title: 'Ecografia', rotationType: 'interno', startDate: '2026-03-01', endDate: '2026-03-31' }
  ];
  const only = (ids) => st.members.filter((m) => ids.indexOf(m.id) >= 0);
  const build = (allows) => App.GanttMap.build({ kind: 'internos', year: 2026, members: only(['g-move', 'g-rot', 'g-ifg']), rotations: st.internRotations, allowsSector: allows || (() => true) });
  const r = (months) => months.map(App.GanttMap.ratio);

  const model = build();
  const sec = (id) => model.groups.find((g) => g.sectorId === id);
  const d1 = r(sec('Med. 1-D').months);
  const a2 = r(sec('Med. 2-A').months);
  assert.deepStrictEqual(Array.from(d1), ['2/2', '1/2', '2/3', '2/2', '2/2', '1/1', '1/1', '1/1', '1/1', '1/1', '1/1', '1/1'], 'Med. 1-D');
  assert.deepStrictEqual(Array.from(a2), ['0/0', '0/0', '0/0', '1/1', '1/1', '0/1', '1/1', '1/1', '1/1', '0/1', '1/1', '1/1'], 'Med. 2-A');
  // Quem mudou de enfermaria aparece nas duas, só nos meses respectivos.
  const mv1 = sec('Med. 1-D').rows.find((x) => x.member.id === 'g-move');
  const mv2 = sec('Med. 2-A').rows.find((x) => x.member.id === 'g-move');
  assert.ok(mv1.cells[2] && !mv1.cells[3] && !mv2.cells[2] && mv2.cells[3]);
  // Total do serviço = soma dos sectores (cada pessoa uma só vez) = IFE + IFG.
  const [ife, ifg, tot] = model.footers;
  for (let i = 0; i < 12; i++) {
    for (const k of ['present', 'total']) {
      assert.strictEqual(tot.months[i][k], model.groups.reduce((n, g) => n + g.months[i][k], 0));
      assert.strictEqual(tot.months[i][k], ife.months[i][k] + ifg.months[i][k]);
    }
  }
  assert.strictEqual(App.GanttMap.ratio(ifg.months[2]), '0/1', 'IFG: conta só os dias úteis em que esteve alocado');
  // Filtro por sector: aplica-se à enfermaria de cada mês.
  const f = build((s) => s === 'Med. 2-A');
  assert.strictEqual(f.groups.length, 1);
  assert.strictEqual(App.GanttMap.ratio(f.footers[2].months[0]), '0/0');

  // Alunos
  const alu = App.GanttMap.build({ kind: 'alunos', year: 2026, members: only(['g-alu']), allowsSector: () => true });
  assert.strictEqual(alu.footers.length, 1);
  assert.strictEqual(App.GanttMap.ratio(alu.footers[0].months[2]), '1/1');

  // Ecrã
  App.Views.Interns.setSubTab('mapa');
  const html = App.Views.Interns.render();
  assert.ok(html.includes('id="int-gantt-export"') && html.includes('presentes/alocados') && html.includes('data-gantt-toggle'));
  App.Views.Students.setSubTab('mapa');
  assert.ok(App.Views.Students.render().includes('id="stu-gantt-export"'));

  // CSV: números em linhas separadas (o Excel transformaria «8/12» numa data).
  const csv = App.GanttMap.toCsv(model, { withPeople: true, withRotations: true });
  assert.ok(csv.rows.every((row) => row.length === csv.headers.length));
  assert.ok(!csv.rows.some((row) => row.some((v) => /^\d+\/\d+$/.test(String(v)))));
  assert.ok(csv.rows.some((row) => row.indexOf('Permanência + Estágio externo: Cardiologia') >= 0));
  const csvNoRot = JSON.stringify(App.GanttMap.toCsv(model, { withPeople: true, withRotations: false }));
  assert.ok(!csvNoRot.includes('Cardiologia') && csvNoRot.includes('Estágio externo'));
  const csvTot = App.GanttMap.toCsv(model, { withPeople: false });
  assert.strictEqual(csvTot.rows.length, (model.groups.length + model.footers.length) * 2);
  assert.ok(!JSON.stringify(csvTot).includes('Pessoa g-'), 'Só totais: sem nomes');

  // PDF: contínuo, uma página por sector (mais a dos totais) e só totais.
  const pages = (o) => App.PdfExport.drawGanttDoc(model, Object.assign({ withRotations: true, filtersText: '' }, o), []).doc.getNumberOfPages();
  assert.strictEqual(pages({ withPeople: true }), 1);
  assert.strictEqual(pages({ withPeople: true, pagePerSector: true }), model.groups.length + 1);
  assert.strictEqual(pages({ withPeople: false, pagePerSector: true }), 1);

  const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');
  assert.ok(read('sw.js').includes("'./js/gantt-map.js'") && read('index.html').includes('js/gantt-map.js'));
}

// Correcções da versão 2.20.0: leitura completa, cópias completas, sobreposições, decisões preservadas e motivos ocultos.
async function testFixes220() {
  // 1. Leitura por páginas, mesmo que o servidor devolva menos linhas do que as pedidas.
  const cloudBox = createAppSandbox({});
  const tables = { absences: [], members: [{ id: 'm1', name: 'Um', sector: 'Med. 3-B', category: 'Especialista', role: 'membro', active: true }] };
  for (let i = 0; i < 2345; i++) tables.absences.push({ id: 'a' + i, member_id: 'm1', start_date: '2026-01-05', end_date: '2026-01-05', period: 'full', reason: 'Férias', status: 'aprovada' });
  let maxRows = 1000;
  let failing = null;
  const query = (table) => {
    let from = 0, to = Infinity, count = null;
    const q = {
      select: (c, o) => { count = o && o.count ? (tables[table] || []).length : null; return q; },
      order: () => q, eq: () => q, limit: () => q,
      range: (a, b) => { from = a; to = b; return q; },
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      then: (ok, ko) => Promise.resolve(failing === table
        ? { data: null, error: new Error('falha em ' + table) }
        : { data: (tables[table] || []).slice(from, Math.min(to + 1, from + maxRows)), error: null, count: count }).then(ok, ko)
    };
    return q;
  };
  cloudBox.sandbox.supabase = { createClient: () => ({ from: query, rpc: () => Promise.resolve({ data: null }), auth: { onAuthStateChange: () => {} } }) };
  cloudBox.load('js/supabase-client.js');
  const Cloud = cloudBox.sandbox.App.Cloud;
  Cloud.saveConfig('https://exemplo.invalid', 'chave');
  assert.strictEqual((await Cloud.fetchAllData()).absences.length, 2345, 'Every absence must be read beyond the 1000-row limit');
  maxRows = 300;
  assert.strictEqual((await Cloud.fetchAllData()).absences.length, 2345, 'A lower server limit must not truncate the data');
  failing = 'member_assignments';
  await assert.rejects(() => Cloud.fetchAllData(), /member_assignments/, 'A failed table must not be read as empty');

  // 2 a 6. Regras da app.
  const person = (id, role, sector) => ({ id: id, name: 'Pessoa ' + id, title: '', sector: sector || 'Med. 3-B', category: id === 'int' ? 'Interno Formação Específica' : 'Especialista', role: role, active: true, vacationQuota: 22 });
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const S = App.Store;
  const st = S.getState();
  st.members = [person('adm', 'administrador', 'Direção'), person('ges', 'gestor_sector'), person('mem', 'membro'), person('col', 'membro'), person('int', 'membro')];
  st.absences = [];
  st.assignments = [{ id: 'p1', memberId: 'mem', sectorId: 'Med. 3-C', startDate: '2026-01-01', endDate: '2026-02-28' }, { id: 'p2', memberId: 'mem', sectorId: 'Med. 3-B', startDate: '2026-03-01', endDate: null }];
  const abs = (memberId, startDate, endDate, extra) => S.saveAbsence(Object.assign({ memberId: memberId, startDate: startDate, endDate: endDate, period: 'full', reason: 'Férias', status: 'aprovada' }, extra || {}));

  S.setDemoUser('adm');
  await abs('mem', '2027-03-01', '2027-03-05');
  await assert.rejects(() => abs('mem', '2027-03-05', '2027-03-08', { reason: 'Folgas' }), /Já existe uma ausência/, 'Overlap must be refused');
  await abs('mem', '2027-04-05', '2027-04-05', { period: 'morning', reason: 'Folgas' });
  await abs('mem', '2027-04-05', '2027-04-05', { period: 'afternoon', reason: 'Folgas' });
  await assert.rejects(() => abs('mem', '2027-04-05', '2027-04-05', { period: 'morning' }), /Já existe uma ausência/);
  const rejected = await abs('mem', '2027-05-03', '2027-05-04', { status: 'rejeitada' });
  await abs('mem', '2027-05-03', '2027-05-04');
  await assert.rejects(() => abs('mem', '2027-05-03', '2027-05-04', { id: rejected.id }), /Já existe uma ausência/, 'Reactivating a rejected request must be checked');

  // Férias durante um estágio externo: aceites e contadas uma só vez.
  await S.saveInternRotation({ memberId: 'int', title: 'Cardiologia', rotationType: 'externo', startDate: '2027-06-14', endDate: '2027-06-25' });
  await abs('int', '2027-06-14', '2027-06-18');
  await assert.rejects(() => S.saveInternRotation({ memberId: 'int', title: 'Outro', rotationType: 'externo', startDate: '2027-06-21', endDate: '2027-07-02' }), /Já existe uma ausência/);
  const an = S.computeAnalytics('2027-06-14', '2027-06-25', { filters: {} });
  assert.strictEqual(an.totalWorkingAbsences, 10, 'Each person-day must be counted once');

  // Registos antigos já sobrepostos: contam uma só vez e continuam a poder ser decididos.
  st.absences.push({ id: 'old', memberId: 'mem', startDate: '2027-03-03', endDate: '2027-03-08', period: 'full', reason: 'Férias', status: 'pendente', notes: '' });
  let bal = S.getMemberVacationBalance('mem', 2027);
  assert.strictEqual(JSON.stringify([bal.usedDays, bal.pendingDays]), '[7,1]', 'Overlapping vacation days must be counted once');
  await S.decideAbsence('old', 'aprovada', '');
  assert.strictEqual(S.getMemberVacationBalance('mem', 2027).usedDays, 8);

  // Editar uma ausência decidida mantém a decisão.
  const p = await abs('col', '2027-09-06', '2027-09-10', { status: 'pendente' });
  await S.decideAbsence(p.id, 'aprovada', 'Nota');
  const decidedAt = st.absences.find((a) => a.id === p.id).decidedAt;
  S.setDemoUser('ges');
  const edited = await abs('col', '2027-09-06', '2027-09-09', { id: p.id, status: undefined });
  assert.strictEqual(JSON.stringify([edited.status, edited.decisionNote, edited.decidedAt]), JSON.stringify(['aprovada', 'Nota', decidedAt]), 'Editing must keep the decision');

  // O Gestor de Sector não decide nem altera as suas próprias ausências aprovadas.
  const own = await abs('ges', '2027-10-04', '2027-10-08');
  assert.strictEqual(own.status, 'pendente');
  assert.strictEqual((await abs('ges', '2027-10-04', '2027-10-07', { id: own.id })).status, 'pendente');
  S.setDemoUser('adm');
  await S.decideAbsence(own.id, 'aprovada', '');
  S.setDemoUser('ges');
  await assert.rejects(() => abs('ges', '2027-10-04', '2027-10-06', { id: own.id }), /Sem permissão/);
  assert.strictEqual(S.Permissions.canManageRotation('ges'), false);
  assert.strictEqual(S.Permissions.canManageRotation('int'), true);

  // Membro Clássico: sem o motivo das ausências dos colegas, nem filtro por razão.
  S.setDemoUser('mem');
  const html = App.Views.Calendars.render();
  assert.ok(html.indexOf('flt-reason') < 0, 'The reason filter must be hidden from members');
  const seen = S.computeAnalytics('2027-09-01', '2027-09-30', { filters: {} }).byReason.filter((r) => r.count > 0);
  assert.strictEqual(seen.length, 0, 'Colleague reasons must be hidden');

  // Cópia de segurança: colocações, áreas e enfermarias sobrevivem a exportar e importar.
  S.setDemoUser('adm');
  const backup = S.exportBackupJSON();
  const other = createAppSandbox();
  other.sandbox.App.Store.importBackupJSON(backup);
  const restored = other.sandbox.App.Store.getState();
  assert.strictEqual(JSON.stringify(restored.assignments), JSON.stringify(st.assignments), 'Placements must survive a restore');
  assert.strictEqual(JSON.stringify(other.sandbox.App.Store.getOrganization()), JSON.stringify(S.getOrganization()), 'Areas and wards must survive a restore');
  const v1 = JSON.parse(backup);
  delete v1.assignments; delete v1.organization; v1.version = 1;
  other.sandbox.App.Store.importBackupJSON(JSON.stringify(v1));
  assert.strictEqual(other.sandbox.App.Store.getState().assignments.length, 0, 'Older backups must still be accepted');

  // Base de dados: a migração e o esquema têm de conter as mesmas regras.
  const schema = fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8');
  const migration = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.20.0_ausencias_e_privacidade.sql'), 'utf8');
  [schema, migration].forEach((sql) => {
    assert.strictEqual(sql.split('private.same_sector_member(member_id) and member_id <> (select private.get_my_member_id())').length - 1, 4);
    assert.ok(sql.includes("'reason', 'Ausência', 'status', ab.status"));
    assert.ok(sql.includes('create trigger check_absence_overlap'));
  });
}

// Versão 2.21.0: edição simultânea, auditoria escrita pela base de dados, leitura parcial, reposição e palavras-passe.
async function testServerRules221() {
  const { sandbox, load } = createAppSandbox();
  const App = sandbox.App;
  const tables = {
    members: [{ id: 'adm', user_id: 'u1', name: 'Adm', email: 'adm@x.pt', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true, revision: 3 }],
    absences: [{ id: 'a1', member_id: 'adm', start_date: '2027-03-01', end_date: '2027-03-05', period: 'full', reason: 'Férias', status: 'aprovada', revision: 4 }]
  };
  const reads = [];
  const sent = [];
  const rpcs = [];
  let failWith = null;
  function from(table) {
    let rows = tables[table] || [];
    let one = false;
    let error = null;
    const q = {
      select() { if (!sent.length || sent[sent.length - 1].open !== true) reads.push(table); return q; },
      order() { return q; }, range(a, b) { rows = rows.slice(a, b + 1); return q; }, limit() { return q; }, eq() { return q; },
      single() { one = true; return q; }, maybeSingle() { one = true; return q; },
      upsert(row) { sent.push({ table: table, row: row }); reads.push('write'); rows = [Object.assign({}, row, { revision: (row.revision || 0) + 1 })]; error = failWith; return q; },
      then(ok, ko) { return Promise.resolve({ data: error ? null : (one ? rows[0] || null : rows), count: rows.length, error: error }).then(ok, ko); }
    };
    return q;
  }
  sandbox.supabase = { createClient: () => ({
    from: from,
    rpc: async (name, args) => { rpcs.push([name, args]); return { data: name === 'restore_backup' ? { members: 1, absences: 1 } : null, error: null }; },
    auth: { onAuthStateChange() {} },
    channel() { const c = { on() { return c; }, subscribe() { return c; } }; return c; },
    removeChannel() {}
  }) };
  load('js/supabase-client.js');
  App.Cloud.saveConfig('https://exemplo.invalid', 'chave');
  const S = App.Store;
  await S.activateCloudSession({ id: 'u1', email: 'adm@x.pt' });
  const st = S.getState();
  assert.strictEqual(st.absences[0].revision, 4);

  // A gravação leva a revisão que estava à frente do utilizador e guarda a que a base de dados devolve.
  await S.saveAbsence(Object.assign({}, st.absences[0], { endDate: '2027-03-04' }));
  assert.strictEqual(sent.length, 1, 'The database writes the audit entry, not the app');
  assert.strictEqual(sent[0].row.revision, 4);
  assert.strictEqual(st.absences[0].revision, 5);
  // Janela aberta antes da última alteração: recusada sem enviar nada.
  await assert.rejects(() => S.saveAbsence(Object.assign({}, st.absences[0], { revision: 4 })), /Outra pessoa alterou este registo/);
  assert.strictEqual(sent.length, 1);
  // Conflito detetado pela base de dados: mensagem limpa.
  failWith = { message: 'CONFLITO: Outra pessoa alterou este registo.' };
  await assert.rejects(() => S.saveAbsence(Object.assign({}, st.absences[0])), (e) => e.isConflict && e.message === 'Outra pessoa alterou este registo.');
  failWith = null;

  // Leitura parcial: uma ausência alterada não obriga a reler as fichas; uma ficha alterada obriga a reler tudo.
  reads.length = 0;
  await App.Cloud.fetchAllData(['absences']);
  assert.ok(reads.includes('absences') && !reads.includes('members'), 'Only the changed table must be read again');
  reads.length = 0;
  assert.strictEqual((await App.Cloud.fetchAllData(['members'])).absences.length, 1);
  assert.ok(reads.includes('absences') && reads.includes('members'));

  // Reposição de uma cópia.
  const json = S.exportBackupJSON();
  const info = S.inspectBackup(json);
  assert.strictEqual(JSON.stringify(info.rows[0]), JSON.stringify(['Pessoas', 1, 1]));
  await S.restoreBackup(info.backup);
  const payload = rpcs.find((r) => r[0] === 'restore_backup')[1].p;
  assert.strictEqual(payload.members[0].id, 'adm');
  assert.ok(!('revision' in payload.members[0]) && payload.absences.length === 1);
  const partial = Object.assign(JSON.parse(json), { complete: false });
  assert.throws(() => S.inspectBackup(JSON.stringify(partial)), /Coordenador/, 'Incomplete copies must be refused');
  const without = JSON.parse(json);
  without.members[0].role = 'membro';
  assert.throws(() => S.inspectBackup(JSON.stringify(without)), /perderia o acesso/);
  assert.throws(() => S.inspectBackup('{}'), /não é uma cópia/);

  // Palavras-passe novas e base de dados.
  assert.strictEqual(App.MIN_PASSWORD, 10);
  assert.ok(!/[Mm]ínimo 6 caracteres|< 6\b/.test(fs.readFileSync(path.join(rootDir, 'js/modals.js'), 'utf8')));
  const schema = fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8');
  const migration = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.21.0_auditoria_reposicao_e_seguranca.sql'), 'utf8');
  [schema, migration].forEach((sql) => {
    ['private.track_revision()', 'private.write_audit()', 'public.restore_backup(p jsonb)', 'private.session_ok()'].forEach((fn) => {
      assert.ok(sql.includes('create or replace function ' + fn), fn);
    });
  });
}

// ---------------------------------------------------------------------------
// v2.22.0: férias por ano, dias que transitam, excesso e pedidos sobre ausências aprovadas
// ---------------------------------------------------------------------------
async function testVacationYears222() {
  const { App } = createAppSandbox().sandbox;
  const S = App.Store;
  const st = S.getState();
  const person = (id, sector, role) => ({ id, title: '', name: id, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true });
  const abs = (id, memberId, startDate, endDate, status) => ({ id, memberId, startDate, endDate, period: 'full', reason: 'Férias', status: status || 'aprovada', notes: '' });
  st.members = [person('adm', 'Direção', 'administrador'), person('coo', 'Coord. C', 'coordenador'), person('coa', 'Coord. A', 'coordenador'),
    person('ges', 'Med. 1-D', 'gestor_sector'), person('mem', 'Med. 1-D', 'membro')];
  st.absences = [];
  st.vacationEntitlements = [];
  st.settings.customHolidays = [];
  const as = (id) => { st.demoUserId = id; };
  const bal = (y) => S.getMemberVacationBalance('mem', y);

  // Transitam os dias que sobram, a partir de 2027, sem limite de tempo.
  as('adm');
  st.absences = [abs('a27', 'mem', '2027-03-01', '2027-03-12')]; // 10 dias úteis
  assert.strictEqual(bal(2026).carriedDays, 0);
  assert.strictEqual(bal(2027).carriedDays, 0, 'Leftovers of 2026 are not counted automatically');
  assert.strictEqual(bal(2027).remainingDays, 12);
  assert.strictEqual(bal(2028).carriedDays, 12);
  assert.strictEqual(bal(2029).carriedDays, 34, 'Unused days accumulate without a time limit');

  // Quem define e quem valida.
  await S.saveVacationDays({ memberId: 'mem', year: 2027, days: '25', carried: '2' });
  assert.strictEqual(bal(2027).quota, 27);
  await assert.rejects(() => S.saveVacationDays({ memberId: 'mem', year: 2027, days: '25,3' }), /meios dias/);
  for (const id of ['ges', 'coa', 'mem']) {
    as(id);
    await assert.rejects(() => S.saveVacationDays({ memberId: 'mem', year: 2028, days: 30 }), /Sem permissão/, id);
  }
  as('mem');
  await S.proposeVacationDays({ year: 2028, days: '24', carried: '', note: 'x' });
  assert.strictEqual(bal(2028).baseDays, 22, 'A proposal does not count until validated');
  const ent = S.getVacationEntitlement('mem', 2028);
  await assert.rejects(() => S.decideVacationDays(ent.id, true), /Sem permissão/);
  as('ges');
  assert.strictEqual(S.getPendingVacationWork().proposals.length, 0);
  as('coo');
  assert.strictEqual(S.getPendingVacationWork().proposals.length, 1);
  await S.decideVacationDays(ent.id, true, '');
  assert.strictEqual(bal(2028).baseDays, 24);
  assert.strictEqual(bal(2028).proposal, null);

  // Prazo nas Definições: depois da data, os dias de anos anteriores já não cobrem as férias.
  st.settings.vacationCarryLimit = '03-31';
  assert.strictEqual(bal(2029).carriedDays, 24, 'With a limit, only the leftover of the year itself passes on');
  st.settings.vacationCarryLimit = null;

  // Excesso: grava-se na mesma e fica assinalado só nos dias a mais.
  as('adm');
  await S.saveVacationDays({ memberId: 'mem', year: 2027, days: 8, carried: 0 });
  const a27 = st.absences[0];
  assert.strictEqual(bal(2027).excessDays, 2);
  assert.ok(!S.isOverBalance(a27, '2027-03-10') && S.isOverBalance(a27, '2027-03-11') && S.isOverBalance(a27, '2027-03-12'));
  assert.ok(S.isOverBalance(a27) && !S.isOverBalance(a27, null, '2027-03-01', '2027-03-07'));
  assert.strictEqual(bal(2028).carriedDays, 0, 'The excess is not deducted from the next year');
  assert.strictEqual(bal(2028).previousExcess, 2, 'The next year warns about it (2.23.0)');
  assert.ok(App.Vacations.overBadge(bal(2028)).includes('a mais em 2027'));
  assert.ok(App.Vacations.renderYearTable(() => true).includes('Férias por Ano'));

  // Pedir para alterar e cancelar: a ausência mantém-se até à decisão.
  as('mem');
  await assert.rejects(() => S.requestAbsenceChange('a27', { type: 'alterar', start: '2027-03-01', end: '2027-03-12', period: 'full' }), /iguais/);
  await S.requestAbsenceChange('a27', { type: 'alterar', start: '2027-03-01', end: '2027-03-05', period: 'full', note: '' });
  assert.strictEqual(st.absences[0].endDate, '2027-03-12');
  await assert.rejects(() => S.decideAbsenceChange('a27', true), /Sem permissão/);
  as('ges');
  assert.strictEqual(S.getPendingVacationWork().changes.length, 1);
  assert.ok(App.Vacations.renderPending(() => true).includes('Pede para alterar'));
  await S.decideAbsenceChange('a27', true);
  assert.strictEqual(st.absences[0].endDate, '2027-03-05');
  as('mem');
  await S.requestAbsenceChange('a27', { type: 'cancelar' });
  as('ges');
  await S.decideAbsenceChange('a27', false, 'não');
  assert.strictEqual(st.absences[0].status, 'aprovada');
  as('mem');
  await S.requestAbsenceChange('a27', { type: 'cancelar' });
  as('coo');
  await S.decideAbsenceChange('a27', true);
  assert.strictEqual(App.absenceStatus(st.absences[0]).label, 'Cancelada');
  assert.strictEqual(bal(2027).usedDays, 0);

  // As cópias de segurança levam os dias de férias; a base de dados tem as regras.
  as('adm');
  assert.strictEqual(JSON.parse(S.exportBackupJSON()).vacationEntitlements.length, 2);
  const schema = fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8');
  const migration = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.22.0_ferias_por_ano_e_pedidos.sql'), 'utf8');
  [schema, migration].forEach((sql) => {
    ['public.vacation_entitlements', 'public.propose_vacation_days(', 'public.request_absence_change('].forEach((x) => assert.ok(sql.includes(x), x));
  });
}

// ---------------------------------------------------------------------------
// v2.23.0: escalas de urgência
// ---------------------------------------------------------------------------
async function testDutyRotas223() {
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const ExcelJS = require(path.join(rootDir, 'vendor/exceljs.min.js'));
  sandbox.ExcelJS = ExcelJS;
  const S = App.Store;
  const st = S.getState();
  const person = (id, name, sector, role) => ({ id, title: '', name, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true });
  st.members = [person('adm', 'Adm', 'Direção', 'administrador'), person('coo', 'Coordenadora C', 'Coord. C', 'coordenador'), person('coa', 'Coordenador A', 'Coord. A', 'coordenador'),
    person('ges', 'Gestora', 'Med. 1-D', 'gestor_sector'), person('ana', "Ana Sofia Martins d'Ávila", 'Med. 1-D', 'membro'), person('rui', 'Rui Costa', 'Med. 1-D', 'membro'),
    person('rui2', 'Rui Pedro Costa', 'Med. 2-A', 'membro'), person('out', 'Zé Norte', 'Med. 3-B', 'membro')];
  st.absences = [{ id: 'f', memberId: 'ana', startDate: '2027-01-11', endDate: '2027-01-15', period: 'full', reason: 'Férias', status: 'aprovada' }];
  st.settings.customHolidays = [{ id: 'h', date: '2027-01-06', name: 'Tolerância de ponto', type: 'Tolerância' }];
  st.dutyRotation = { startDate: '2027-01-04', pairs: [[1, 2], [3, 4], [2, 1], [4, 3]] };
  const as = (id) => { st.demoUserId = id; };

  // Ficheiro com a disposição usada no Serviço (nomes fictícios).
  async function file(monthNo, change) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Jan');
    ws.getCell('B1').value = 'Escala Urgência Interna';
    ws.getCell('D4').value = 'Dia'; ws.mergeCells('D4:F4');
    ws.getCell('G4').value = 'Noite'; ws.mergeCells('G4:I4');
    ws.getCell('K4').value = 'Ano'; ws.getCell('L4').value = 2027;
    ws.getCell('K5').value = 'Mês'; ws.getCell('L5').value = monthNo;
    [1, 2, 3, 1, 2, 3].forEach((n, i) => { ws.getCell(5, 4 + i).value = n; });
    const week = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];
    for (let d = 1; d <= 31; d++) {
      ws.getCell(5 + d, 2).value = d;
      ws.getCell(5 + d, 3).value = { formula: 'X', result: week[new Date(Date.UTC(2027, 0, d)).getUTCDay()] };
    }
    ws.getCell('D17').value = 'Ana Martins '; // dia 12
    ws.getCell('F17').value = 'Rui Costa';
    ws.getCell('G17').value = 'Rui Costa';
    ws.getCell('G18').value = 'Rui Costa';    // dia 13
    ws.getCell('H18').value = 'Pessoa Desconhecida';
    if (change) change(ws);
    return wb.xlsx.writeBuffer();
  }
  const parsed = await App.Duty.parseWorkbook(await file(1));
  assert.deepStrictEqual([parsed.year, parsed.month, parsed.rows.length, parsed.missingDays], [2027, 1, 5, 0]);
  assert.strictEqual(JSON.stringify(parsed.rows[1]), JSON.stringify({ date: '2027-01-12', shift: 'dia', slot: 3, personName: 'Rui Costa' }));
  const february = await file(2);
  await assert.rejects(() => App.Duty.parseWorkbook(february), /não calha/, 'Weekdays that do not match the month are refused');
  await assert.rejects(() => App.Duty.parseWorkbook(Buffer.from('x')), /abrir o ficheiro/);

  // Nomes: igual, abreviado e desconhecido.
  as('coo');
  assert.strictEqual(JSON.stringify(App.Duty.matchName('Rui Costa')), JSON.stringify({ memberId: 'rui', sure: true, candidates: [] }));
  const near = App.Duty.matchName('Ana Martins');
  assert.ok(near.memberId === 'ana' && near.sure === false);
  assert.strictEqual(App.Duty.matchName('Pessoa Desconhecida').memberId, null);
  st.members.find((m) => m.id === 'rui').name = 'Rui Manuel Costa';
  assert.strictEqual(App.Duty.matchName('Rui Costa').candidates.length, 2, 'Ambiguous short names are left for the person to choose');
  st.members.find((m) => m.id === 'rui').name = 'Rui Costa';

  // Importar: só Administradores e Coordenadores da área com escalas.
  const rows = parsed.rows.map((r) => Object.assign({}, r, { memberId: App.Duty.matchName(r.personName).memberId }));
  for (const id of ['coa', 'ges', 'ana']) {
    as(id);
    await assert.rejects(() => S.importDutyMonth('2027-01', rows, 'UI-2'), /Sem permissão/, id);
  }
  assert.strictEqual(S.Permissions.canViewDuty(), true);
  as('coa');
  assert.ok(S.Permissions.canViewDuty() && !S.Permissions.canManageDuty(), 'Coordinators of other areas consult the rotas but do not change them (v3.1.0)');
  as('coo');
  await S.importDutyMonth('2027-01', rows, 'UI-2');
  await S.importDutyMonth('2027-01', rows, 'UI-2');
  assert.strictEqual(st.dutyShifts.length, 5, 'A new import replaces the month');
  assert.strictEqual(App.Duty.matchName('Ana Martins').sure, true, 'Earlier choices are remembered');

  // Horários e rotação: nos dias úteis só há noite; na tolerância de ponto há dia e noite.
  assert.strictEqual(App.Duty.hours('2027-01-12', 'dia'), '14-20h');
  assert.strictEqual(App.Duty.hours('2027-01-06', 'dia'), '8-20h');
  assert.strictEqual(JSON.stringify(App.Duty.teamsOn('2027-01-05')), '{"dia":null,"noite":4}');
  assert.strictEqual(JSON.stringify(App.Duty.teamsOn('2027-01-06')), '{"dia":2,"noite":1}');
  assert.strictEqual(App.Duty.teamsOn('2026-12-30').noite, 3, 'The cycle also runs backwards');

  // Mais de uma equipa por pessoa, com datas.
  await S.saveDuty('team', { memberId: 'rui', team: 3, startDate: '2027-01-04', endDate: null });
  await S.saveDuty('team', { memberId: 'rui', team: 1, startDate: '2027-01-04', endDate: '2027-01-08' });
  await assert.rejects(() => S.saveDuty('team', { memberId: 'rui', team: 3, startDate: '2027-02-01' }), /Já está nessa equipa/);
  await assert.rejects(() => S.saveDuty('team', { memberId: 'out', team: 3, startDate: '2027-02-01' }), /Sem permissão/);
  const ext = App.Duty.list('2027-01-04', '2027-01-14').filter((e) => e.service === 'externa').map((e) => e.iso.slice(8) + e.shift);
  assert.strictEqual(ext.join(), '06noite,07noite,09dia,11noite', 'Team 1 until the 8th; team 3 on Saturday (day) and on the 11th');

  // Avisos: férias; noites seguidas, juntando interna e externa (11 externa, 12 e 13 interna).
  let w = App.Duty.warnings('2027-01-01', '2027-01-31');
  assert.strictEqual(w.filter((x) => x.type === 'ausencia').map((x) => x.memberId + x.iso).join(), 'ana2027-01-12');
  const runs = w.filter((x) => x.type === 'noites').map((x) => x.text);
  assert.ok(runs.length === 2 && /06\/01 \(Urg\. Externa\), 07\/01 \(Urg\. Externa\)/.test(runs[0]) && /11\/01 \(Urg\. Externa\), 12\/01 \(UI-2\), 13\/01 \(UI-2\)/.test(runs[1]), runs.join('|'));
  assert.strictEqual(App.Duty.clashesWithAbsence({ memberId: 'rui', startDate: '2027-01-12', endDate: '2027-01-12', period: 'full', reason: 'Férias' }).length, 3, 'Two shifts that day and the night before (v3.1.0)');
  assert.strictEqual(App.Duty.clashesWithAbsence({ memberId: 'rui', startDate: '2027-01-12', endDate: '2027-01-12', period: 'morning', reason: 'Férias' }).length, 1, 'Only the night before');

  // Trocas: com alguém do Serviço e com alguém de fora; mantêm-se depois de uma nova importação.
  await S.saveDuty('swap', { service: 'interna', unit: 'UI-2', date: '2027-01-12', shift: 'noite', outMemberId: 'rui', inMemberId: 'rui2' });
  await S.saveDuty('swap', { service: 'externa', date: '2027-01-07', shift: 'noite', outMemberId: 'rui', inMemberId: null, inName: '' });
  await assert.rejects(() => S.saveDuty('swap', { service: 'interna', unit: 'UI-2', date: '2027-01-12', shift: 'noite', outMemberId: 'rui', inMemberId: 'ana' }), /Já há uma troca/);
  await S.importDutyMonth('2027-01', rows, 'UI-2');
  const at = (iso, shift, service) => App.Duty.list(iso, iso).filter((e) => e.shift === shift && e.service === service)[0];
  assert.ok(at('2027-01-12', 'noite', 'interna').memberId === 'rui2' && at('2027-01-12', 'noite', 'interna').outName === 'Rui Costa');
  assert.ok(at('2027-01-07', 'noite', 'externa').outside);
  w = App.Duty.warnings('2027-01-01', '2027-01-31');
  assert.strictEqual(w.filter((x) => x.type === 'noites').length, 0, 'The swaps solve both runs of nights');
  // Turno extra na externa: só de noite nos dias úteis; no mesmo turno da interna, avisa.
  await assert.rejects(() => S.saveDuty('shift', { service: 'externa', date: '2027-01-13', shift: 'dia', memberId: 'rui' }), /só tem turno da noite/);
  await S.saveDuty('shift', { service: 'externa', date: '2027-01-13', shift: 'noite', memberId: 'rui', personName: 'Rui Costa' });
  assert.ok(App.Duty.warnings('2027-01-13', '2027-01-13').some((x) => x.type === 'simultaneo'));
  // Troca sem efeito, se a pessoa que saía deixar de estar na escala.
  await S.importDutyMonth('2027-01', rows.filter((r) => r.date !== '2027-01-12'), 'UI-2');
  const stale = [];
  App.Duty.list('2027-01-01', '2027-01-31', stale);
  assert.strictEqual(stale.length, 1);

  // Ecrãs por perfil.
  App.Views.Escalas.showMonth('2027-01');
  const html = App.Views.Escalas.render();
  assert.ok(html.includes('Importar Excel') && html.includes('data-duty-tab="trocas"') && html.includes('data-duty-tab="totais"') && !html.includes('Sem efeito'));
  App.Views.Escalas.showMonth('2027-01', 'trocas');
  const swaps = App.Views.Escalas.render();
  assert.ok(swaps.includes('Sem efeito') && !swaps.includes('Importar Excel') && swaps.includes('id="duty-month"'), 'The month stays above every tab');
  App.Views.Escalas.showMonth('2027-01', 'totais');
  const totals = App.Views.Escalas.render();
  assert.ok(totals.includes('data-rich-tip="duty:total|rui"') && totals.includes('data-duty-sort="externanoite"') && totals.includes('Urg. Interna, noite'));
  App.Views.Escalas.showMonth('2027-01', 'trocas');
  as('ges');
  const gestor = App.Views.Escalas.render();
  assert.ok(gestor.includes('Escala de Janeiro') && !gestor.includes('Importar Excel') && !gestor.includes('data-duty-tab="trocas"'), 'Without that tab, the rota is shown');
  as('rui');
  const own = App.Views.Escalas.render();
  assert.ok(own.includes('Os Meus Turnos') && !own.includes('data-duty-tab') && !own.includes('Pessoa Desconhecida') && !own.includes('Ana Sofia'));

  // Cópia de segurança e base de dados. A rotação do Serviço não pode constar do repositório, que é público.
  as('adm');
  const copy = JSON.parse(S.exportBackupJSON());
  assert.ok(copy.dutyShifts.length && copy.dutySwaps.length === 2 && copy.dutyTeams.length === 2 && copy.dutyRotation.pairs.length === 4);
  const migration = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.23.0_escalas_de_urgencia.sql'), 'utf8');
  [migration, fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8')].forEach((sql) => {
    ['public.duty_shifts', 'public.duty_swaps', 'public.duty_teams', 'public.import_duty_month(', 'private.manages_duty()'].forEach((x) => assert.ok(sql.includes(x), x));
    assert.ok(!/insert into public\.duty_rotation[^;]*\[\[/.test(sql));
  });
  const notif = fs.readFileSync(path.join(rootDir, 'supabase/functions/notificar/index.ts'), 'utf8');
  ['pedido', 'decisao_pedido', 'dias', 'decisao_dias'].forEach((ev) => assert.ok(notif.includes("'" + ev + "'") && migration.includes("'" + ev + "'")));
}

// ---------------------------------------------------------------------------
// v2.24.0: página inicial por perfil
// ---------------------------------------------------------------------------
async function testHomePage224() {
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const st = App.Store.getState();
  const today = App.Dates.todayISO();
  const plus = (n) => App.Dates.addDaysISO(today, n);
  const person = (id, name, sector, role) => ({ id, title: '', name, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true });
  st.members = [person('adm', 'Adm', 'Direção', 'administrador'), person('coo', 'Coo C', 'Coord. C', 'coordenador'), person('ges', 'Ges D', 'Med. 1-D', 'gestor_sector'),
    person('ana', 'Ana Um', 'Med. 1-D', 'membro'), person('rui', 'Rui Dois', 'Med. 2-A', 'membro'), person('ze', 'Zé Três', 'Med. 3-B', 'membro'), person('cons', 'Consulta', 'Med. 1-D', 'consulta')];
  const abs = (id, memberId, from, to, status, reason) => ({ id, memberId, startDate: from, endDate: to, period: 'full', reason: reason || 'Férias', status });
  st.absences = [abs('a1', 'ana', today, today, 'aprovada', 'Baixa/Atestado'), abs('a2', 'rui', today, today, 'aprovada'), abs('a3', 'ze', today, today, 'aprovada'),
    abs('p1', 'ana', plus(40), plus(44), 'pendente'), abs('p2', 'ze', plus(40), plus(44), 'pendente'), abs('old', 'ana', plus(-60), plus(-59), 'aprovada', 'Folgas')];
  st.dutyShifts = [{ id: 's1', service: 'interna', date: today, shift: 'noite', slot: 1, memberId: 'ana', personName: 'Ana Um' }, { id: 's2', service: 'interna', date: plus(3), shift: 'noite', slot: 1, memberId: 'rui', personName: 'Rui Dois' }];
  const page = (id) => { st.demoUserId = id; return App.Views.Home.render(); };
  const has = (html, ids) => ['areas', 'decidir', 'alertas', 'hoje', 'copia', 'turnos', 'ausencias', 'ferias'].filter((x) => html.includes('id="home-' + x + '"')).join() === ids;

  const ana = page('ana');
  assert.ok(has(ana, 'turnos,ausencias,ferias'), 'Members only see their own cards');
  assert.ok(ana.includes('Hoje</strong>') && ana.includes('Pendente') && !ana.includes('Rui Dois') && !ana.includes('Folgas'));
  const ges = page('ges');
  assert.ok(has(ges, 'decidir,alertas,hoje,turnos,ausencias,ferias'));
  assert.ok(ges.includes('Ana Um') && !ges.includes('Zé Três'));
  assert.ok(/<strong>Ana Um<\/strong><span><span class="over-mark">⚠<\/span> Urgência Interna, noite/.test(ges), 'Rota warnings are listed');
  st.absences.push(abs('a4', 'rui', plus(3), plus(3), 'aprovada'));
  assert.ok(!page('ges').includes('Rui Dois'), 'Only warnings about their own ward');
  const coo = page('coo');
  assert.ok(coo.includes('id="home-areas"') && coo.indexOf('Rui Dois') > 0 && coo.includes('Zé Três'), 'Coordinators see today for every area (v3.1.0)');
  assert.ok(!coo.split('id="home-decidir"')[1].split('</section>')[0].includes('Zé Três'), 'They only decide in their own area');
  const adm = page('adm');
  assert.ok(has(adm, 'areas,decidir,alertas,copia,ausencias,ferias') && adm.includes('Zé Três'));
  assert.ok(has(page('cons'), 'alertas,hoje'));
  st.members.find((m) => m.id === 'ze').name = '<b>x</b>';
  assert.ok(!page('adm').includes('<b>x</b>'), 'Names are escaped');
  const src = fs.readFileSync(path.join(rootDir, 'js/app.js'), 'utf8');
  assert.ok(src.includes("var currentRoute = 'inicio';"), 'The app opens on the home page');
}

// ---------------------------------------------------------------------------
// v2.25.0: edição da escala interna, importação por ligação, equipas e página inicial
// ---------------------------------------------------------------------------
async function testRotaEditing225() {
  const { sandbox, load } = createAppSandbox();
  ['js/ui-extras.js', 'js/views/servico.js', 'js/views/home.js'].forEach(load);
  const App = sandbox.App;
  const S = App.Store;
  const st = S.getState();
  const today = App.Dates.todayISO();
  const person = (id, name, sector, role) => ({ id, title: '', name, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true });
  st.members = [person('adm', 'Adm', 'Direção', 'administrador'), person('coo', 'Coo C', 'Coord. C', 'coordenador'), person('ges', 'Ges D', 'Med. 1-D', 'gestor_sector'),
    person('ana', 'Ana Um', 'Med. 1-D', 'membro'), person('rui', 'Rui Dois', 'Med. 2-A', 'membro'), person('eva', 'Eva Quatro', 'Med. X', 'membro')];
  st.absences = [{ id: 'a1', memberId: 'ana', startDate: today, endDate: today, period: 'morning', reason: 'Formação', status: 'aprovada' }];
  const as = (id) => { st.demoUserId = id; };
  const add = (x) => S.saveDuty('shift', Object.assign({ service: 'interna', unit: 'UI-2', date: '2027-01-12', shift: 'noite', slot: 1, memberId: 'ana', personName: 'Ana Um' }, x));

  // Só quem importa pode alterar a escala interna.
  for (const id of ['ges', 'ana']) { as(id); await assert.rejects(() => add({}), /Sem permissão/, id); }
  as('coo');
  const first = await add({});
  await add({ shift: 'dia' });
  await assert.rejects(() => add({ memberId: 'rui' }), /já está ocupado/);
  await assert.rejects(() => add({ slot: 2 }), /já está escalada/);
  await assert.rejects(() => add({ slot: 2, memberId: null, personName: '' }), /escreva o nome/);
  const guest = await add({ slot: 2, memberId: null, personName: 'Fulano de Fora' });
  await assert.rejects(() => add({ slot: 3, memberId: null, personName: 'fulano de fora' }), /já está escalada/);
  await S.saveDuty('shift', { id: first.id, revision: first.revision, memberId: 'rui', personName: 'Rui Dois' });
  await S.deleteDuty('shift', guest.id);
  assert.strictEqual(App.Duty.list('2027-01-12', '2027-01-12').filter((e) => e.shift === 'noite').map((e) => e.slot + e.name).join(), '1Rui Dois');
  App.Views.Escalas.showMonth('2027-01');
  assert.ok(/data-duty-add="2027-01-12~noite~2~UI-2"/.test(App.Views.Escalas.render()) && App.Views.Escalas.render().includes('~I' + first.id));
  as('ges');
  assert.ok(!App.Views.Escalas.render().includes('data-duty-add='), 'Those who only read the rota get no edit buttons');

  // Ligações do Google Drive.
  const id = 'abcDEF_123-abcDEF_123-abc';
  const url = 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx';
  sandbox.URL = URL;
  assert.strictEqual(App.Duty.sheetUrl(' https://docs.google.com/spreadsheets/d/' + id + '/edit?usp=drive_link&ouid=1&rtpof=true&sd=true '), url);
  assert.strictEqual(App.Duty.sheetUrl('https://drive.google.com/file/d/' + id + '/view'), url);
  assert.strictEqual(App.Duty.sheetUrl('https://drive.google.com/open?id=' + id + '&resourcekey=0-x'), url + '&resourcekey=0-x');
  ['', 'escala.xlsx', 'https://exemplo.pt/spreadsheets/d/' + id, 'http://docs.google.com/spreadsheets/d/' + id].forEach((x) => assert.throws(() => App.Duty.sheetUrl(x), /Cole a ligação/, x));
  assert.throws(() => App.Duty.sheetUrl('https://drive.google.com/drive/my-drive'), /não é de uma folha/);
  const answer = (ok, type) => async (u, o) => { assert.ok(u === url && o.credentials === 'omit'); return { ok, headers: { get: () => type }, arrayBuffer: async () => 'dados' }; };
  sandbox.fetch = answer(true, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.strictEqual(await App.Duty.fetchSheet(url), 'dados');
  for (const f of [answer(true, 'text/html; charset=utf-8'), answer(false, ''), async () => { throw new TypeError('Failed to fetch'); }]) {
    sandbox.fetch = f;
    await assert.rejects(() => App.Duty.fetchSheet(url), /Qualquer pessoa com o link/);
  }

  // Versão Windows: o pedido passa pelo processo principal, que só aceita identificadores válidos.
  const handlers = {};
  let reply = null;
  let asked = '';
  const electron = { app: { commandLine: { appendSwitch() {} }, whenReady: () => new Promise(() => {}), on() {}, requestSingleInstanceLock: () => true, quit() {}, setAppUserModelId() {} },
    BrowserWindow: function () {}, shell: {}, screen: {}, ipcMain: { handle: (n, fn) => { handlers[n] = fn; } }, net: { fetch: async (u) => { asked = u; return reply; } } };
  vm.runInNewContext(fs.readFileSync(path.join(rootDir, 'desktop/main.js'), 'utf8') + '\nregisterIpcHandlers();', { require: (n) => (n === 'electron' ? electron : require(n)), process, console, Buffer, AbortSignal, setTimeout, clearTimeout, URL, __dirname: path.join(rootDir, 'desktop') });
  const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const page = (ok, type) => ({ ok, headers: { get: () => type }, arrayBuffer: async () => 'dados' });
  sandbox.fetch = () => assert.fail('The desktop app must not fetch from the page');
  sandbox.desktopBridge = { fetchSheet: (i, k) => handlers['sheet:fetch'](null, { id: i, resourceKey: k }) };
  reply = page(true, xlsx);
  assert.strictEqual(await App.Duty.fetchSheet(url + '&resourcekey=0-x'), 'dados');
  assert.strictEqual(asked, url + '&resourcekey=0-x');
  reply = page(true, 'text/html');
  await assert.rejects(() => App.Duty.fetchSheet(url), /Qualquer pessoa com o link/);
  asked = '';
  assert.strictEqual((await handlers['sheet:fetch'](null, { id: '../../../evil.example/aaaaaaaaaaaa' })).ok, false);
  assert.strictEqual(asked, '');

  // «O Serviço Hoje»: áreas A a D primeiro, cor configurada e nomes de presentes e ausentes.
  App.CONFIG.AREAS = [{ id: 'AUT', name: 'Área Autónoma', color: '#aa3377', badge: '' }].concat(App.CONFIG.AREAS);
  App.CONFIG.SECTORS = App.CONFIG.SECTORS.concat([{ id: 'Med. X', areaId: 'AUT', label: 'Med. X', color: '#000', bg: '#fff' }]);
  as('adm');
  const html = App.Views.Home.render();
  assert.ok(html.indexOf('Área C') > 0 && html.indexOf('Área C') < html.indexOf('Área Autónoma'), 'Other areas come after A to D');
  assert.ok(html.includes('--area:#aa3377') && html.includes('(ausentes 0,5)') && !/presentes em \d/.test(html));
  const names = App.RichTips.build('home:a|C');
  assert.ok(names.includes('Ausentes (1)') && names.includes('Ana Um') && names.includes('Formação') && !names.includes('Rui Dois'));
  assert.ok(App.RichTips.build('home:p|C').includes('Presentes (4)'));
  assert.strictEqual(App.RichTips.build('home:p|Z'), '');

  const migration = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.25.0_editar_escala_interna.sql'), 'utf8');
  [fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8'), migration].forEach((sql) => {
    assert.ok(/create policy duty_shifts_write on public\.duty_shifts for all to authenticated\s+using \(\(select private\.manages_duty\(\)\)\) with check \(\(select private\.manages_duty\(\)\)\);/.test(sql));
    assert.ok(sql.includes("then 'Turno de ' else 'Turno extra de '"));
  });
}

// ---------------------------------------------------------------------------
// v2.27.0: três escalas da Urgência Interna (UI-1, UI-2 e UI-3)
// ---------------------------------------------------------------------------
// v2.28.0: escalas atualizadas a partir das folhas do Google.
async function testDutySheets228() {
  const { sandbox } = createAppSandbox();
  sandbox.URL = URL;
  const App = sandbox.App;
  const S = App.Store;
  const st = S.getState();
  const person = (id, name, sector, role) => ({ id, title: '', name, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true });
  st.members = [person('adm', 'Adm', 'Direção', 'administrador'), person('ana', 'Ana Um', 'Med. 1-D', 'membro'), person('rui', 'Rui Dois', 'Med. 1-D', 'membro'), person('eva', 'Eva Três', 'Med. 1-D', 'membro')];
  st.absences = [];
  st.demoUserId = 'adm';
  const day = '2027-01-12';
  const row = (memberId, personName, slot) => ({ date: day, shift: 'noite', slot, memberId, personName });
  const stale = [];
  const names = () => { stale.length = 0; return App.Duty.list(day, day, stale).map((e) => e.name + (e.swap ? '⇄' + e.outName : '')).join(); };
  const swap = (out, into) => S.saveDuty('swap', { service: 'interna', unit: 'UI-1', date: day, shift: 'noite', outMemberId: out, inMemberId: into });

  // Uma troca registada na app e depois passada para a folha não se aplica duas vezes.
  await S.importDutyMonth('2027-01', [row('ana', 'Ana Um', 1)], 'UI-1');
  await swap('ana', 'rui');
  assert.deepStrictEqual([names(), stale.length], ['Rui Dois⇄Ana Um', 0]);
  await S.importDutyMonth('2027-01', [row('rui', 'Rui Dois', 1)], 'UI-1');
  assert.deepStrictEqual([names(), stale.length], ['Rui Dois⇄Ana Um', 0], 'The sheet already has the swap');
  await swap('rui', 'eva');
  assert.deepStrictEqual([names(), stale.length], ['Eva Três⇄Rui Dois', 0]);
  await S.importDutyMonth('2027-01', [row('eva', 'Eva Três', 1)], 'UI-1');
  assert.deepStrictEqual([names(), stale.length], ['Eva Três⇄Rui Dois', 0], 'Chained swaps, both already in the sheet');
  await S.importDutyMonth('2027-01', [row(null, 'Fulano', 1)], 'UI-1');
  assert.deepStrictEqual([names(), stale.length], ['Fulano', 2], 'Swaps that no longer match anyone are still flagged');
  // Quem só vê os seus turnos vê o turno uma única vez.
  await S.importDutyMonth('2027-01', [row('rui', 'Rui Dois', 1)], 'UI-1');
  st.dutySwaps = st.dutySwaps.filter((w) => w.inMemberId === 'rui');
  st.demoUserId = 'rui';
  assert.strictEqual(App.Duty.list(day, day).length, 1);
  st.demoUserId = 'adm';

  // Avisos, nomes por confirmar e registo de alterações.
  App.Views.Escalas.showMonth('2027-01', 'escala');
  assert.ok(!App.Views.Escalas.render().includes('duty-refresh'), 'Local mode has no sheets to refresh');
  st.dutyShifts[0] = Object.assign({}, st.dutyShifts[0], { memberId: null, personName: 'Nova <b>', unconfirmed: true });
  st.dutyLinks = [{ id: 'l', unit: 'UI-1', month: '2027-01', url: 'https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz/export?format=xlsx', readAt: '2026-12-22T10:00:00Z', error: 'A folha é agora de outro mês.' }];
  st.dutySheetChanges = [{ id: 'c', unit: 'UI-1', date: day, shift: 'noite', slot: 1, outMemberId: 'rui', outName: 'Rui Dois', inMemberId: null, inName: 'Nova <b>', overrode: true, createdAt: '2026-12-22T10:00:00Z' }];
  st.mode = 'cloud';
  st.cloudUser = { id: 'u' };
  st.members[0].userId = 'u';
  const html = App.Views.Escalas.render();
  assert.ok(html.includes('id="duty-refresh"') && html.includes('A folha é agora de outro mês.') && html.includes('data-duty-name="Nova &lt;b&gt;"') && !html.includes('Nova <b>'));
  assert.ok(html.includes('Alterações vindas das folhas (1)') && html.includes('Substituiu uma alteração feita na app') && html.includes('/abcdefghijklmnopqrstuvwxyz/edit"'));
  assert.ok(App.Views.Home.render().includes('Nomes novos por confirmar'));

  // Atualizar: relê a escala só quando faz falta; ao abrir, uma falha não incomoda ninguém.
  const calls = [];
  App.Cloud.refreshDutySheets = async (force) => { calls.push(force); throw new Error('falhou'); };
  await assert.rejects(() => S.refreshDutySheets(true), /falhou/);
  assert.strictEqual(await S.autoRefreshDutySheets(), null);
  assert.deepStrictEqual(calls, [true], 'Not asked again within five minutes');
  st.mode = 'local';

  // A leitura da folha no servidor é a mesma da app, e a base de dados só aceita ligações do Google.
  const block = (file) => { const x = fs.readFileSync(path.join(rootDir, file), 'utf8'); return x.slice(x.indexOf('// <leitura-da-folha>'), x.indexOf('// </leitura-da-folha>')); };
  assert.ok(block('js/duty.js').length > 1000 && block('js/duty.js') === block('supabase/functions/atualizar-escalas/index.ts'), 'Copy the reading block from js/duty.js to the Edge Function');
  const sql = fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8');
  const allowed = new RegExp(sql.match(/url ~ '([^']+)'/)[1]);
  ['https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz/edit?usp=sharing', 'https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz/edit?resourcekey=0-aB_c&gid=1'].forEach((l) => assert.ok(allowed.test(App.Duty.sheetUrl(l)), l));
  assert.ok(!allowed.test('https://evil.pt/x'));
}

async function testDutyUnits227() {
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const ExcelJS = require(path.join(rootDir, 'vendor/exceljs.min.js'));
  sandbox.ExcelJS = ExcelJS;
  const S = App.Store;
  const st = S.getState();
  const person = (id, name, sector, role) => ({ id, title: '', name, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true });
  st.members = [person('adm', 'Adm', 'Direção', 'administrador'), person('ana', 'Ana Um', 'Med. 1-D', 'membro'), person('rui', 'Rui Dois', 'Med. 2-A', 'membro'), person('eva', 'Eva Três', 'Med. 3-B', 'membro')];
  st.absences = [];
  st.demoUserId = 'adm';
  const row = (memberId, personName, slot, shift) => ({ date: '2027-01-12', shift: shift || 'noite', slot, memberId, personName });
  const names = (unit) => App.Duty.list('2027-01-12', '2027-01-12').filter((e) => e.unit === unit).map((e) => e.name).join();

  // Cada importação substitui apenas a sua UI.
  await assert.rejects(() => S.importDutyMonth('2027-01', [row('ana', 'Ana Um', 1)]), /Indique a UI/);
  await S.importDutyMonth('2027-01', [row('ana', 'Ana Um', 1)], 'UI-1');
  await S.importDutyMonth('2027-01', [row('rui', 'Rui Dois', 1), row('ana', 'Ana Um', 2)], 'UI-2');
  await S.importDutyMonth('2027-01', [row('eva', 'Eva Três', 1)], 'UI-3');
  await S.importDutyMonth('2027-01', [row('eva', 'Eva Três', 1), row(null, 'Fulano', 2)], 'UI-3');
  assert.deepStrictEqual([names('UI-1'), names('UI-2'), names('UI-3')], ['Ana Um', 'Rui Dois,Ana Um', 'Eva Três,Fulano']);

  // A mesma pessoa em duas UI: um só aviso. As trocas aplicam-se à UI indicada.
  const both = () => App.Duty.warnings('2027-01-01', '2027-01-31').filter((x) => x.type === 'simultaneo').map((x) => x.text);
  assert.ok(both().length === 1 && /UI-1 e UI-2: noite/.test(both()[0]), both().join());
  await assert.rejects(() => S.saveDuty('swap', { service: 'interna', date: '2027-01-12', shift: 'noite', outMemberId: 'ana', inMemberId: 'eva' }), /Indique a UI/);
  await S.saveDuty('swap', { service: 'interna', unit: 'UI-2', date: '2027-01-12', shift: 'noite', outMemberId: 'ana', inMemberId: null, inName: 'Beltrano' });
  assert.deepStrictEqual([names('UI-1'), names('UI-2'), both().length], ['Ana Um', 'Rui Dois,Beltrano', 0]);
  await S.saveDuty('shift', { service: 'interna', unit: 'UI-1', date: '2027-01-12', shift: 'noite', slot: 2, memberId: 'rui', personName: 'Rui Dois' });
  assert.strictEqual(both().length, 1, 'Rostered twice: a warning, never a refusal');

  // Uma linha por UI; a Urgência Externa e o dia abrangem todas.
  App.Views.Escalas.showMonth('2027-01', 'escala');
  const html = App.Views.Escalas.render();
  assert.strictEqual((html.match(/class="duty-unit"/g) || []).length, 93);
  assert.strictEqual((html.match(/<th scope="row" rowspan="3"/g) || []).length, 31);
  assert.ok(html.includes('data-duty-unit="ALL"') && html.includes('data-duty-unit="UI-3"'));

  // O título da folha sugere a UI.
  const read = async (title) => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Jan');
    ws.getCell('B1').value = title;
    ws.getCell('D4').value = 'Dia'; ws.getCell('G4').value = 'Noite'; ws.getCell('K4').value = 'Ano'; ws.getCell('L4').value = 2027; ws.getCell('K5').value = 'Mês'; ws.getCell('L5').value = 1;
    [1, 2, 3, 1, 2, 3].forEach((n, i) => { ws.getCell(5, 4 + i).value = n; });
    ws.getCell('B6').value = 1; ws.getCell('D6').value = 'Fulano de Tal';
    return (await App.Duty.parseWorkbook(await wb.xlsx.writeBuffer())).unit;
  };
  assert.strictEqual(await read('Escala Urgência Interna Medicina 2'), 'UI-2');
  assert.strictEqual(await read('Escala UI-3 Janeiro'), 'UI-3');
  assert.strictEqual(await read('Escala Urgência Interna 2027'), '');

  // Os registos anteriores são da UI-2.
  assert.strictEqual(App.Duty.withUnit({ service: 'interna' }).unit, 'UI-2');
  assert.strictEqual(App.Duty.withUnit({ service: 'externa' }).unit, undefined);
  const migration = fs.readFileSync(path.join(rootDir, 'supabase/migracoes/2.27.0_escalas_ui1_ui2_ui3.sql'), 'utf8');
  [fs.readFileSync(path.join(rootDir, 'supabase/schema.sql'), 'utf8'), migration].forEach((sql) => {
    assert.ok(sql.includes('duty_shifts_unit_slot_idx') && sql.includes("set unit = 'UI-2' where service = 'interna' and unit is null") && sql.includes("where service = 'interna' and unit = p_unit"));
  });
}

// v2.29.0: internos importados sem enfermaria («Por atribuir») e colocação corrigida quando a enfermaria é conhecida.
async function testUnassignedInterns229() {
  const box = createAppSandbox();
  const App = box.sandbox.App;
  const S = App.Store;
  const future = '2999-01-01';
  const db = {
    areas: App.CONFIG.AREAS.map(function (a, i) { return { id: a.id, name: a.name, color: a.color, sortOrder: i + 1, active: true }; }),
    sectors: App.CONFIG.SECTORS.map(function (x, i) { return Object.assign({ sortOrder: i * 10, active: true }, x); }),
    members: [
      { id: 'dir', userId: 'u-dir', name: 'Director', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true },
      { id: 'cA', userId: 'u-ca', name: 'Coord A', sector: 'Coord. A', category: 'Especialista', role: 'coordenador', active: true }
    ],
    assignments: []
  };
  App.Cloud = {
    isConfigured: function () { return true; },
    isSdkAvailable: function () { return true; },
    upsertArea: async function (a) { db.areas = db.areas.filter(function (x) { return x.id !== a.id; }).concat([Object.assign({}, a)]); },
    upsertSector: async function (x) { db.sectors = db.sectors.filter(function (y) { return y.id !== x.id; }).concat([Object.assign({}, x)]); },
    upsertMembers: async function (list) {
      list.forEach(function (m) {
        const old = db.members.find(function (x) { return x.id === m.id; });
        assert(db.sectors.some(function (x) { return x.id === m.sector; }), 'Ward must exist before the import: ' + m.sector);
        if (!old) db.assignments.push({ id: 'as-' + m.id, memberId: m.id, sectorId: m.sector, startDate: m.stayStartDate, endDate: null, notes: 'Colocação inicial' });
        else assert.strictEqual(old.sector, m.sector, 'A provisional ward is replaced through the placement, not the record');
        db.members = db.members.filter(function (x) { return x.id !== m.id; }).concat([Object.assign({}, m)]);
      });
      return list;
    },
    upsertAssignment: async function (a) {
      db.assignments = db.assignments.filter(function (x) { return x.id !== a.id; }).concat([Object.assign({}, a)]);
      db.members.find(function (m) { return m.id === a.memberId; }).sector = a.sectorId;
    },
    fetchAllData: async function () {
      return { members: db.members.map(function (m) { return Object.assign({}, m); }), absences: [], assignments: db.assignments.slice(), areas: db.areas, sectors: db.sectors, coverageRules: [], settings: {} };
    }
  };
  const st = S.getState();
  st.mode = 'cloud';
  st.members = db.members.slice();
  st.cloudUser = { id: 'u-ca' };
  assert.strictEqual(S.canImportUnassigned(), false, 'Only administrators leave interns without a ward');
  st.cloudUser = { id: 'u-dir' };
  assert.strictEqual(S.canImportUnassigned(), true);

  const row = { name: 'Interna Exemplo', email: '', sector: App.UNASSIGNED.sectorId, category: 'Interno Formação Específica', role: 'membro', stayStartDate: future, stayEndDate: null };
  assert.strictEqual(App.Views.Calendars.getActiveFilterObj().sectors.indexOf(App.UNASSIGNED.sectorId), -1);
  const firstRun = await S.importTeamMembers([row]);
  assert.strictEqual(firstRun.added + '/' + firstRun.updated, '1/0');
  assert(App.Views.Calendars.getActiveFilterObj().sectors.indexOf(App.UNASSIGNED.sectorId) >= 0, 'Calendars show a ward created after the filter was saved');
  assert(App.CONFIG.AREAS.some(function (a) { return a.id === App.UNASSIGNED.areaId; }), 'Provisional area created');
  const m = st.members.find(function (x) { return x.name === 'Interna Exemplo'; });
  assert.strictEqual(m.sector, App.UNASSIGNED.sectorId);

  // Entretanto recebe e-mail e âmbitos na ficha; a nova importação indica só a enfermaria.
  Object.assign(db.members.find(function (x) { return x.id === m.id; }), { email: 'interna@exemplo.pt', accessScopes: ['area:A'] });
  st.members = db.members.map(function (x) { return Object.assign({}, x); });
  await S.importTeamMembers([Object.assign({}, row, { id: m.id, sector: 'Med. 3-B' })]);
  let after = S.getMemberById(m.id);
  assert.strictEqual(after.sector, 'Med. 3-B');
  assert.strictEqual(after.email, 'interna@exemplo.pt', 'An empty cell keeps the e-mail');
  assert.deepStrictEqual(Array.from(after.accessScopes), ['area:A'], 'Scopes survive an import');
  let list = S.getMemberAssignments(m.id);
  assert.strictEqual(list.length, 1, 'The provisional placement is replaced, not kept');
  assert.strictEqual(list[0].sectorId + ' ' + list[0].startDate, 'Med. 3-B ' + future);

  // Enfermaria alterada de novo antes de o estágio começar: continua a haver uma só colocação.
  await S.importTeamMembers([Object.assign({}, row, { id: m.id, sector: 'Med. 3-C' })]);
  list = S.getMemberAssignments(m.id);
  assert.strictEqual(list.length + list[0].sectorId, '1Med. 3-C');
  assert.strictEqual(db.sectors.filter(function (x) { return x.id === App.UNASSIGNED.sectorId; }).length, 1);
}

function testStickyHeads230() {
  const read = (p) => fs.readFileSync(path.join(rootDir, p), 'utf8');
  const code = read('js/sticky-head.js');
  assert.ok(read('sw.js').includes("'./js/sticky-head.js'") && read('index.html').includes('js/sticky-head.js'));
  assert.ok(read('index.html').indexOf('js/sticky-head.js') < read('index.html').indexOf('js/app.js'), 'Loaded before app.js');
  // Todas as caixas de tabelas usadas nos ecrãs têm de estar abrangidas.
  const wraps = new Set();
  fs.readdirSync(path.join(rootDir, 'js/views')).map((f) => 'js/views/' + f).concat(['js/gantt-map.js', 'js/vacations.js', 'js/modals.js'])
    .forEach((f) => { for (const m of read(f).matchAll(/<div class="([\w-]+)[^>]*><table/g)) wraps.add(m[1]); });
  assert.ok(wraps.size >= 4);
  wraps.forEach((w) => assert.ok(code.includes("'." + w + "'"), 'Table box without fixed titles: ' + w));

  const { sandbox } = createAppSandbox();
  vm.runInContext(code, sandbox);
  assert.strictEqual(typeof sandbox.App.StickyHead.layout, 'function');
  const app = read('js/app.js');
  assert.ok(app.indexOf('StickyHead.capture(main)') < app.indexOf('main.innerHTML = viewModule.render()') &&
    app.indexOf('main.innerHTML = viewModule.render()') < app.indexOf('StickyHead.restore(main'), 'Table position kept on redraw');
}

function testAbsenceLists300() {
  const read = (p) => fs.readFileSync(path.join(rootDir, p), 'utf8');
  const NEW = 'Comissão Gratuita - Formação';
  const person = (id, name, sector, role) => ({ id, name, sector, category: 'Especialista', role, vacationAllowance: 22, active: true });
  const abs = (id, memberId, startDate, endDate, reason, status, extra) =>
    Object.assign({ id, memberId, startDate, endDate, reason, status, period: 'full', notes: '' }, extra || {});
  const data = {
    members: [person('m1', 'Ana Silva', 'Med. 1-D', 'administrador'), person('m2', 'Bruno Costa', 'Med. 1-D', 'membro_plus'), person('m3', 'Carla Dias', 'Med. 2-B', 'membro'),
      person('m4', 'Duarte Reis', 'Med. 1-D', 'membro'), person('m5', 'Eva Lima', 'Med. 1-D', 'coordenador')],
    absences: [
      abs('a1', 'm1', '2026-07-10', '2026-07-10', 'Férias', 'aprovada'),
      abs('a2', 'm2', '2025-07-07', '2025-07-11', 'Estágio', 'aprovada', { notes: 'Estágio: Nefrologia (Hospital X)' }),
      abs('a3', 'm3', '2026-09-07', '2026-09-08', NEW, 'pendente'),
      abs('a4', 'm2', '2026-08-03', '2026-08-03', 'Folgas', 'rejeitada'),
      abs('a5', 'm2', '2026-08-04', '2026-08-04', 'Folgas', 'rejeitada', { cancelledAt: '2026-08-01T10:00:00Z' }),
      abs('a6', 'm3', '2026-10-05', '2026-10-06', 'Estágio', 'aprovada', { notes: 'Ação externa' }),
      abs('a7', 'm4', '2024-03-04', '2024-03-05', 'Baixa/Atestado', 'aprovada', { notes: 'nota privada' }),
      abs('a8', 'm4', '2024-05-06', '2024-05-07', 'Estágio', 'aprovada'),
      abs('a9', 'm5', '2024-03-04', '2024-03-05', 'Férias', 'aprovada')
    ],
    internRotations: [{ id: 'r1', memberId: 'm2', title: 'Nefrologia', location: 'Hospital X', rotationType: 'externo', startDate: '2025-07-07', endDate: '2025-07-11', absenceId: 'a2' },
      { id: 'r2', memberId: 'm4', title: 'Cardiologia', location: 'Hospital Y', rotationType: 'externo', startDate: '2024-05-06', endDate: '2024-05-07', absenceId: 'a8' }],
    internEvaluations: [], coverageRules: [], settings: { customHolidays: [], alertOnlyWorkingDays: true }, demoUserId: 'm1'
  };
  const { sandbox } = createAppSandbox({ gpmi_dados_v1: JSON.stringify(data), gpmi_calendar_prefs_v1: JSON.stringify({ subView: 'lista' }) });
  const App = sandbox.App;
  App.Store.init();
  const V = App.Views.Absences;
  const ids = (route) => { V.setRoute(route); return V.getRecords().map((r) => r.absence.id).sort().join(); };

  // Três listas: a soma das duas últimas é a primeira; recusadas e canceladas só pelo filtro do estado.
  assert.strictEqual(ids('ausencias'), 'a1,a2,a3,a6,a7,a8,a9');
  assert.strictEqual(ids('ausencias-gerais'), 'a1,a3,a7,a9');
  assert.strictEqual(ids('ausencias-estagios'), 'a2,a6,a8');
  assert.ok(!V.render().includes('data-abs-flt="reason"'), 'No reason filter in Estágios');
  assert.ok(V.render().includes('Nefrologia') && V.render().includes('Hospital X') && V.render().includes('Ação externa'));
  assert.strictEqual(V.exportInfo().internships, true);
  V.setRoute('ausencias');
  const st = V.state();
  st.status = ['rejeitada']; assert.strictEqual(ids('ausencias'), 'a4');
  st.status = ['cancelada']; assert.strictEqual(ids('ausencias'), 'a5');
  st.status = 'ALL'; assert.strictEqual(ids('ausencias').split(',').length, 9);
  st.reason = [NEW]; assert.strictEqual(ids('ausencias'), 'a3');
  st.reason = 'ALL'; st.dates = 'range'; st.from = '2026-07-10'; st.to = '2026-09-07';
  assert.strictEqual(ids('ausencias'), 'a1,a3,a4,a5');
  st.to = ''; assert.strictEqual(ids('ausencias'), 'a1,a3,a4,a5,a6');
  st.search = 'dias'; assert.strictEqual(ids('ausencias'), 'a3,a6');
  st.search = ''; st.area.area = App.getSectorGroupKey('Med. 2-B'); assert.strictEqual(ids('ausencias'), 'a3,a6');
  assert.strictEqual(ids('ausencias-gerais'), 'a1,a3,a7,a9', 'Each list keeps its own filters');
  let went = '';
  App.Router = { navigate: (r) => { went = r; }, refresh: () => {} };
  V.openMember('m2');
  assert.strictEqual(went + ids('ausencias'), 'ausenciasa2', 'Opening a person clears the other filters');

  // Membro Plus (v3.0.1): toda a enfermaria, menos Coordenadores e Administradores, com o motivo mas sem as notas.
  App.Store.setDemoUser('m2');
  V.state().memberId = 'ALL';
  assert.strictEqual(ids('ausencias'), 'a2,a7,a8');
  assert.strictEqual(ids('ausencias-gerais'), 'a7');
  assert.strictEqual(ids('ausencias-estagios'), 'a2,a8');
  V.setRoute('ausencias');
  assert.ok(V.render().includes('data-abs-flt="reason"') && V.render().includes('Baixa/Atestado') && !V.render().includes('nota privada'));
  assert.strictEqual(V.getRecords().find((x) => x.absence.id === 'a7').absence.reason, 'Baixa/Atestado');
  assert.ok(App.Views.Calendars.render().includes('id="flt-reason"'));
  assert.ok(!App.renderMemberLink(data.members[0]).includes('button') && App.renderMemberLink(data.members[3]).includes('button'));
  // Membro Clássico: só as próprias.
  App.Store.setDemoUser('m3');
  assert.strictEqual(ids('ausencias'), 'a3,a6');
  assert.ok(!V.render().includes('data-abs-flt="memberId"') && V.render().includes('apenas as suas ausências'));
  assert.ok(!App.renderMemberLink(data.members[1]).includes('button'));
  assert.ok(!App.Views.Calendars.render().includes('id="flt-reason"'), 'Membro Clássico still has no reasons');
  App.Store.setDemoUser('m1');

  // A antiga vista «6. Lista» guardada volta à Mensal.
  const cal = App.Views.Calendars.render();
  assert.ok(!cal.includes('6. Lista') && cal.includes('month-grid-wrap'));

  // Nova razão: na app, no SQL e nos avisos das escalas.
  const meta = App.getReasonMeta(NEW);
  assert.ok(meta.id === NEW && !meta.consumesQuota);
  App.Store.getState().dutyShifts = [{ id: 's1', service: 'interna', unit: 'UI-2', date: '2026-09-08', shift: 'noite', slot: 1, memberId: 'm3', personName: 'Carla Dias' }];
  const warned = App.Duty.warnings('2026-09-01', '2026-09-30');
  assert.ok(warned.length === 1 && warned[0].text.includes('está em comissão gratuita para formação (07/09/2026 a 08/09/2026'), JSON.stringify(warned));
  ['supabase/schema.sql', 'supabase/migracoes/3.0.0_comissao_gratuita_formacao.sql'].forEach((f) =>
    assert.ok(read(f).includes("'" + NEW + "'"), f));

  // Menu: ordem e grupos.
  const nav = read('index.html').split('id="sidebar-nav"')[1].split('</nav>')[0];
  assert.strictEqual([...nav.matchAll(/data-(?:route|nav-group)="([\w-]+)"/g)].map((m) => m[1]).join(),
    'inicio,calendarios,servico,escalas,ausencias,ausencias,ausencias-gerais,ausencias-estagios,aprovacoes,pessoas,equipa,internos,alunos,analises');
  // Configuração e Acerca: fora do menu lateral, no canto superior direito (v3.2.1).
  assert.ok(/id="btn-section-action"[\s\S]*id="btn-settings"[^>]*data-route="definicoes"[\s\S]*id="btn-about"[^>]*data-route="acerca"/.test(read('index.html').split('class="topbar-right"')[1].split('</header>')[0]));
  assert.ok(read('sw.js').includes("'./js/views/ausencias.js'") && read('index.html').includes('js/views/ausencias.js'));
}

// ---------------------------------------------------------------------------
// v3.0.2: correcções da auditoria independente
// ---------------------------------------------------------------------------
// v3.2.0: menu, temas e páginas dos grupos
// ---------------------------------------------------------------------------
async function testNavigation320() {
  const read = (p) => fs.readFileSync(path.join(rootDir, p), 'utf8');
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const st = App.Store.getState();
  const person = (id, role) => ({ id, title: '', name: 'Pessoa ' + id, email: id + '@x.pt', sector: 'Med. 2-A', category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true });
  const abs = (id, memberId, reason, status) => ({ id, memberId, reason, status, startDate: '2026-09-07', endDate: '2026-09-08', period: 'dia_completo', notes: '' });
  st.members = [person('m1', 'administrador'), person('m2', 'membro')];
  st.absences = [abs('a1', 'm1', 'Férias', 'aprovada'), abs('a2', 'm2', 'Férias', 'pendente'), abs('a3', 'm2', 'Estágio', 'aprovada'),
    abs('a4', 'm2', 'Folgas', 'rejeitada'), abs('a5', 'saiu', 'Férias', 'aprovada')];
  const A = App.Views.Absences;
  const kinds = ['ausencias', 'ausencias-gerais', 'ausencias-estagios'];
  [['m1', '3,2,1'], ['m2', '2,1,1']].forEach(([who, want]) => {
    App.Store.setDemoUser(who);
    assert.strictEqual(kinds.map(A.countAll).join(), want, 'counts for ' + who);
    // O número do botão é o da lista aberta sem filtros.
    assert.strictEqual(kinds.map((k) => { A.setRoute(k); return A.getRecords().length; }).join(), want, 'lists for ' + who);
  });

  const index = read('index.html');
  assert.ok(index.includes('<span class="sr-only">Configuração</span>') && !index.includes('btn-new-absence'));
  ['index.html', 'js/app.js', 'js/manual-content.js', 'js/views/management.js', 'README.md'].forEach((f) => assert.ok(!/Definições (&|&amp;) Cloud/.test(read(f)), f));
  // Tudo o que a página carrega fica disponível sem internet.
  const sw = read('sw.js');
  [...index.matchAll(/<script src="([^"]+)"/g)].forEach((m) => assert.ok(sw.includes("'./" + m[1] + "'"), m[1] + ' missing from sw.js'));
  // v3.2.1: o separador aberto fica em maiúsculas; todas as barras de separadores levam a classe própria.
  assert.ok(/\.inner-tab\.active, \.view-tabs \.segmented-btn\.active \{ text-transform: uppercase/.test(read('css/styles.css')));
  [['js/manual.js', 1], ['js/views/management.js', 3], ['js/views/calendars.js', 2], ['js/views/internos.js', 1], ['js/views/alunos.js', 1]].forEach(([f, n]) => assert.strictEqual((read(f).match(/class="segmented view-tabs/g) || []).length, n, f));
  // v3.2.3: os três logótipos abrem a mesma janela.
  assert.ok((index.match(/<button[^>]* data-about-box/g) || []).length === 2 && read('js/views/management.js').includes('about-logo-btn" data-about-box'));
  // Tema Intermédio: aplicado antes de a página aparecer e disponível na Configuração.
  assert.ok(index.includes("setAttribute('data-boxes', 'light')") && read('js/views/management.js').includes('data-select-mode="mid"'));
}

// ---------------------------------------------------------------------------
async function testFixes302() {
  const read = (p) => fs.readFileSync(path.join(rootDir, p), 'utf8');
  const plain = (x) => JSON.parse(JSON.stringify(x));
  const person = (id, sector, role, extra) => Object.assign({ id, title: '', name: 'Pessoa ' + id, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true }, extra || {});
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const S = App.Store;
  const st = S.getState();
  const as = (id) => { st.demoUserId = id; };
  st.members = [person('adm', 'Direção', 'administrador'), person('coo', 'Coord. C', 'coordenador'),
    person('ges', 'Med. 1-D', 'gestor_sector', { category: 'Interno Formação Específica', accessScopes: ['sector:Med. 2-A'] }),
    person('ife', 'Med. 1-D', 'membro_plus', { title: 'Dr.', category: 'Interno Formação Específica', vacationQuota: 27, stayStartDate: '2026-01-01', stayEndDate: '2030-12-31', specialty: 'Cardiologia', tutorId: 'coo' }),
    person('m2a', 'Med. 2-A', 'membro')];
  st.absences = [];
  st.internRotations = [];
  st.coverageRules = [];
  st.settings = { customHolidays: [], alertOnlyWorkingDays: true };

  // 1. Importação: sem as colunas opcionais, a ficha existente fica como está.
  as('adm');
  const ExcelJS = require(path.join(rootDir, 'vendor/exceljs.min.js'));
  sandbox.ExcelJS = ExcelJS;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Equipa');
  ws.addRow(['Nome', 'Email', 'Sector', 'Categoria']);
  ws.addRow(['Pessoa ife', 'ife@x.pt', 'Med. 2-A', 'Interno Formação Específica']);
  ws.addRow(['Pessoa Nova', 'nova@x.pt', 'Med. 2-A', 'Especialista']);
  const parsed = await App.XlsxExport.parseTeamXLSX(await wb.xlsx.writeBuffer());
  assert.strictEqual(parsed.errors.length, 0);
  await S.importTeamMembers(parsed.valid);
  const ife = S.getMemberById('ife');
  assert.deepStrictEqual([ife.role, ife.title, ife.vacationQuota, ife.stayStartDate, ife.stayEndDate, ife.specialty, ife.tutorId, ife.active, ife.sector],
    ['membro_plus', 'Dr.', 27, '2026-01-01', '2030-12-31', 'Cardiologia', 'coo', true, 'Med. 2-A']);
  const added = st.members.find((m) => m.email === 'nova@x.pt');
  assert.deepStrictEqual([added.role, added.vacationQuota], ['membro', 22], 'New people still get the defaults');
  // Orientador desconhecido: mantém-se o da ficha.
  await S.importTeamMembers([Object.assign({}, parsed.valid[0], { hasTutor: true, tutorRaw: 'Ninguém', tutorId: null })]);
  assert.strictEqual(S.getMemberById('ife').tutorId, 'coo');
  S.getMemberById('ife').sector = 'Med. 1-D';
  st.assignments = [];

  // 2. Cobertura: ninguém colocado também alerta; enfermarias removidas não; e a ausência só mostra os alertas do seu grupo.
  st.coverageRules = [{ id: 'r1', sector: 'Med. 2-F', category: 'TOTAL', minPresent: 1 }, { id: 'r2', sector: 'Removida', category: 'TOTAL', minPresent: 1 },
    { id: 'r3', sector: 'Med. 1-D', category: 'Interno Formação Específica', minPresent: 2 }];
  const alerts = plain(S.getDaySnapshot('2027-03-10', { filters: {} }).coverageAlerts);
  assert.deepStrictEqual(alerts.map((a) => [a.sector, a.actualPresent, a.totalInGroup]), [['Med. 2-F', 0, 0]]);
  const sim = plain(S.simulateAbsenceAlerts({ id: 'n', memberId: 'ife', startDate: '2027-03-10', endDate: '2027-03-10', period: 'full', reason: 'Férias', status: 'aprovada' }));
  assert.deepStrictEqual(sim.map((a) => a.sector), ['Med. 1-D']);
  st.coverageRules = [];

  // 3. Estágio externo: a ausência só se altera no próprio estágio, e apaga-se com ele.
  const rot = await S.saveInternRotation({ memberId: 'ife', title: 'Nefrologia', location: 'Hospital X', rotationType: 'externo', startDate: '2027-05-03', endDate: '2027-05-28' });
  const linked = st.absences.find((a) => a.id === rot.absenceId);
  assert.strictEqual(linked.reason, 'Estágio');
  assert.strictEqual(S.Permissions.canEditAbsence(linked), false);
  await assert.rejects(() => S.deleteAbsence(linked.id), /pertence ao estágio «Nefrologia»/);
  await assert.rejects(() => S.saveAbsence(Object.assign({}, linked, { endDate: '2027-05-10' })), /pertence ao estágio/);
  await S.saveInternRotation(Object.assign({}, rot, { endDate: '2027-05-14' }));
  assert.deepStrictEqual(st.absences.map((a) => [a.id, a.endDate]), [[linked.id, '2027-05-14']]);
  await S.saveInternRotation(Object.assign({}, st.internRotations[0], { rotationType: 'interno' }));
  assert.strictEqual(st.absences.length, 0, 'An internal rotation has no absence');
  await S.saveInternRotation(Object.assign({}, st.internRotations[0], { rotationType: 'externo' }));
  assert.strictEqual(st.absences.length, 1);
  await S.deleteInternRotation(rot.id);
  assert.strictEqual(st.absences.length + st.internRotations.length, 0);

  // 4. Gestor de Sector: regista já aprovado em todas as enfermarias que gere e não se avalia a si próprio.
  as('ges');
  assert.strictEqual((await S.saveAbsence({ memberId: 'm2a', startDate: '2027-06-01', endDate: '2027-06-02', reason: 'Folgas' })).status, 'aprovada');
  assert.strictEqual((await S.saveAbsence({ memberId: 'ges', startDate: '2027-06-01', endDate: '2027-06-02', reason: 'Folgas' })).status, 'pendente');
  assert.strictEqual(S.Permissions.canManageEvaluation('ges'), false);
  assert.strictEqual(S.Permissions.canManageEvaluation('ife'), true);

  // 5. Decisões recentes: pela data da decisão, e não pela ordem em que os dados chegam.
  as('adm');
  st.absences = [];
  for (let i = 1; i <= 14; i += 1) {
    st.absences.push({ id: 'd' + i, memberId: 'm2a', startDate: '2027-07-' + String(i).padStart(2, '0'), endDate: '2027-07-' + String(i).padStart(2, '0'), period: 'full', reason: 'Folgas', status: 'aprovada', notes: '', decisionNote: 'nota-' + i + '.', decidedAt: '2027-01-' + String(i).padStart(2, '0') + 'T10:00:00Z' });
  }
  const html = App.Views.Approvals.render();
  const order = (html.slice(html.indexOf('Decisões Recentes')).match(/nota-\d+\./g) || []);
  assert.strictEqual(order[0], 'nota-14.');
  assert.strictEqual(order.length, 12);

  // 6. .ICS: uma ausência rejeitada ou cancelada não sai como confirmada.
  const ics = App.IcsExport.buildAbsencesICS([Object.assign({}, st.absences[0], { status: 'rejeitada', cancelledAt: '2027-01-01T00:00:00Z' })]);
  assert.ok(/STATUS:CANCELLED/.test(ics) && ics.includes('[Cancelada]'));

  // 7. CSV: um texto não corre como fórmula; números e telefones ficam iguais.
  let csv = '';
  sandbox.Blob = function (parts) { csv = parts.join(''); };
  sandbox.URL = { createObjectURL: () => 'x', revokeObjectURL() {} };
  sandbox.document.createElement = () => ({ click() {} });
  sandbox.document.body = { appendChild() {}, removeChild() {} };
  S.exportCSV('x.csv', ['A'], [['=1+1'], ['@x'], ['-2,5'], ['+351 210 000 000'], ['-nota'], [-3]]);
  assert.deepStrictEqual(csv.replace('\uFEFF', '').split('\r\n'), ['A', "'=1+1", "'@x", '-2,5', '+351 210 000 000', "'-nota", '-3']);

  // 8. Cloud: apagar sem efeito é um erro; estágio e ausência numa só chamada; erros em português; sem rede não é «Sem Acesso».
  const cloudBox = createAppSandbox();
  const C = cloudBox.sandbox;
  let online = false;
  let deleted = [];
  let rpcError = null;
  const calls = [];
  const rows = { members: [{ id: 'adm', user_id: 'u1', name: 'Adm', email: 'adm@x.pt', sector: 'Direção', category: 'Especialista', role: 'administrador', active: true, revision: 1 }],
    absences: [{ id: 'a1', member_id: 'adm', start_date: '2027-03-01', end_date: '2027-03-05', period: 'full', reason: 'Férias', status: 'aprovada', revision: 1, created_at: '2025-01-02T03:04:05Z' }] };
  const offline = { message: 'TypeError: Failed to fetch' };
  function from(table) {
    let data = rows[table] || [];
    let one = false;
    let error = online ? null : offline;
    const q = {
      select() { return q; }, order() { return q; }, range(a, b) { data = data.slice(a, b + 1); return q; }, limit() { return q; }, eq() { return q; },
      single() { one = true; return q; }, maybeSingle() { one = true; return q; },
      delete() { data = deleted; return q; },
      upsert() { error = { code: '42501', message: 'new row violates row-level security policy for table "members"' }; return q; },
      then(ok, ko) { return Promise.resolve({ data: error ? null : (one ? data[0] || null : data), count: data.length, error }).then(ok, ko); }
    };
    return q;
  }
  C.supabase = { createClient: () => ({
    from,
    rpc: async (name, args) => {
      calls.push([name, args]);
      if (!online) return { data: null, error: offline };
      if (name === 'save_intern_rotation' && !rpcError) {
        const r = Object.assign({}, args.p_rotation, { revision: 1, absence_id: 'na' });
        return { data: { rotation: r, absence: { id: 'na', member_id: r.member_id, start_date: r.start_date, end_date: r.end_date, reason: 'Estágio', status: 'aprovada', revision: 1 } }, error: null };
      }
      return { data: null, error: name === 'save_intern_rotation' ? rpcError : null };
    },
    auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'adm@x.pt' } } }, error: null }), mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: {}, error: null }) } },
    channel() { const c = { on() { return c; }, subscribe() { return c; } }; return c; },
    removeChannel() {}
  }) };
  cloudBox.load('js/supabase-client.js');
  C.App.Cloud.saveConfig('https://exemplo.invalid', 'chave');
  C.console = Object.assign({}, console, { warn() {} });
  const CS = C.App.Store;
  const cst = CS.getState();
  await CS.init();
  assert.strictEqual(cst.disconnected, true);
  assert.strictEqual(CS.Permissions.hasAppAccess(), false);
  assert.strictEqual(await CS.reconnect(), false, 'Still offline');
  online = true;
  assert.strictEqual(await CS.reconnect(), true);
  assert.strictEqual(cst.disconnected, false);
  assert.strictEqual(CS.getCurrentUser().id, 'adm');

  await assert.rejects(() => CS.deleteAbsence('a1'), /não foi apagado/);
  assert.strictEqual(cst.absences.length, 1, 'A refused delete stays on the screen');
  const backup = JSON.parse(CS.exportBackupJSON());
  await C.App.Cloud.restoreBackup(backup);
  assert.strictEqual(calls.filter((c) => c[0] === 'restore_backup')[0][1].p.absences[0].created_at, '2025-01-02T03:04:05Z');
  deleted = [{ id: 'a1' }];
  await CS.deleteAbsence('a1');
  assert.strictEqual(cst.absences.length, 0);
  await assert.rejects(() => C.App.Cloud.upsertMember(cst.members[0]), /não permite esta alteração com o seu perfil/);

  cst.members.push(person('ife', 'Med. 1-D', 'membro', { category: 'Interno Formação Específica' }));
  rpcError = { code: 'PGRST202', message: 'Could not find the function' };
  await assert.rejects(() => CS.saveInternRotation({ memberId: 'ife', title: 'X', rotationType: 'externo', startDate: '2027-05-03', endDate: '2027-05-04' }), /ainda não tem a atualização/);
  assert.strictEqual(cst.absences.length + cst.internRotations.length, 0, 'Nothing is left halfway');
  rpcError = null;
  const saved = await CS.saveInternRotation({ memberId: 'ife', title: 'X', rotationType: 'externo', startDate: '2027-05-03', endDate: '2027-05-04' });
  assert.strictEqual(saved.absenceId, 'na');
  assert.strictEqual(cst.absences[0].id, 'na');

  // 9. A actualização da base de dados e o schema.sql têm de ser iguais.
  const mig = read('supabase/migracoes/3.0.2_correcoes.sql');
  const schema = read('supabase/schema.sql');
  const cut = (src, from2, to) => { const i = src.indexOf(from2); assert.ok(i >= 0, from2); return src.slice(i, src.indexOf(to, i)); };
  ['public.save_intern_rotation(', 'public.delete_intern_rotation(', 'public.restore_backup('].forEach((f) => {
    assert.strictEqual(cut(mig, 'create or replace function ' + f, '$$;'), cut(schema, 'create or replace function ' + f, '$$;'), f);
  });
  assert.strictEqual(cut(mig, 'create policy members_insert', '\n  );'), cut(schema, 'create policy members_insert', '\n  );'));
  assert.strictEqual(cut(mig, 'create policy %1$s_write', '$f$, t);'), cut(schema, 'create policy %1$s_write', '$f$, t);'));
}

// v3.0.3: um aviso por e-mail que falhe volta a ser pedido; um pedido recusado não.
async function testNotifyRetry303() {
  const { sandbox, load } = createAppSandbox();
  const waits = [];
  sandbox.setTimeout = (fn, ms) => { waits.push([fn, ms]); return 0; };
  sandbox.console = Object.assign({}, console, { warn() {} });
  let calls = 0;
  let answer = { error: { message: 'x', context: { status: 502 } } };
  sandbox.supabase = { createClient: () => ({ auth: { onAuthStateChange() {} }, functions: { invoke: async () => { calls += 1; return answer; } } }) };
  load('js/supabase-client.js');
  const C = sandbox.App.Cloud;
  C.saveConfig('https://exemplo.invalid', 'chave');
  const flush = () => new Promise((r) => setImmediate(r));
  await C.notifyAbsence('a', 'novo');
  for (let i = 0; i < 3; i += 1) { waits[i][0](); await flush(); }
  assert.strictEqual(calls, 4);
  assert.deepStrictEqual(waits.map((w) => w[1]), [30000, 120000, 300000], 'Three retries, inside the 15 minute window');
  answer = { error: { message: 'x', context: { status: 404 } } };
  await C.notifyAbsence('a', 'novo');
  answer = { data: { ok: true, sent: 1 } };
  assert.strictEqual((await C.notifyAbsence('a', 'novo')).sent, 1);
  assert.strictEqual(waits.length, 3, 'Refused or delivered: no retry');
}

// v3.1.0: decisões do Luís sobre a auditoria.
async function testAuditDecisions310() {
  const { sandbox } = createAppSandbox();
  const App = sandbox.App;
  const S = App.Store;
  const st = S.getState();
  const read = (f) => fs.readFileSync(path.join(rootDir, f), 'utf8');
  const person = (id, sector, role, extra) => Object.assign({ id, title: '', name: 'Nome ' + id, email: id + '@x.pt', sector, category: 'Especialista', role, vacationQuota: 22, active: true, teamMember: true }, extra);
  st.members = [person('adm', 'Direção', 'administrador'), person('coa', 'Coord. A', 'coordenador'), person('coc', 'Coord. C', 'coordenador'), person('ges', 'Med. 1-D', 'gestor_sector'),
    person('plus', 'Med. 1-D', 'membro_plus'), person('cla', 'Med. 1-D', 'membro'), person('cons', 'Med. 1-D', 'consulta'), person('ana', 'Med. 1-D', 'membro')];
  st.assignments = [{ id: 'x1', memberId: 'ana', sectorId: 'Med. 3-B', startDate: '2026-01-01', endDate: '2026-12-31' }, { id: 'x2', memberId: 'ana', sectorId: 'Med. 1-D', startDate: '2027-01-01', endDate: null }];
  const abs = (id, memberId, startDate, endDate, reason, extra) => Object.assign({ id, memberId, startDate, endDate, period: 'full', reason, status: 'aprovada', notes: 'nota privada', decisionNote: '' }, extra);
  const as = (id) => S.setDemoUser(id);
  const duty = (id, memberId, date, shift) => ({ id, service: 'interna', unit: 'UI-2', date, shift, slot: 1, memberId, personName: 'Nome ' + memberId });
  st.absences = [abs('velha', 'ana', '2026-03-02', '2026-03-06', 'Baixa/Atestado'), abs('nova', 'ana', '2027-03-01', '2027-03-05', 'Folgas')];
  as('adm');

  // Permissões
  as('plus');
  assert.strictEqual(S.getState().absences.map((a) => a.id).join(), 'nova', 'Membro Plus: only periods in the ward');
  as('cons');
  assert.ok(S.getState().absences.length === 2 && S.getState().absences.every((a) => a.notes === ''), 'Consulta never sees the notes');
  App.Cloud.loadSavedConfig = App.Cloud.loadSavedConfig || (() => null);
  App.UI = App.UI || {};
  as('coa');
  assert.ok(S.Permissions.canViewDuty() && S.Permissions.canSeeAllDuty() && !S.Permissions.canManageDuty() && !S.Permissions.canEditAbsence(st.absences[1]));
  const settings = App.Views.Settings.render();
  assert.ok(settings.includes('<fieldset disabled class="ro-fieldset">') && settings.includes('id="security-settings"'), 'Coordinators consult the settings, read-only');
  assert.ok(/isCloud && App\.Store\.Permissions\.isAdmin\(\) \? '<button[^\n]*btn-push-local/.test(read('js/views/management.js')), 'Only administrators send local data to the cloud');
  as('ges');
  assert.ok(!App.Views.Settings.render().includes('id="security-settings"'));

  // Descanso após a noite: 5/1/2027 é terça; 8/1 é sexta (a noite acaba no sábado).
  as('adm');
  st.dutyShifts = [duty('n1', 'ana', '2027-01-04', 'noite'), duty('n2', 'ana', '2027-01-08', 'noite'), duty('n3', 'cla', '2027-02-28', 'noite')];
  st.absences.push(abs('meio', 'cla', '2027-03-01', '2027-03-01', 'Folgas', { period: 'morning' }));
  as('adm');
  const rest = (iso) => S.getAbsencesOnDay(iso, {}).filter((a) => a.isNightRest).map((a) => a.memberId).join();
  assert.strictEqual([rest('2027-01-05'), rest('2027-01-09'), rest('2027-01-06'), rest('2027-03-01')].join('|'), 'ana|||cla', 'Only on the working day after the night, also across months');
  const row = (iso, id) => S.getDaySnapshot(iso, {}).memberRows.find((r) => r.id === id || r.memberId === id);
  assert.ok(row('2027-01-05', 'ana').present === 0 && row('2027-01-06', 'ana').present === 1);
  assert.ok(row('2027-03-01', 'cla').present === 0, 'Never less than zero with a half day');
  assert.strictEqual(st.absences.filter((a) => a.isNightRest).length, 0, 'Not a stored absence');
  as('cla');
  assert.ok(S.getAbsencesOnDay('2027-01-05', {}).every((a) => a.memberId === 'cla'), 'Membro Clássico: no names');

  // Avisos das escalas
  as('adm');
  st.dutyShifts = [duty('a', 'ana', '2027-05-09', 'noite'), duty('b', 'cla', '2027-05-11', 'noite'), duty('c', 'cla', '2027-05-12', 'dia'), duty('d', 'plus', '2027-05-12', 'dia'), duty('e', 'ges', '2027-05-12', 'dia'), duty('f', 'coc', '2027-05-12', 'dia')];
  st.absences = [abs('f1', 'ana', '2027-05-10', '2027-05-14', 'Férias'), abs('f2', 'plus', '2027-05-12', '2027-05-12', 'Folgas'), abs('f3', 'ges', '2027-05-12', '2027-05-12', 'Descanso compensatório'), abs('f4', 'coc', '2027-05-10', '2027-05-20', 'Estágio')];
  as('adm');
  assert.strictEqual(App.Duty.warnings('2027-05-01', '2027-05-31').map((w) => w.type + ':' + w.memberId).sort().join(), 'ausencia:coc,ausencia:ges,ausencia:plus,noite-dia:cla,vespera:ana');

  // Baixa durante as férias
  st.dutyShifts = [];
  st.absences = [abs('fer', 'ana', '2027-06-07', '2027-06-18', 'Férias')];
  as('adm');
  await assert.rejects(() => S.saveAbsence({ memberId: 'ana', startDate: '2027-06-09', endDate: '2027-06-09', period: 'full', reason: 'Folgas' }), Error, 'Other reasons still refused');
  const before = S.getMemberVacationBalance('ana', 2027).usedDays;
  const sick = await S.saveAbsence({ memberId: 'ana', startDate: '2027-06-09', endDate: '2027-06-11', period: 'full', reason: 'Baixa/Atestado', status: 'aprovada' });
  as('ana');
  assert.ok(S.getSickVacations('ana').length === 1 && S.getSickVacationsToFix().length === 0, 'The person is warned but cannot correct');
  assert.ok(App.Views.Home.render().includes('Férias por corrigir'));
  await assert.rejects(() => S.correctSickVacation('fer', sick.id), /Sem permissão/);
  as('coa');
  assert.strictEqual(S.getSickVacationsToFix().length, 0, 'Another area: consult only');
  as('coc');
  assert.ok(App.Views.Home.render().includes('Férias por corrigir'));
  await S.correctSickVacation('fer', sick.id);
  assert.strictEqual(st.absences.filter((a) => a.reason === 'Férias').map((a) => a.startDate + '/' + a.endDate).sort().join(), '2027-06-07/2027-06-08,2027-06-12/2027-06-18');
  const holidayInside = App.Dates.isWorkingDay('2027-06-10', []) ? 3 : 2; // 10 de junho é feriado
  assert.strictEqual(before - S.getMemberVacationBalance('ana', 2027).usedDays, holidayInside, 'The days go back to the balance');
  assert.strictEqual(S.getSickVacations().length, 0);

  // Páginas
  const many = Array.from({ length: 120 }, (_, i) => i);
  let p = App.Pager.slice('t', many, 'a');
  assert.ok(p.items.length === 50 && p.html.includes('1 a 50 de 120'));
  App.Pager.goTo('t', 3);
  assert.strictEqual(App.Pager.slice('t', many, 'a').items.join(), many.slice(100).join());
  assert.strictEqual(App.Pager.slice('t', many, 'b').items[0], 0, 'New filters go back to the first page');
  assert.strictEqual(App.Pager.slice('u', many.slice(0, 50), 'a').html, '');

  // E-mails sem motivo nem notas; Análises sem a lista de pessoas; publicação com ensaio na base de dados.
  const notif = read('supabase/functions/notificar/index.ts');
  assert.ok(!/p\.reason|p\.note\b|esc\(p\.decisionNote/.test(notif) && !/subject: [^\n]*p\.member/.test(notif));
  assert.ok(!/3 ou mais episódios/.test(read('js/views/analytics.js')));
  assert.ok(read('.github/workflows/pages.yml').includes('node scripts/test-db.js'));
  assert.ok(read('sw.js').includes("'./js/lists.js'") && read('index.html').indexOf('js/lists.js') < read('index.html').indexOf('js/app.js'));
  const notice = App.Views.About.render();
  assert.ok(notice.includes('Gmail') && notice.includes('folhas do Google') && notice.includes('sem limite de tempo'));
}

const tests = [
  ['Version sync across config, desktop, and sw', testVersionSync],
  ['Portuguese holidays and working-day calculations', testHolidaysAndWorkingDays],
  ['Role permissions and strict sector isolation', testPermissionsAndSectorIsolation],
  ['Calendários features, prefs persistence, and 31-day PDF exports', testCalendarsAndPdfExports],
  ['Monthly Summary XLSX 2nd sheet (Matriz por Pessoa)', testMonthlySummaryXlsx],
  ['Aggregated matrices by Área, Sector and Categoria; annual aggregated matrix (2.15.0)', testAggregatedMatrices],
  ['Ward change in the form: correction vs move from a date (2.15.1)', testSectorCorrectionVsMove],
  ['Placement check: flags and fixes incoherent placement histories (2.17.0)', testPlacementCheck],
  ['iCalendar (.ics) RFC 5545 export', testIcsExport],
  ['Audit log isolation and upcoming alerts panel data', testAuditAndUpcomingAlerts],
  ['About view Windows download buttons', testAboutDownloadButtons],
  ['Update banner direct links and semver comparison', testUpdateBannerAndSemver],
  ['Previous-version desktop executable archiving', testArchivePreviousDist],
  ['No native confirm/prompt dialogs and SHA256SUMS generator', testNoNativeDialogsAndGenerateChecksums],
  ['Aluno category (FMUL default + student no.) and Mec./OM IDs across app, XLSX & PDF', testStudentCategoryAndMemberIds],
  ['Security (sign-up rules, audit, bundled SDK), weekly backup and privacy notice', testSecurityBackupAndPrivacy],
  ['Service areas, area coordinators, administrators and placements by period', testServiceAreasAndAssignments],
  ['Area filters (memory), placement history in counts, Service view privacy and 2.3.0 texts', testAreaFilterHistoryAndServiceView],
  ['Create, remove and reactivate areas (Administrators)', testCreateAndRemoveAreas],
  ['Service backup warning (Administrators) and admin changes in coordinators\' audit', testBackupWarningAndAdminAudit],
  ['Invitations, users outside the team and multiple access scopes', testNonTeamUsersAndScopes],
  ['Coordinators: read-only interns and students of other areas', testCoordinatorReadOnlyOtherAreas],
  ['Gestor de Sector manages own sector; Membro Plus and Membro Clássico limited views (2.14.0)', testGestorAndMemberPlusProfiles],
  ['Audit fixes: idle logout, web backup prompt, confirmed e-mail, notifications, CI tests (2.18.0)', testAuditFixes218],
  ['Gantt maps: present/allocated counts, ward history and exports (2.19.0)', testGanttMap219],
  ['Complete reads and backups, overlaps, kept decisions and hidden reasons (2.20.0)', testFixes220],
  ['Simultaneous edits, partial reads, restore and passwords (2.21.0)', testServerRules221],
  ['Vacation days by year, carry-over, excess and change requests (2.22.0)', testVacationYears222],
  ['Emergency rotas: import, teams, swaps, extra shifts and warnings (2.23.0)', testDutyRotas223],
  ['Home page by profile (2.24.0)', testHomePage224],
  ['Rota editing, import by link and names on the home page (2.25.0)', testRotaEditing225],
  ['Three internal emergency rotas: UI-1, UI-2 and UI-3 (2.27.0)', testDutyUnits227],
  ['Rotas kept up to date from Google sheets (2.28.0)', testDutySheets228],
  ['Interns imported without a ward, placed later (2.29.0)', testUnassignedInterns229],
  ['Column titles stay visible in long tables (2.30.0)', testStickyHeads230],
  ['Absence lists, grouped menu and new reason (3.0.0)', testAbsenceLists300],
  ['Audit fixes: import, coverage, rotations, deletes, offline start (3.0.2)', testFixes302],
  ['E-mail notices are retried after a failure (3.0.3)', testNotifyRetry303],
  ['Decisions on the audit: access, night rest, sick leave, pages (3.1.0)', testAuditDecisions310],
  ['Menu, themes and group pages (3.2.0)', testNavigation320]
];

(async function runAll() {
  let failed = 0;
  for (const pair of tests) {
    try {
      await pair[1]();
      console.log('PASS:', pair[0]);
    } catch (err) {
      failed += 1;
      console.error('FAIL:', pair[0], '->', err && err.stack ? err.stack : err);
    }
  }

  if (failed > 0) {
    process.exit(1);
  }
  console.log(`All ${tests.length} test suites passed.`);
})();
