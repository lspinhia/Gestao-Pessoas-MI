// Gestão de Pessoas MI — Edge Function «notificar» (v2.18.0)
//
// Envia por e-mail os avisos dos pedidos de ausência:
//   - «novo»: um pedido novo, a quem o pode aprovar (Administradores, Coordenador da área, Gestor da enfermaria);
//   - «decisao»: a aprovação ou recusa, a quem fez o pedido.
// Só envia se um Administrador tiver ligado «Notificações por e-mail» em Definições › Cloud e Cópias de Segurança.
// Cada aviso é enviado uma única vez (a base de dados regista-o).
//
// Pedido (POST, com a sessão de quem usa a app):  { "absenceId": "...", "event": "novo" | "decisao" }
// Resposta: { ok: true, sent: n } ou { ok: true, skipped: "motivo" } ou { ok: false, error: "..." }
//
// Segredos a definir no Supabase (Edge Functions › Secrets):
//   SMTP_USER  — o endereço Gmail usado para enviar (o mesmo do SMTP do Supabase Auth)
//   SMTP_PASS  — a «palavra-passe de aplicação» desse Gmail (16 letras, sem espaços)
//   (opcionais) SMTP_HOST (smtp.gmail.com), SMTP_PORT (465), SMTP_FROM_NAME, APP_URL
// O Supabase bloqueia as portas 25 e 587; por isso usa-se a porta 465 (SSL).

import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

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

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function fmtDate(iso: unknown): string {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}

const PERIOD: Record<string, string> = { full: 'dia inteiro', morning: 'manhã', afternoon: 'tarde' };

type Payload = {
  skip?: string; to?: { email: string; name: string }[]; member?: string; sector?: string; reason?: string;
  start?: string; end?: string; period?: string; status?: string; decisionNote?: string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false, error: 'Método não suportado.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = secretKey();
  const anonKey = publicKey(req);
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!serviceKey || !anonKey) return reply({ ok: false, error: 'Chaves do projecto indisponíveis na função.' }, 500);
  if (!token) return reply({ ok: false, error: 'Sessão em falta.' }, 401);

  let body: { absenceId?: string; event?: string } = {};
  try { body = await req.json(); } catch { /* corpo vazio */ }
  const event = body.event === 'decisao' ? 'decisao' : body.event === 'novo' ? 'novo' : '';
  if (!body.absenceId || !event) return reply({ ok: false, error: 'Pedido incompleto.' }, 400);

  // 1. Quem chama tem de ter sessão válida e de poder ver o pedido (as regras RLS aplicam-se).
  const db = createClient(url, anonKey, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: who, error: whoErr } = await db.auth.getUser(token);
  if (whoErr || !who?.user) return reply({ ok: false, error: 'Sessão inválida.' }, 401);
  const { data: seen, error: seenErr } = await db.from('absences').select('id').eq('id', body.absenceId).maybeSingle();
  if (seenErr) return reply({ ok: false, error: 'Não foi possível ler o pedido: ' + seenErr.message }, 500);
  if (!seen) return reply({ ok: false, error: 'Pedido não encontrado.' }, 404);

  // 2. Destinatários e dados (a base de dados decide; recusa repetições e pedidos antigos).
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await admin.rpc('absence_notification_payload', { p_absence: body.absenceId, p_event: event });
  if (error) return reply({ ok: false, error: 'Falha a preparar o aviso: ' + error.message }, 500);
  const p = (data || {}) as Payload;
  if (p.skip) return reply({ ok: true, skipped: p.skip });
  const to = (p.to || []).filter((r) => r && r.email);
  if (!to.length) return reply({ ok: true, skipped: 'sem destinatários' });

  // 3. Enviar.
  const user = Deno.env.get('SMTP_USER') || '';
  const pass = Deno.env.get('SMTP_PASS') || '';
  if (!user || !pass) return reply({ ok: false, error: 'Faltam os segredos SMTP_USER e SMTP_PASS da função.' }, 500);
  const port = Number(Deno.env.get('SMTP_PORT') || 465);
  const transport = nodemailer.createTransport({
    host: Deno.env.get('SMTP_HOST') || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: { user, pass }
  });
  const fromName = Deno.env.get('SMTP_FROM_NAME') || 'Gestão de Pessoas MI';
  const appUrl = Deno.env.get('APP_URL') || 'https://lspinhia.github.io/Gestao-Pessoas-MI/';

  const dates = p.start === p.end ? fmtDate(p.start) : `${fmtDate(p.start)} a ${fmtDate(p.end)}`;
  const period = p.period && p.period !== 'full' ? ` (${PERIOD[p.period] || p.period})` : '';
  let subject: string;
  let lines: string[];
  if (event === 'novo') {
    subject = `Novo pedido de ausência: ${p.member} (${dates})`;
    lines = [
      `<p><strong>${esc(p.member)}</strong> (${esc(p.sector)}) pediu uma ausência:</p>`,
      `<p>${esc(p.reason)} — ${esc(dates)}${esc(period)}</p>`,
      `<p>Para aprovar ou recusar, abra a app em <strong>Aprovações</strong>.</p>`
    ];
  } else {
    const verdict = p.status === 'aprovada' ? 'aprovado' : 'recusado';
    subject = `O seu pedido de ausência foi ${verdict} (${dates})`;
    lines = [
      `<p>O seu pedido de <strong>${esc(p.reason)}</strong> de ${esc(dates)}${esc(period)} foi <strong>${verdict}</strong>.</p>`,
      p.decisionNote ? `<p>Nota: ${esc(p.decisionNote)}</p>` : '',
      `<p>Pode consultá-lo na app, em <strong>Os Meus Pedidos</strong>.</p>`
    ];
  }
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#0f172a;">${lines.join('')}` +
    `<p><a href="${esc(appUrl)}">Abrir a Gestão de Pessoas MI</a></p>` +
    `<p style="color:#64748b;font-size:12px;">Mensagem automática. Não responda a este e-mail.</p></div>`;
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  let sent = 0;
  const failures: string[] = [];
  for (const r of to) {
    try {
      await transport.sendMail({ from: { name: fromName, address: user }, to: r.email, subject, html, text });
      sent++;
    } catch (e) {
      failures.push(r.email + ': ' + String((e as Error)?.message || e));
    }
  }
  if (!sent && failures.length) return reply({ ok: false, error: 'Envio falhou: ' + failures[0] }, 502);
  return reply({ ok: true, sent, failed: failures.length });
});
