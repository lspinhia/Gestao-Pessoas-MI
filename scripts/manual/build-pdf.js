/*
 * Gera os manuais em PDF a partir de js/manual-content.js.
 * Uso (com a app servida em http://localhost:8765/):
 *   node scripts/manual/build-pdf.js [url-base]
 * Requer Playwright (Chromium) e as ferramentas poppler (pdftotext, pdfunite).
 * Duas passagens: a primeira localiza a página de cada capítulo, a segunda
 * escreve esses números no índice. A capa é gerada à parte, sem rodapé.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const BASE = (process.argv[2] || 'http://localhost:8765/').replace(/\/?$/, '/');
const OUT = path.join(ROOT, 'manuais');

const cfg = fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8');
const VERSION = (cfg.match(/APP_VERSION:\s*'([^']+)'/) || [])[1] || '';
const RELEASE = (cfg.match(/APP_RELEASE_DATE:\s*'([^']+)'/) || [])[1] || '';
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DATE_PT = RELEASE ? (MONTHS[Number(RELEASE.slice(5, 7)) - 1] + ' de ' + RELEASE.slice(0, 4)) : '';

global.window = global;
require(path.join(ROOT, 'js/manual-content.js'));
const CONTENT = global.App.ManualContent;

function footer(title) {
  return '<div style="width:100%;font:8px Arial,sans-serif;color:#64748b;padding:0 17mm;display:flex;justify-content:space-between;align-items:center;">' +
    '<span><b style="color:#0f766e">Gestão de Pessoas MI</b> · ' + title + ' · v' + VERSION + '</span>' +
    '<span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>';
}

async function render(page, url, file, opts) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.pdf(Object.assign({ path: file, format: 'A4', printBackground: true, preferCSSPageSize: true }, opts));
}

function chapterPages(pdf, manual) {
  const pages = {};
  const n = Number((execFileSync('pdfinfo', [pdf]).toString().match(/Pages:\s+(\d+)/) || [])[1] || 0);
  for (let p = 1; p <= n; p++) {
    const txt = execFileSync('pdftotext', ['-f', String(p), '-l', String(p), '-layout', pdf, '-']).toString();
    const re = /CAPÍTULO\s+(\d+)/g; // o título do capítulo surge em maiúsculas (CSS)
    let m;
    while ((m = re.exec(txt))) {
      const ch = manual.chapters.find(c => c.n === m[1]);
      if (ch && !pages[ch.id]) pages[ch.id] = p;
    }
  }
  return { pages, total: n };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'manual-'));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('ERRO:', e.message));
  for (const kind of CONTENT.order) {
    const m = CONTENT.manuals[kind];
    const q = 'm=' + kind + '&v=' + encodeURIComponent(VERSION) + '&d=' + encodeURIComponent(DATE_PT);
    if (m.onePage) {
      const out1 = path.join(OUT, m.file);
      await render(page, BASE + 'manuais/print.html?part=body&' + q, out1, {});
      const n1 = Number((execFileSync('pdfinfo', [out1]).toString().match(/Pages:\s+(\d+)/) || [])[1] || 0);
      if (n1 !== 1) console.warn('Atenção: o guia de uma página tem ' + n1 + ' páginas.');
      console.log('OK', m.file, '—', n1, 'página(s)');
      continue;
    }
    const cover = path.join(tmp, kind + '-capa.pdf');
    const body1 = path.join(tmp, kind + '-1.pdf');
    const body2 = path.join(tmp, kind + '-2.pdf');
    await render(page, BASE + 'manuais/print.html?part=cover&' + q, cover, { margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    const pdfOpts = { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: footer(m.title) };
    await render(page, BASE + 'manuais/print.html?part=body&' + q, body1, pdfOpts);
    const { pages } = chapterPages(body1, m);
    const missing = m.chapters.filter(c => !pages[c.id]).map(c => c.n);
    if (missing.length) console.warn('Capítulos sem página encontrada:', missing.join(', '));
    await render(page, BASE + 'manuais/print.html?part=body&' + q + '&pages=' + encodeURIComponent(JSON.stringify(pages)), body2, pdfOpts);
    const check = chapterPages(body2, m);
    if (JSON.stringify(check.pages) !== JSON.stringify(pages)) console.warn('Atenção: a paginação mudou entre passagens.');
    const out = path.join(OUT, m.file);
    execFileSync('pdfunite', [cover, body2, out]);
    console.log('OK', m.file, '—', check.total + 1, 'páginas');
  }
  await browser.close();
}
main().catch(e => { console.error(e); process.exit(1); });
