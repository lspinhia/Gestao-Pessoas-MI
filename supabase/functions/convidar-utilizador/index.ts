// Gestão de Pessoas MI — Edge Function «convidar-utilizador» (v2.9.0; revista em v2.18.0)
//
// Envia o convite por e-mail a uma pessoa já registada na tabela members e liga a nova conta
// a essa ficha (members.user_id). Só um Administrador ativo pode convidar.
// A chave secreta do projecto existe apenas aqui, no servidor do Supabase;
// nunca vai para a app, que é pública.
//
// Pedido (POST, com a sessão do Administrador):
//   { "memberId": "...", "resend": false, "redirectTo": "https://..." }
//   resend = true volta a enviar o convite a quem ainda não o aceitou (a conta pendente é recriada).
// Resposta: { ok: true, status: "invited" | "linked", userId } ou { ok: false, error: "..." }

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

// Só aceita reencaminhar para a versão Web pública da app (evita links de convite para outros sítios).
// Para testes locais só se aceita «http://localhost:<porta>» ou «http://localhost/» (v2.18.0: «http://localhost.exemplo.com»
// deixou de ser aceite).
const ALLOWED_REDIRECT_PREFIXES = ['https://lspinhia.github.io/Gestao-Pessoas-MI/', 'http://localhost:', 'http://localhost/'];

// Chave pública do projecto (a mesma que a app usa): enviada pela app no cabeçalho «apikey».
function publicKey(req: Request): string {
  const fromReq = req.headers.get('apikey') || '';
  if (fromReq && !fromReq.startsWith('sb_secret_')) return fromReq;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}');
    if (keys && typeof keys.default === 'string' && keys.default) return keys.default;
  } catch { /* usar a chave antiga */ }
  return Deno.env.get('SUPABASE_ANON_KEY') || '';
}

