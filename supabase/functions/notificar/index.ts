// Gestão de Pessoas MI — Edge Function «notificar» (v3.0.3)
//
// Envia por e-mail os avisos dos pedidos de ausência e de férias:
//   - «novo»: um pedido novo, a quem o pode aprovar (Administradores, Coordenador da área, Gestor da enfermaria);
//   - «decisao»: a aprovação ou recusa, a quem fez o pedido;
//   - «pedido» e «decisao_pedido»: pedido para cancelar ou alterar uma ausência já aprovada, e a respetiva decisão;
//   - «dias» e «decisao_dias»: dias de férias do ano preenchidos pela própria pessoa (Administradores e Coordenador da
//     área) e a respetiva validação. Nestes dois, «absenceId» é o identificador do registo dos dias de férias.
// Só envia se um Administrador tiver ligado «Notificações por e-mail» em Definições › Cloud e Cópias de Segurança.
// Cada aviso é enviado uma única vez (a base de dados regista-o). (v3.0.3) Se o envio falhar, tenta mais duas vezes; se
// ainda assim ninguém o receber, retira esse registo e responde com erro, para que a app possa pedir o envio de novo.
//
// Pedido (POST, com a sessão de quem usa a app):  { "absenceId": "...", "event": "novo" | "decisao" | "pedido" | "decisao_pedido" | "dias" | "decisao_dias" }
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
  start?: string; end?: string; period?: string; status?: string; decisionNote?: string; note?: string;
  changeType?: string; changeStart?: string; changeEnd?: string; changePeriod?: string; changeResult?: string;
  year?: number; days?: number; carried?: number | null;
};

const EVENTS = ['novo', 'decisao', 'pedido', 'decisao_pedido', 'dias', 'decisao_dias'];

function range(start?: string, end?: string, period?: string): string {
  return (start === end ? fmtDate(start) : `${fmtDate(start)} a ${fmtDate(end)}`) +
    (period && period !== 'full' ? ` (${PERIOD[period] || period})` : '');
}

// Assunto e texto de cada aviso.
function message(event: string, p: Payload): { subject: string; lines: string[] } {
  const dates = range(p.start, p.end, p.period);
  const who = `<strong>${esc(p.member)}</strong> (${esc(p.sector)})`;
  const note = (label: string, v?: string) => (v ? `<p>${label}: ${esc(v)}</p>` : '');
  const open = '<p>Para decidir, abra a app em <strong>Aprovações</strong>.</p>';
  const mine = '<p>Pode consultá-lo na app, em <strong>Os Meus Pedidos</strong>.</p>';
  const num = (v: unknown) => String(v ?? 0).replace('.', ',');
  const days = `${num(p.days)} dias do ano` + (p.carried != null ? ` e ${num(p.carried)} de anos anteriores` : '');
  switch (event) {
    case 'novo':
      return { subject: `Novo pedido de ausência: ${p.member} (${dates})`, lines: [
        `<p>${who} pediu uma ausência:</p>`, `<p>${esc(p.reason)} — ${esc(dates)}</p>`, open] };
    case 'pedido': {
      const wants = p.changeType === 'cancelar' ? 'cancelar' : 'alterar';
      return { subject: `Pedido para ${wants} uma ausência aprovada: ${p.member} (${dates})`, lines: [
        `<p>${who} pediu para ${wants} uma ausência já aprovada:</p>`, `<p>${esc(p.reason)} — ${esc(dates)}</p>`,
        wants === 'alterar' ? `<p>Novas datas pedidas: <strong>${esc(range(p.changeStart, p.changeEnd, p.changePeriod))}</strong></p>` : '',
        note('Motivo', p.note), open] };
    }
    case 'decisao_pedido': {
      const [what, result] = String(p.changeResult || '').split('_');
      const label = what === 'cancelar' ? 'cancelamento' : 'alteração';
      const text = result !== 'aceite' ? `A ausência mantém-se como foi aprovada: ${esc(dates)}.`
        : what === 'cancelar' ? `A ausência de ${esc(dates)} foi cancelada.` : `A ausência passa a ser de ${esc(dates)}.`;
      return { subject: `O seu pedido de ${label} foi ${result === 'aceite' ? 'aceite' : 'recusado'} (${dates})`, lines: [
        `<p>O seu pedido de ${label} (${esc(p.reason)}) foi <strong>${result === 'aceite' ? 'aceite' : 'recusado'}</strong>. ${text}</p>`,
        note('Nota', p.decisionNote), mine] };
    }
    case 'dias':
      return { subject: `Dias de férias de ${p.year} por validar: ${p.member}`, lines: [
        `<p>${who} preencheu os seus dias de férias de ${esc(p.year)}:</p>`, `<p>${esc(days)}</p>`, note('Nota', p.note),
        '<p>Para validar ou recusar, abra a app em <strong>Aprovações</strong>.</p>'] };
    case 'decisao_dias': {
      const ok = !p.decisionNote;
      return { subject: `Os seus dias de férias de ${p.year} ${ok ? 'foram validados' : 'não foram validados'}`, lines: [
        ok ? `<p>Os seus dias de férias de ${esc(p.year)} foram <strong>validados</strong>: ${esc(days)}.</p>`
           : `<p>Os dias de férias de ${esc(p.year)} que preencheu <strong>não foram validados</strong>.</p>`,
        ok ? '' : note('Nota', p.decisionNote), mine.replace('consultá-lo', 'consultá-los')] };
    }
    default: {
      const verdict = p.status === 'aprovada' ? 'aprovado' : 'recusado';
      return { subject: `O seu pedido de ausência foi ${verdict} (${dates})`, lines: [
        `<p>O seu pedido de <strong>${esc(p.reason)}</strong> de ${esc(dates)} foi <strong>${verdict}</strong>.</p>`,
        note('Nota', p.decisionNote), mine] };
    }
  }
}

