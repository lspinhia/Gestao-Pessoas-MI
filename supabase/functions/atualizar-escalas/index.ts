// @ts-nocheck
// Gestão de Pessoas MI — Edge Function «atualizar-escalas» (v2.28.0)
//
// Relê as folhas do Google ligadas às escalas da Urgência Interna e aplica à app só o que nelas mudou.
// A app chama-a quando alguém com o separador «Escalas» a abre, ou carrega em «Atualizar agora».
// Quem chama nunca envia o conteúdo da escala: é esta função que o vai buscar à folha.
// Cada folha é lida, no máximo, de 5 em 5 minutos (a base de dados controla-o).
//
// Pedido (POST, com a sessão de quem usa a app):  { "force": true | false }
// Resposta: { ok: true, checked: n, changed: n, failed: n } ou { ok: false, error: "..." }
// Não precisa de segredos além dos que o Supabase já fornece.

import { createClient } from 'npm:@supabase/supabase-js@2';
import ExcelJS from 'npm:exceljs@4.4.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function publicKey(req: Request): string {
  const fromReq = req.headers.get('apikey') || '';
  if (fromReq && !fromReq.startsWith('sb_secret_')) return fromReq;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}');
    if (keys && typeof keys.default === 'string' && keys.default) return keys.default;
  } catch { /* usar a chave antiga */ }
  return Deno.env.get('SUPABASE_ANON_KEY') || '';
}

function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    if (keys && typeof keys.default === 'string' && keys.default) return keys.default;
    const first = Object.values(keys || {}).find((v) => typeof v === 'string' && v);
    if (first) return first as string;
  } catch { /* usar a chave antiga */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}

const MAX_BYTES = 5 * 1024 * 1024;
const D = {
  MONTH_NAMES: ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],
  pad2: (n) => String(n).padStart(2, '0')
};

// Leitura da folha: cópia exata do bloco com as mesmas marcas em js/duty.js.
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

async function download(url) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  } catch {
    throw new Error('O Google não respondeu.');
  }
  if (!res.ok || /text\/html/i.test(res.headers.get('content-type') || '')) {
    await res.body?.cancel();
    throw new Error('A folha deixou de estar acessível: confirme que está partilhada com «Qualquer pessoa com o link».');
  }
  const data = await res.arrayBuffer();
  if (data.byteLength > MAX_BYTES) throw new Error('A folha é demasiado grande.');
  return data;
}

// Turnos do mês pedido. Se o ficheiro tiver vários separadores, serve o desse mês.
async function readSheet(url, month) {
  const wb = new ExcelJS.Workbook();
  const data = await download(url);
  try {
    await wb.xlsx.load(data);
  } catch {
    throw new Error('Não foi possível abrir a folha.');
  }
  let problem = '';
  for (const ws of wb.worksheets) {
    try {
      const found = parseSheet(ws);
      if (!found) continue;
      if (found.year + '-' + D.pad2(found.month) === month.slice(0, 7)) return found.rows;
      problem = problem || 'A folha é agora de outro mês.';
    } catch (e) {
      problem = problem || String(e?.message || e);
    }
  }
  throw new Error(problem || 'Não reconheço a escala: faltam as colunas «Dia» e «Noite».');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false, error: 'Método não suportado.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = secretKey();
  const anonKey = publicKey(req);
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!serviceKey || !anonKey) return reply({ ok: false, error: 'Chaves do projeto indisponíveis na função.' }, 500);
  if (!token) return reply({ ok: false, error: 'Sessão em falta.' }, 401);
  let body = {};
  try { body = await req.json(); } catch { /* corpo vazio */ }

  // 1. Quem chama tem de ter sessão válida e acesso às escalas.
  const options = { auth: { autoRefreshToken: false, persistSession: false } };
  const db = createClient(url, anonKey, { ...options, global: { headers: { Authorization: 'Bearer ' + token } } });
  const { data: allowed, error: allowedErr } = await db.rpc('can_refresh_duty');
  if (allowedErr) return reply({ ok: false, error: 'Não foi possível confirmar o acesso: ' + allowedErr.message }, 500);
  if (allowed !== true) return reply({ ok: false, error: 'Sem acesso às escalas.' }, 403);

  // 2. Folhas por ler; cada uma é tratada à parte: uma falha não impede as outras.
  const admin = createClient(url, serviceKey, options);
  const { data: links, error } = await admin.rpc('claim_duty_links', { p_force: body?.force === true });
  if (error) return reply({ ok: false, error: 'Não foi possível ler as ligações: ' + error.message }, 500);
  let changed = 0;
  let failed = 0;
  await Promise.all((links || []).map(async (link) => {
    let rows = [];
    let problem = null;
    try {
      rows = (await readSheet(link.url, link.month)).map((x) => ({ shift_date: x.date, shift: x.shift, slot: x.slot, person_name: x.personName }));
    } catch (e) {
      problem = String(e?.message || e);
    }
    const res = await admin.rpc('apply_duty_sheet', { p_link: link.id, p_rows: rows, p_error: problem });
    if (res.error) console.error(link.unit, link.month, res.error.message);
    if (res.error || res.data < 0) failed++;
    else changed += res.data;
  }));
  return reply({ ok: true, checked: (links || []).length, changed, failed });
});
