/*
 * Gera as capturas de ecrã dos manuais com dados FICTÍCIOS (Modo Local).
 * Uso: node scripts/manual/screens.js [url-base]   (por omissão http://localhost:8765/)
 * Resultado: manuais/img/*.jpg
 */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { seedDemo } = require('./demo-data');

const BASE = process.argv[2] || 'http://localhost:8765/';
const OUT = path.resolve(__dirname, '../../manuais/img');
const YEAR = 2026;
const MONTH = 12;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5, locale: 'pt-PT', timezoneId: 'Europe/Lisbon' });
  await ctx.addInitScript(() => {
    try { sessionStorage.setItem('gpmi_local_bypass_v1', '1'); } catch (e) {}
    // Data fixa para as capturas
    const fixed = new Date('2026-12-15T10:00:00Z').getTime();
    const RealDate = Date;
    class FakeDate extends RealDate {
      constructor(...a) { if (a.length === 0) { super(fixed); } else { super(...a); } }
      static now() { return fixed; }
    }
    window.Date = FakeDate;
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('ERRO na página:', e.message));
  await page.goto(BASE + 'index.html');
  await page.waitForTimeout(800);
  const info = await page.evaluate(seedDemo, { year: YEAR, month: MONTH });
  console.log('Dados fictícios:', info);
  await page.reload();
  await page.waitForTimeout(900);
  // Fecha o aviso de cópia de segurança semanal (v2.18.0), que taparia as capturas.
  const later = page.locator('#dialog-root button', { hasText: 'Agora não' });
  await later.waitFor({ timeout: 3000 }).then(() => later.click()).catch(() => {});
  // Simula uma sessão Cloud para o cabeçalho mostrar o utilizador como na utilização real.
  await page.evaluate(() => {
    const st = window.App.Store.getState();
    const me = window.App.Store.getCurrentUser();
    me.userId = 'demo-user';
    st.mode = 'cloud';
    st.cloudUser = { id: 'demo-user', email: me.email };
    st.settings.lastBackupAt = new Date().toISOString();
    window.App.Store.isCloudProfileLinked = () => true;
    window.App.Router.refresh();
  });
  await page.waitForTimeout(500);

  async function go(route, setup) {
    await page.evaluate(r => window.App.Router.navigate(r), route);
    await page.waitForTimeout(500);
    if (setup) { await setup(); await page.waitForTimeout(450); }
  }
  async function clean() {
    await page.mouse.move(1430, 890);
    await page.evaluate(() => {
      document.querySelectorAll('#toast-container > *').forEach(t => t.remove());
      const tip = document.getElementById('app-tooltip'); if (tip) tip.style.display = 'none';
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    });
    await page.waitForTimeout(150);
  }
  // Ficheiro de exemplo, com a disposição usada no Serviço.
  async function dutyWorkbook(month, people) {
    const ExcelJS = require('../../vendor/exceljs.min.js');
    const [y, m] = month.split('-').map(Number);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Escala');
    ws.getCell('B1').value = 'Escala Urgência Interna';
    ws.getCell('D4').value = 'Dia'; ws.mergeCells('D4:F4');
    ws.getCell('G4').value = 'Noite'; ws.mergeCells('G4:I4');
    ws.getCell('K4').value = 'Ano'; ws.getCell('L4').value = y;
    ws.getCell('K5').value = 'Mês'; ws.getCell('L5').value = m;
    [1, 2, 3, 1, 2, 3].forEach((n, i) => { ws.getCell(5, 4 + i).value = n; });
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (let d = 1; d <= days; d++) {
      ws.getCell(5 + d, 2).value = d;
      for (let k = 0; k < 6; k++) ws.getCell(5 + d, 4 + k).value = people[(d * 6 + k) % people.length].name;
    }
    ws.getCell('E6').value = 'Pessoa de Fora';
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  async function shot(name, opts) {
    opts = opts || {};
    if (!opts.keep) await clean();
    const file = path.join(OUT, name + '.jpg');
    if (opts.selector) {
      const el = await page.$(opts.selector);
      if (!el) { console.log('Sem elemento para', name, opts.selector); return; }
      await el.screenshot({ path: file, type: 'jpeg', quality: 82 });
    } else {
      await page.screenshot({ path: file, type: 'jpeg', quality: 82, clip: opts.clip });
    }
    console.log('OK', name);
  }
  async function clickText(sel, text) {
    const loc = page.locator(sel, { hasText: text }).first();
    if (await loc.count()) await loc.click();
    await page.waitForTimeout(400);
  }

  // Ecrã de entrada (sem sessão)
  {
    const p2 = await ctx.newPage();
    await p2.addInitScript(() => { try { sessionStorage.removeItem('gpmi_local_bypass_v1'); } catch (e) {} });
    await p2.goto(BASE + 'index.html');
    await p2.waitForTimeout(1200);
    await p2.screenshot({ path: path.join(OUT, 'entrar.jpg'), type: 'jpeg', quality: 82, clip: { x: 420, y: 200, width: 600, height: 500 } });
    console.log('OK entrar');
    await p2.close();
  }

  await go('calendarios', () => clickText('.segmented-btn', 'Mensal'));
  await shot('ecra-principal');
  await shot('calendario-mensal', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('calendarios', () => clickText('.segmented-btn', 'Diário'));
  await shot('calendario-diario', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('calendarios', () => clickText('.segmented-btn', 'Mensal (Resumo)'));
  await shot('calendario-resumo', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  // Matrizes agregadas (mensal e anual), com os sectores recolhidos para mostrar a hierarquia.
  async function aggTab(tab) {
    await page.click('[data-month-tab="' + tab + '"]');
    await page.waitForTimeout(900);
    await page.click('[data-lvl-act="agg|all|expand"]').catch(() => {});
    await page.waitForTimeout(400);
    await page.click('[data-lvl-act="agg|1|collapse"]').catch(() => {});
    await page.waitForTimeout(500);
    await page.evaluate(() => { const el = document.querySelector('.inner-tabs'); if (el) el.scrollIntoView(); });
    await page.waitForTimeout(300);
  }
  await aggTab('agregada');
  await shot('calendario-agregada', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await aggTab('anual');
  await shot('calendario-anual-agregada', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await page.click('[data-lvl-act="agg|all|expand"]').catch(() => {});
  await page.click('[data-month-tab="nominal"]').catch(() => {});
  await page.waitForTimeout(400);
  await go('calendarios', () => clickText('.segmented-btn', 'Anual'));
  await shot('calendario-anual', { clip: { x: 256, y: 0, width: 1184, height: 900 } });

  // Listas de ausências
  await go('ausencias');
  await shot('ausencias', { clip: { x: 256, y: 0, width: 1184, height: 900 } });

  // Barra lateral (com os dois grupos abertos) e menu de conta
  await go('equipa');
  await shot('barra-lateral', { clip: { x: 0, y: 0, width: 256, height: 900 } });

  // Menu de conta
  await page.click('#current-user-pill').catch(() => {});
  await page.waitForTimeout(400);
  await page.evaluate(() => { const t = document.getElementById('app-tooltip'); if (t) t.style.display = 'none'; document.querySelectorAll('#toast-container > *').forEach(t => t.remove()); });
  await shot('menu-conta', { clip: { x: 860, y: 0, width: 580, height: 290 }, keep: true });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // Nova ausência
  await go('calendarios');
  await page.click('#btn-section-action').catch(() => {});
  await page.waitForTimeout(600);
  await shot('nova-ausencia', { selector: '.modal-card' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  await go('servico');
  await shot('servico', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('servico', () => clickText('[data-sv-tab]', 'Cobertura'));
  await shot('servico-cobertura', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('aprovacoes');
  await shot('aprovacoes', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  // Dias de férias por ano (v2.22.0)
  await page.locator('[data-vacation-days]').nth(2).click();
  await page.waitForTimeout(500);
  await shot('ferias-ano', { selector: '#modal-root .modal-card' });
  await page.locator('#vac-close').click();
  await go('analises');
  await shot('analises', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('internos');
  await shot('internos', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('internos', () => clickText('.segmented-btn', 'Mapa Temporal'));
  await shot('internos-mapa', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('equipa');
  await shot('equipa', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await go('definicoes', () => clickText('.segmented-btn', 'Regras de Cobertura'));
  await shot('definicoes-cobertura', { clip: { x: 256, y: 0, width: 1184, height: 900 } });

  // Escalas de urgência (v2.23.0), com nomes e rotação fictícios
  const people = await page.evaluate(() => {
    const st = App.Store.getState();
    st.mode = 'local';
    st.dutyRotation = { startDate: '2027-01-04', pairs: [[3, 4], [7, 8], [1, 2], [5, 6], [2, 1], [6, 5], [4, 3], [8, 7]] };
    return st.members.filter((m) => App.getSectorArea(m.sector) === 'C' && m.category !== 'Aluno').map((m) => ({ id: m.id, name: m.name }));
  });
  const month = await page.evaluate(() => App.Dates.todayISO().slice(0, 7));
  await page.evaluate(async (list) => {
    for (let i = 0; i < 14; i++) await App.Store.saveDuty('team', { memberId: list[i % list.length].id, team: 1 + (i % 8), startDate: App.Dates.todayISO().slice(0, 7) + '-01', endDate: null });
  }, people);
  await page.evaluate(async (m) => {
    const S = App.Store;
    for (const u of [App.Duty.UNITS[0], App.Duty.UNITS[2]]) {
      const list = S.getState().members.filter((x) => u.wards.includes(x.sector) && x.category !== 'Aluno');
      const rows = [];
      App.Dates.eachDayBetween(m + '-01', m + '-28').forEach((date) => ['dia', 'noite'].forEach((shift) => [1, 2, 3].forEach((slot) => {
        const p = list[rows.length % list.length];
        rows.push({ date, shift, slot, memberId: p.id, personName: p.name });
      })));
      await S.importDutyMonth(m, rows, u.id);
    }
  }, month);
  await go('escalas');
  await page.setInputFiles('#duty-file', { name: 'escala.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await dutyWorkbook(month, people) });
  await page.waitForSelector('[data-imp]');
  await page.locator('[name="duty-unit"][value="UI-2"]').check();
  await page.waitForTimeout(300);
  await shot('escalas-importar', { selector: '#modal-root .modal-card' });
  await page.locator('#duty-save').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => { App.Store.getState().mode = 'cloud'; App.Router.refresh(); });
  await page.waitForTimeout(300);
  await shot('escalas', { clip: { x: 256, y: 0, width: 1184, height: 900 } });
  await page.locator('[data-duty*="~I"]').first().click();
  await page.waitForTimeout(300);
  await shot('escalas-editar', { selector: '#modal-root .modal-card' });
  await page.evaluate(() => App.Modals.closeModal());
  await page.locator('[data-duty-tab="totais"]').click();
  await page.locator('[data-duty-sort="total"]').click();
  await page.locator('[data-rich-tip^="duty:total"]').nth(3).hover();
  await page.waitForTimeout(500);
  await shot('escalas-totais', { clip: { x: 256, y: 0, width: 1184, height: 620 } });
  await page.locator('[data-duty-tab="escala"]').click();

  // Página inicial (v2.24.0), vista por um Coordenador e por um membro
  for (const [name, role] of [['inicio', 'coordenador'], ['inicio-membro', 'membro']]) {
    await page.evaluate((r) => {
      const st = App.Store.getRawState();
      const busy = (m) => st.dutyTeams.some((t) => t.memberId === m.id) && st.absences.some((a) => a.memberId === m.id && a.endDate >= App.Dates.todayISO());
      const list = st.members.filter((m) => m.role === r && App.getSectorArea(m.sector) === 'C');
      st.members.forEach((m) => { if (m.userId === 'demo-user') { m.userId = null; m.wasAdmin = true; } });
      (list.find(busy) || list[0]).userId = 'demo-user';
      App.Router.navigate('inicio');
    }, role);
    await page.waitForTimeout(400);
    await shot(name, { clip: { x: 256, y: 0, width: 1184, height: name === 'inicio' ? 900 : 560 } });
  }
  await page.evaluate(() => {
    const st = App.Store.getRawState();
    st.members.forEach((m) => { if (m.userId === 'demo-user') m.userId = null; });
    st.members.find((m) => m.wasAdmin && m.role === 'administrador').userId = 'demo-user';
  });

  // Ficha de pessoa
  await go('equipa');
  const editBtn = page.locator('[data-edit-member]').first();
  if (await editBtn.count()) { await editBtn.click(); await page.waitForTimeout(600); await shot('ficha-pessoa', { selector: '.modal-card' }); await page.keyboard.press('Escape'); }

  await browser.close();
}
main().catch(e => { console.error(e); process.exit(1); });