// Chave secreta do projecto: a nova (SUPABASE_SECRET_KEYS) ou, na falta dela, a antiga (SUPABASE_SERVICE_ROLE_KEY).
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    if (keys && typeof keys.default === 'string' && keys.default) return keys.default;
    const first = Object.values(keys || {}).find((v) => typeof v === 'string' && v);
    if (first) return first as string;
  } catch { /* usar a chave antiga */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false, error: 'Método não suportado.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = secretKey();
  const anonKey = publicKey(req);
  if (!serviceKey || !anonKey) return reply({ ok: false, error: 'Chaves do projecto indisponíveis na função.' }, 500);
  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return reply({ ok: false, error: 'Sessão em falta.' }, 401);

  // As leituras e escritas na tabela members são feitas COM A SESSÃO de quem convida, pelo que as regras
  // de segurança (RLS) da base de dados se aplicam. A chave secreta só é usada para a conta (Auth).
  const db = createClient(url, anonKey, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  // 1. Quem está a pedir?
  const { data: who, error: whoErr } = await db.auth.getUser(token);
  if (whoErr || !who?.user) return reply({ ok: false, error: 'Sessão inválida. Volte a entrar.' }, 401);

  const { data: caller, error: callerErr } = await db.from('members')
    .select('id, role, active').eq('user_id', who.user.id).maybeSingle();
  if (callerErr) return reply({ ok: false, error: 'Não foi possível confirmar o seu perfil: ' + callerErr.message }, 500);
  if (!caller || caller.active !== true || caller.role !== 'administrador') {
    return reply({ ok: false, error: 'Apenas os Administradores podem enviar convites (a sua conta não está ligada a uma ficha de Administrador ativa).' }, 403);
  }

  // 2. Para quem é o convite?
  let body: { memberId?: string; resend?: boolean; redirectTo?: string } = {};
  try { body = await req.json(); } catch { /* corpo vazio */ }
  if (!body.memberId) return reply({ ok: false, error: 'Pessoa não indicada.' }, 400);

  const { data: target, error: targetErr } = await db.from('members')
    .select('id, name, email, role, active, user_id, invited_at').eq('id', body.memberId).maybeSingle();
  if (targetErr) return reply({ ok: false, error: 'Não foi possível ler a ficha: ' + targetErr.message }, 500);
  if (!target) return reply({ ok: false, error: 'Pessoa não encontrada.' }, 404);
  if (!target.active || target.role === 'sem_acesso') {
    return reply({ ok: false, error: 'A pessoa está inativa ou com o perfil «Sem acesso».' }, 400);
  }
  const email = String(target.email || '').trim().toLowerCase();
  if (!email) return reply({ ok: false, error: 'A ficha não tem e-mail.' }, 400);
  if (target.user_id) {
    if (!body.resend || !target.invited_at) return reply({ ok: false, error: 'Esta pessoa já tem conta ligada.' }, 409);
    // Reenvio: só se a conta ainda não foi usada (convite por aceitar).
    const { data: pend } = await admin.auth.admin.getUserById(target.user_id);
    if (pend?.user?.last_sign_in_at) {
      await db.from('members').update({ invited_at: null }).eq('id', target.id);
      return reply({ ok: false, error: 'Esta pessoa já aceitou o convite e entrou na app.' }, 409);
    }
    await db.from('members').update({ user_id: null, invited_at: null }).eq('id', target.id);
    if (pend?.user) await admin.auth.admin.deleteUser(target.user_id);
  }

  const redirectTo = ALLOWED_REDIRECT_PREFIXES.some((p) => String(body.redirectTo || '').startsWith(p))
    ? body.redirectTo
    : ALLOWED_REDIRECT_PREFIXES[0];

  // 3. Enviar o convite (cria a conta em auth.users e envia o e-mail pelo SMTP configurado).
  const sendInvite = () => admin.auth.admin.inviteUserByEmail(email, { redirectTo, data: { name: target.name } });
  let { data: inv, error: invErr } = await sendInvite();

  let userId = inv?.user?.id || null;
  let status = 'invited';
  if (invErr) {
    const msg = String(invErr.message || '').toLowerCase();
    if (msg.includes('already been registered') || msg.includes('already registered') || (invErr as { code?: string }).code === 'email_exists') {
      // A conta já existia (por exemplo, criada com «Criar Conta») mas ainda não estava ligada: liga-a.
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const existing = list?.users?.find((u) => String(u.email || '').toLowerCase() === email);
      if (!existing) return reply({ ok: false, error: 'Já existe uma conta com este e-mail, mas não foi possível encontrá-la.' }, 409);
      if (existing.email_confirmed_at) {
        userId = existing.id;
        status = 'linked';
      } else {
        // v2.18.0: uma conta cujo e-mail nunca foi confirmado não prova que pertence a esta pessoa (qualquer um
        // pode usar «Criar Conta» com o e-mail de outro). Não se liga: apaga-se, se não estiver ligada a outra
        // ficha, e envia-se o convite, que só funciona a partir da caixa de correio verdadeira.
        const { data: owner } = await db.from('members').select('id').eq('user_id', existing.id).maybeSingle();
        if (owner) return reply({ ok: false, error: 'Já existe uma conta não confirmada com este e-mail, ligada a outra ficha.' }, 409);
        await admin.auth.admin.deleteUser(existing.id);
        ({ data: inv, error: invErr } = await sendInvite());
        if (invErr) return reply({ ok: false, error: 'Não foi possível enviar o convite: ' + invErr.message }, 400);
        userId = inv?.user?.id || null;
      }
    } else if (msg.includes('rate limit')) {
      return reply({ ok: false, error: 'Limite de envio de e-mails atingido. Tente daqui a uma hora.' }, 429);
    } else {
      return reply({ ok: false, error: 'Não foi possível enviar o convite: ' + invErr.message + (invErr.status ? ' (' + invErr.status + ')' : '') }, 400);
    }
  }

  // 4. Ligar a conta à ficha e registar a data do convite.
  const patch: Record<string, unknown> = { user_id: userId };
  patch.invited_at = status === 'invited' ? new Date().toISOString() : null;
  const { error: upErr } = await db.from('members').update(patch).eq('id', target.id).is('user_id', null);
  if (upErr) return reply({ ok: false, error: 'Convite enviado, mas falhou a ligação à ficha: ' + upErr.message }, 500);

  // O registo de auditoria é escrito pela app, com a sessão do Administrador.
  return reply({ ok: true, status, userId });
});