const RETRY_WAIT = [3000, 10000]; // espera antes da 2.ª e da 3.ª tentativa
const MAX_TIME = 60000; // a função tem de responder antes do limite do Supabase

// Recusa definitiva (palavra-passe errada, endereço inexistente): repetir logo a seguir não adianta.
function isPermanent(e: unknown): boolean {
  const err = e as { code?: string; responseCode?: number };
  return err?.code === 'EAUTH' || (err?.responseCode ?? 0) >= 500;
}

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
  const event = EVENTS.includes(body.event || '') ? body.event! : '';
  if (!body.absenceId || !event) return reply({ ok: false, error: 'Pedido incompleto.' }, 400);

  // 1. Quem chama tem de ter sessão válida e de poder ver o pedido (as regras RLS aplicam-se).
  const db = createClient(url, anonKey, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: who, error: whoErr } = await db.auth.getUser(token);
  if (whoErr || !who?.user) return reply({ ok: false, error: 'Sessão inválida.' }, 401);
  const { data: seen, error: seenErr } = await db.from(event.endsWith('dias') ? 'vacation_entitlements' : 'absences').select('id').eq('id', body.absenceId).maybeSingle();
  if (seenErr) return reply({ ok: false, error: 'Não foi possível ler o pedido: ' + seenErr.message }, 500);
  if (!seen) return reply({ ok: false, error: 'Pedido não encontrado.' }, 404);

  const user = Deno.env.get('SMTP_USER') || '';
  const pass = Deno.env.get('SMTP_PASS') || '';
  if (!user || !pass) return reply({ ok: false, error: 'Faltam os segredos SMTP_USER e SMTP_PASS da função.' }, 500);

  // 2. Destinatários e dados (a base de dados decide; recusa repetições e pedidos antigos).
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await admin.rpc('absence_notification_payload', { p_absence: body.absenceId, p_event: event });
  if (error) return reply({ ok: false, error: 'Falha a preparar o aviso: ' + error.message }, 500);
  const p = (data || {}) as Payload;
  if (p.skip) return reply({ ok: true, skipped: p.skip });
  const to = (p.to || []).filter((r) => r && r.email);
  if (!to.length) return reply({ ok: true, skipped: 'sem destinatários' });

  // 3. Enviar.
  const port = Number(Deno.env.get('SMTP_PORT') || 465);
  const transport = nodemailer.createTransport({
    host: Deno.env.get('SMTP_HOST') || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });
  const fromName = Deno.env.get('SMTP_FROM_NAME') || 'Gestão de Pessoas MI';
  const appUrl = Deno.env.get('APP_URL') || 'https://lspinhia.github.io/Gestao-Pessoas-MI/';

  const { subject, lines } = message(event, p);
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#0f172a;">${lines.join('')}` +
    `<p><a href="${esc(appUrl)}">Abrir a Gestão de Pessoas MI</a></p>` +
    `<p style="color:#64748b;font-size:12px;">Mensagem automática. Não responda a este e-mail.</p></div>`;
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  let sent = 0;
  let pending = to;
  const failures: string[] = [];
  const started = Date.now();
  for (let round = 0; pending.length && round <= RETRY_WAIT.length; round++) {
    if (round) {
      if (Date.now() - started > MAX_TIME) break;
      await new Promise((done) => setTimeout(done, RETRY_WAIT[round - 1]));
    }
    const again: typeof to = [];
    for (const r of pending) {
      if (Date.now() - started > MAX_TIME) { again.push(r); continue; }
      try {
        await transport.sendMail({ from: { name: fromName, address: user }, to: r.email, subject, html, text });
        sent++;
      } catch (e) {
        failures.push(String((e as Error)?.message || e));
        if (!isPermanent(e)) again.push(r);
      }
    }
    pending = again;
  }
  if (!sent) {
    // Ninguém recebeu: o aviso deixa de contar como enviado.
    const { data: mark } = await admin.from('absence_notifications').select('stamp')
      .eq('absence_id', body.absenceId).eq('event', event).order('sent_at', { ascending: false }).limit(1).maybeSingle();
    if (mark) {
      const { error: undoErr } = await admin.from('absence_notifications').delete()
        .eq('absence_id', body.absenceId).eq('event', event).eq('stamp', mark.stamp);
      if (undoErr) console.error('O aviso ficou registado como enviado: ' + undoErr.message);
    }
    return reply({ ok: false, error: 'Envio falhou: ' + (failures[0] || 'sem resposta do servidor de e-mail') }, 502);
  }
  return reply({ ok: true, sent, failed: to.length - sent });
});
