(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  var client = null;
  var activeConfig = null;
  var realtimeChannel = null;
  var signalChannel = null;
  var recoveryHandler = null;
  var recoveryPending = false;
  var recoveryKind = 'recovery'; // 'recovery' (repor palavra-passe) ou 'invite' (convite de um Administrador)

  // Deteta, antes de o cliente Supabase processar o URL, se a página foi aberta
  // a partir do link "definir nova palavra-passe" enviado por email.
  try {
    var initialHash = String((global.location && global.location.hash) || '');
    if (/(^|[#&])type=recovery(&|$)/.test(initialHash)) {
      recoveryPending = true;
    } else if (/(^|[#&])type=invite(&|$)/.test(initialHash)) {
      recoveryPending = true;
      recoveryKind = 'invite';
    }
  } catch (e) { /* ignorar */ }

  function loadSavedConfig() {
    try {
      var raw = global.localStorage.getItem(App.CONFIG.CLOUD_CFG_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.url && parsed.anonKey) {
          return parsed;
        }
      }
    } catch (e) {
      // Ignorar erro de localStorage
    }
    if (App.CONFIG.DEFAULT_SUPABASE.url && App.CONFIG.DEFAULT_SUPABASE.anonKey) {
      return App.CONFIG.DEFAULT_SUPABASE;
    }
    return null;
  }

  function saveConfig(url, anonKey) {
    var clean = { url: (url || '').trim(), anonKey: (anonKey || '').trim() };
    try {
      if (!clean.url || !clean.anonKey) {
        global.localStorage.removeItem(App.CONFIG.CLOUD_CFG_KEY);
      } else {
        global.localStorage.setItem(App.CONFIG.CLOUD_CFG_KEY, JSON.stringify(clean));
      }
    } catch (e) {
      // Ignorar erro de localStorage
    }
    client = null;
    activeConfig = null;
    return initClient();
  }

  function initClient() {
    var cfg = loadSavedConfig();
    if (!cfg || !cfg.url || !cfg.anonKey) {
      client = null;
      activeConfig = null;
      return null;
    }
    if (!global.supabase || typeof global.supabase.createClient !== 'function') {
      return null;
    }
    if (client && activeConfig && activeConfig.url === cfg.url && activeConfig.anonKey === cfg.anonKey) {
      return client;
    }
    activeConfig = cfg;
    client = global.supabase.createClient(cfg.url, cfg.anonKey);
    try {
      client.auth.onAuthStateChange(function (event) {
        if (event === 'PASSWORD_RECOVERY') {
          recoveryPending = true;
          if (typeof recoveryHandler === 'function') {
            setTimeout(function () { recoveryHandler(); }, 0);
          }
        }
      });
    } catch (e) { /* ignorar */ }
    return client;
  }

  function isConfigured() {
    return !!loadSavedConfig();
  }

  function isSdkAvailable() {
    return !!(global.supabase && typeof global.supabase.createClient === 'function');
  }

  function getClient() {
    return client || initClient();
  }

  function mapMemberFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      userId: row.user_id || null,
      invitedAt: row.invited_at || null,
      teamMember: row.team_member !== false,
      jobTitle: row.job_title || '',
      accessScopes: Array.isArray(row.access_scopes) ? row.access_scopes.slice() : [],
      title: row.title || '',
      name: row.name,
      email: row.email || '',
      sector: row.sector,
      category: row.category,
      specialty: row.specialty || App.CONFIG.DEFAULT_SPECIALTY,
      mecanografico: row.mecanografico || '',
      omNumber: row.om_number || '',
      medicalSchool: row.medical_school || '',
      studentNumber: row.student_number || '',
      curricularYear: row.curricular_year || '',
      role: row.role,
      vacationQuota: Number(row.vacation_quota != null ? row.vacation_quota : 22),
      stayStartDate: row.stay_start_date || null,
      stayEndDate: row.stay_end_date || null,
      internYear: row.intern_year || '',
      internStartDate: row.intern_start_date || null,
      tutorId: row.tutor_id || null,
      originService: row.origin_service || '',
      trainingNotes: row.training_notes || '',
      active: row.active !== false
    };
  }

  function mapMemberToDb(m) {
    return {
      id: m.id,
      user_id: m.userId || null,
      title: m.title != null ? String(m.title).trim() : '',
      name: m.name,
      email: (m.email || '').trim().toLowerCase() || null,
      sector: m.sector,
      category: m.category,
      specialty: m.specialty || App.CONFIG.DEFAULT_SPECIALTY,
      mecanografico: m.mecanografico || '',
      om_number: m.omNumber || '',
      medical_school: m.medicalSchool || '',
      student_number: m.studentNumber || '',
      curricular_year: m.curricularYear || '',
      role: m.role,
      vacation_quota: Number(m.vacationQuota != null ? m.vacationQuota : 22),
      stay_start_date: m.stayStartDate || null,
      stay_end_date: m.stayEndDate || null,
      intern_year: m.internYear || '',
      intern_start_date: m.internStartDate || null,
      tutor_id: m.tutorId || null,
      origin_service: m.originService || '',
      training_notes: m.trainingNotes || '',
      team_member: m.teamMember !== false,
      job_title: m.teamMember === false ? String(m.jobTitle || '').trim() : '',
      access_scopes: Array.isArray(m.accessScopes) ? m.accessScopes.slice() : [],
      active: m.active !== false
    };
  }

  function mapRotationFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      memberId: row.member_id,
      title: row.title,
      location: row.location || '',
      rotationType: row.rotation_type || 'externo',
      startDate: row.start_date,
      endDate: row.end_date,
      absenceId: row.absence_id || null,
      notes: row.notes || ''
    };
  }

  function mapRotationToDb(r) {
    return {
      id: r.id,
      member_id: r.memberId,
      title: r.title,
      location: r.location || '',
      rotation_type: r.rotationType || 'externo',
      start_date: r.startDate,
      end_date: r.endDate,
      absence_id: r.absenceId || null,
      notes: r.notes || ''
    };
  }

  function mapEvaluationFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      memberId: row.member_id,
      evaluationType: row.evaluation_type,
      residencyYear: row.residency_year || '',
      rotationId: row.rotation_id || null,
      subject: row.subject || '',
      evaluationDate: row.evaluation_date,
      juryMember1: row.jury_member_1 || '',
      juryMember2: row.jury_member_2 || '',
      juryMember3: row.jury_member_3 || '',
      score: row.score != null ? Number(row.score) : null,
      notes: row.notes || ''
    };
  }

  function mapEvaluationToDb(ev) {
    return {
      id: ev.id,
      member_id: ev.memberId,
      evaluation_type: ev.evaluationType,
      residency_year: ev.residencyYear || '',
      rotation_id: ev.rotationId || null,
      subject: ev.subject || '',
      evaluation_date: ev.evaluationDate,
      jury_member_1: ev.juryMember1 || '',
      jury_member_2: ev.juryMember2 || '',
      jury_member_3: ev.juryMember3 || '',
      score: (ev.score !== null && ev.score !== undefined && ev.score !== '') ? Number(ev.score) : null,
      notes: ev.notes || ''
    };
  }

  function mapStudentEvaluationFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      memberId: row.member_id,
      subject: row.subject || '',
      evaluationDate: row.evaluation_date,
      juryMember1: row.jury_member_1 || '',
      juryMember2: row.jury_member_2 || '',
      juryMember3: row.jury_member_3 || '',
      score: row.score != null ? Number(row.score) : null,
      notes: row.notes || ''
    };
  }

  function mapStudentEvaluationToDb(ev) {
    return {
      id: ev.id,
      member_id: ev.memberId,
      subject: ev.subject || '',
      evaluation_date: ev.evaluationDate,
      jury_member_1: ev.juryMember1 || '',
      jury_member_2: ev.juryMember2 || '',
      jury_member_3: ev.juryMember3 || '',
      score: (ev.score !== null && ev.score !== undefined && ev.score !== '') ? Number(ev.score) : null,
      notes: ev.notes || ''
    };
  }

  function mapAbsenceFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      memberId: row.member_id,
      startDate: row.start_date,
      endDate: row.end_date,
      period: row.period || 'full',
      reason: row.reason,
      status: row.status || 'pendente',
      notes: row.notes || '',
      decisionNote: row.decision_note || '',
      decidedAt: row.decided_at || null,
      cancelledAt: row.cancelled_at || null,
      createdAt: row.created_at || null,
      // Pedido da própria pessoa para cancelar ou alterar esta ausência, já aprovada (v2.22.0).
      changeResult: row.change_result || null,
      change: row.change_type ? {
        type: row.change_type, start: row.change_start || null, end: row.change_end || null,
        period: row.change_period || null, note: row.change_note || '', at: row.change_at || null
      } : null
    };
  }

  function mapAbsenceToDb(a) {
    var c = a.change || {};
    return {
      id: a.id,
      member_id: a.memberId,
      start_date: a.startDate,
      end_date: a.endDate,
      period: a.period || 'full',
      reason: a.reason,
      status: a.status || 'pendente',
      notes: a.notes || '',
      decision_note: a.decisionNote || '',
      decided_at: a.decidedAt || null,
      cancelled_at: a.cancelledAt || null,
      change_result: a.changeResult || null,
      change_type: c.type || null,
      change_start: c.start || null,
      change_end: c.end || null,
      change_period: c.period || null,
      change_note: c.note || null,
      change_at: c.at || null
    };
  }

  // Escalas de urgência (v2.23.0)
  function dutyMapper(fields) {
    return {
      from: function (row) {
        var x = { id: row.id, revision: row.revision || 0, createdAt: row.created_at || null };
        Object.keys(fields).forEach(function (k) { x[k] = row[fields[k]] === undefined ? null : row[fields[k]]; });
        return x;
      },
      to: function (x) {
        var row = { id: x.id };
        Object.keys(fields).forEach(function (k) { row[fields[k]] = x[k] === undefined ? null : x[k]; });
        ['person_name', 'out_name', 'in_name', 'notes'].forEach(function (c) { if (c in row) row[c] = row[c] || ''; });
        if ('unconfirmed' in row) row.unconfirmed = !!row.unconfirmed;
        return row;
      }
    };
  }
  var DUTY = {
    shift: Object.assign({ table: 'duty_shifts' }, dutyMapper({ service: 'service', unit: 'unit', date: 'shift_date', shift: 'shift', slot: 'slot', memberId: 'member_id', personName: 'person_name', notes: 'notes', unconfirmed: 'unconfirmed' })),
    swap: Object.assign({ table: 'duty_swaps' }, dutyMapper({ service: 'service', unit: 'unit', date: 'shift_date', shift: 'shift', outMemberId: 'out_member_id', outName: 'out_name',
      inMemberId: 'in_member_id', inName: 'in_name', notes: 'notes' })),
    team: Object.assign({ table: 'duty_teams' }, dutyMapper({ memberId: 'member_id', team: 'team', startDate: 'start_date', endDate: 'end_date' }))
  };

  async function upsertDuty(kind, x) {
    var k = DUTY[kind];
    var res = await getClient().from(k.table).upsert(withRevision(k.to(x), x)).select().single();
    if (res.error && res.error.code === '23505') throw new Error('Esse lugar ou turno foi ocupado entretanto. Atualize a página e tente de novo.');
    if (res.error) throw saveError(res.error);
    return k.from(res.data);
  }

  async function deleteDuty(kind, id) {
    var res = await getClient().from(DUTY[kind].table).delete().eq('id', id).select('id');
    if (res.error) throw saveError(res.error);
    if (!res.data || !res.data.length) throw new Error('O registo não foi apagado (sem permissão ou já inexistente). Atualize a página e tente de novo.');
  }

  // Folhas do Google ligadas às escalas (v2.28.0): estado de cada ligação e turnos que as folhas alteraram.
  function mapDutyLinkFromDb(l) {
    return { id: l.id, unit: l.unit, month: String(l.month).slice(0, 7), url: l.url, readAt: l.read_at || null, error: l.error || '' };
  }

  function mapSheetChangeFromDb(c) {
    return { id: c.id, service: 'interna', unit: c.unit, date: c.shift_date, shift: c.shift, slot: c.slot, outMemberId: c.out_member_id, outName: c.out_name || '',
      inMemberId: c.in_member_id, inName: c.in_name || '', overrode: !!c.overrode, createdAt: c.created_at };
  }

  // Pede ao servidor que releia as folhas (Edge Function «atualizar-escalas»): { checked, changed, failed }.
  async function refreshDutySheets(force) {
    var res = await getClient().functions.invoke('atualizar-escalas', { body: { force: !!force } });
    var payload = res && res.data;
    if (res && res.error) {
      var ctx = res.error.context;
      if (ctx && typeof ctx.json === 'function') {
        try { payload = await ctx.json(); } catch (e) { /* ignorar */ }
      }
      if (ctx && ctx.status === 404) throw new Error('A atualização automática ainda não está instalada no Supabase (função «atualizar-escalas»).');
    }
    if (!payload || !payload.ok) throw new Error((payload && payload.error) || 'Não foi possível atualizar as escalas. Confirme que tem rede e tente de novo.');
    return payload;
  }

  async function confirmDutyName(name, memberId) {
    var res = await getClient().rpc('confirm_duty_name', { p_name: name, p_member: memberId || null });
    if (res.error) throw res.error;
    return res.data;
  }

  // Com «link» (endereço dado por App.Duty.sheetUrl), a escala passa a acompanhar essa folha.
  async function importDutyMonth(month, rows, unit, link) {
    var res = await getClient().rpc('import_duty_month', {
      p_month: month + '-01',
      p_unit: unit,
      p_link: link || null,
      p_rows: rows.map(function (x) { return { shift_date: x.date, shift: x.shift, slot: x.slot, member_id: x.memberId || null, person_name: x.personName }; })
    });
    if (res.error) throw res.error;
    return res.data;
  }

  // As trocas guardam a data de registo, que decide a ordem por que se aplicam.
  function dutyBackup(backup) {
    if (!backup.dutyShifts) return {};
    return {
      duty_shifts: backup.dutyShifts.map(DUTY.shift.to),
      duty_swaps: (backup.dutySwaps || []).map(function (x) { return Object.assign(DUTY.swap.to(x), { created_at: x.createdAt || null }); }),
      duty_teams: (backup.dutyTeams || []).map(DUTY.team.to),
      duty_rotation: backup.dutyRotation ? { start_date: backup.dutyRotation.startDate, pairs: backup.dutyRotation.pairs } : null
    };
  }

  // Dias de férias de uma pessoa num ano (v2.22.0).
  function numOrNull(v) {
    return v === null || v === undefined ? null : Number(v);
  }

  function mapVacationFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      memberId: row.member_id,
      year: Number(row.year),
      days: numOrNull(row.days),
      carried: numOrNull(row.carried),
      proposedDays: numOrNull(row.proposed_days),
      proposedCarried: numOrNull(row.proposed_carried),
      proposedNote: row.proposed_note || '',
      proposedAt: row.proposed_at || null,
      decisionNote: row.decision_note || '',
      decidedAt: row.decided_at || null
    };
  }

  function mapVacationToDb(v) {
    return {
      id: v.id,
      member_id: v.memberId,
      year: v.year,
      days: numOrNull(v.days),
      carried: numOrNull(v.carried),
      proposed_days: numOrNull(v.proposedDays),
      proposed_carried: numOrNull(v.proposedCarried),
      proposed_note: v.proposedNote || '',
      proposed_at: v.proposedAt || null,
      decision_note: v.decisionNote || '',
      decided_at: v.decidedAt || null
    };
  }

  function mapRuleFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      sector: row.sector,
      category: row.category,
      minPresent: Number(row.min_present || 0)
    };
  }

  function mapRuleToDb(r) {
    return {
      id: r.id,
      sector: r.sector,
      category: r.category,
      min_present: Number(r.minPresent || 0)
    };
  }

  function mapAuditFromDb(row) {
    return {
      id: row.id,
      createdAt: row.created_at,
      actorId: row.actor_id || null,
      actorName: row.actor_name || '',
      actorRole: row.actor_role || '',
      area: row.area || '',
      sector: row.sector || '',
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id || null,
      summary: row.summary || '',
      changes: Array.isArray(row.changes) ? row.changes : []
    };
  }

  async function getSession() {
    var sb = getClient();
    if (!sb) return null;
    var res = await sb.auth.getSession();
    // (v3.0.2) Sessão guardada, mas sem rede para a renovar: não é o mesmo que não haver sessão.
    if (res.error && res.error.name === 'AuthRetryableFetchError') throw res.error;
    return res.data ? res.data.session : null;
  }

  async function signIn(email, password) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    var res = await sb.auth.signInWithPassword({ email: email, password: password });
    if (res.error) throw res.error;
    try {
      await sb.rpc('claim_member_profile');
    } catch (e) {
      // RPC opcional caso não exista membro correspondente ainda
    }
    return res.data;
  }

  // Endereço para onde o link do email de confirmação reencaminha o utilizador.
  // Na versão Web usa a própria página; na App Windows (file://) usa a versão Web pública.
  function getAuthRedirectUrl() {
    try {
      var loc = global.location;
      if (loc && /^https?:$/.test(loc.protocol)) {
        return loc.origin + loc.pathname;
      }
    } catch (e) { /* ignorar */ }
    return (App.CONFIG && App.CONFIG.PUBLIC_WEB_URL) || undefined;
  }

  // Traduz os erros mais frequentes do Supabase Auth para mensagens claras em português.
  function translateAuthError(err) {
    var raw = String((err && (err.message || err.error_description)) || err || '');
    var msg = raw.toLowerCase();
    var code = String((err && err.code) || '').toLowerCase();
    if (msg.indexOf('email_nao_registado') !== -1 || msg.indexOf('database error saving new user') !== -1 || code === 'unexpected_failure' && msg.indexOf('saving new user') !== -1) {
      return 'Este email não está registado na equipa. Peça ao Coordenador que o adicione na aba Equipa (com este mesmo email) e tente novamente.';
    }
    if (code === 'over_email_send_rate_limit' || msg.indexOf('email rate limit') !== -1) {
      return 'O limite de envio de emails de confirmação foi atingido. Aguarde cerca de uma hora e tente novamente, ou contacte o Coordenador.';
    }
    if (code === 'over_request_rate_limit' || msg.indexOf('rate limit') !== -1 || msg.indexOf('for security purposes') !== -1) {
      return 'Demasiadas tentativas num curto espaço de tempo. Aguarde um minuto e tente novamente.';
    }
    if (code === 'email_not_confirmed' || msg.indexOf('email not confirmed') !== -1) {
      return 'O email ainda não foi confirmado. Abra o email de confirmação que recebeu (verifique também o Spam) e clique no link.';
    }
    if (code === 'invalid_credentials' || msg.indexOf('invalid login credentials') !== -1) {
      return 'Email ou palavra-passe incorretos.';
    }
    if (code === 'user_already_exists' || msg.indexOf('already registered') !== -1) {
      return 'Já existe uma conta com este email. Utilize o separador Entrar.';
    }
    if (code === 'weak_password' || msg.indexOf('password should be') !== -1) {
      return 'A palavra-passe é demasiado fraca (mínimo ' + App.MIN_PASSWORD + ' caracteres).';
    }
    if (code === 'email_address_invalid' || msg.indexOf('invalid') !== -1 && msg.indexOf('email') !== -1) {
      return 'O endereço de email não é válido ou não é aceite.';
    }
    return raw || 'Erro desconhecido.';
  }

  async function signUp(email, password) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    var redirectTo = getAuthRedirectUrl();
    var res = await sb.auth.signUp({
      email: email,
      password: password,
      options: redirectTo ? { emailRedirectTo: redirectTo } : undefined
    });
    if (res.error) throw res.error;
    if (res.data && res.data.session) {
      try {
        await sb.rpc('claim_member_profile');
      } catch (e) {
        // Ignorar se ainda aguardar confirmação
      }
    }
    return res.data;
  }

  // Envia o email com o link para definir uma nova palavra-passe.
  async function resetPassword(email) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    var redirectTo = getAuthRedirectUrl();
    var res = await sb.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo: redirectTo } : undefined);
    if (res.error) throw res.error;
    return true;
  }

  // Define a nova palavra-passe do utilizador com sessão de recuperação ativa.
  async function updatePassword(newPassword) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    var res = await sb.auth.updateUser({ password: newPassword });
    if (res.error) throw res.error;
    return res.data;
  }

  // ---------------------------------------------------------------------------
  // Verificação em dois passos com uma aplicação de códigos (facultativa; v2.21.0)
  // ---------------------------------------------------------------------------
  async function mfaFactors() {
    var res = await getClient().auth.mfa.listFactors();
    if (res.error) throw res.error;
    return (res.data && res.data.all) || [];
  }

  // A sessão ainda precisa do código para ter acesso aos dados?
  async function needsMfa() {
    var res = await getClient().auth.mfa.getAuthenticatorAssuranceLevel();
    if (res.error) throw res.error;
    return !!res.data && res.data.nextLevel === 'aal2' && res.data.currentLevel !== 'aal2';
  }

  async function hasMfa() {
    return (await mfaFactors()).some(function (f) { return f.status === 'verified'; });
  }

  async function verifyMfa(code) {
    var factor = (await mfaFactors()).find(function (f) { return f.status === 'verified' && f.factor_type === 'totp'; });
    if (!factor) throw new Error('Não há nenhuma aplicação de códigos associada a esta conta.');
    await confirmMfa(factor.id, code);
  }

  // Inicia a associação de uma aplicação de códigos. Só fica activa depois de confirmMfa.
  async function startMfa() {
    var old = (await mfaFactors()).filter(function (f) { return f.status !== 'verified'; });
    for (var i = 0; i < old.length; i++) await getClient().auth.mfa.unenroll({ factorId: old[i].id });
    var res = await getClient().auth.mfa.enroll({ factorType: 'totp', issuer: 'Gestão de Pessoas MI' });
    if (res.error) throw res.error;
    var qr = res.data.totp.qr_code || '';
    return { factorId: res.data.id, secret: res.data.totp.secret, qr: qr.indexOf('data:') === 0 ? qr : 'data:image/svg+xml;utf-8,' + encodeURIComponent(qr) };
  }

  async function confirmMfa(factorId, code) {
    var res = await getClient().auth.mfa.challengeAndVerify({ factorId: factorId, code: String(code || '').replace(/\s/g, '') });
    if (res.error) throw new Error('O código não está correto ou já expirou. Escreva o código que a aplicação mostra neste momento.');
  }

  async function removeMfa() {
    var list = await mfaFactors();
    for (var i = 0; i < list.length; i++) {
      var res = await getClient().auth.mfa.unenroll({ factorId: list[i].id });
      if (res.error) throw res.error;
    }
    await getClient().auth.refreshSession();
  }

  function setRecoveryHandler(fn) {
    recoveryHandler = typeof fn === 'function' ? fn : null;
  }

  // Devolve true (uma única vez) se a página foi aberta pelo link de recuperação.
  function consumeRecoveryRedirect() {
    if (!recoveryPending) return false;
    recoveryPending = false;
    try {
      if (global.history && typeof global.history.replaceState === 'function' && global.location) {
        global.history.replaceState(null, '', global.location.pathname + global.location.search);
      }
    } catch (e) { /* ignorar */ }
    return true;
  }

  function getRecoveryKind() {
    return recoveryKind;
  }

  // Aviso por e-mail de um pedido de ausência novo ou decidido (Edge Function «notificar»; v2.18.0).
  // Nunca bloqueia nem falha a gravação: um erro fica apenas na consola.
  // (v3.0.3) Se falhar, volta a pedir o envio passados 30 segundos, 2 minutos e 5 minutos. A base de dados impede repetições
  // e recusa avisos com mais de 15 minutos.
  var NOTIFY_RETRY_MS = [30000, 120000, 300000];
  function notifyAbsence(absenceId, event, attempt) {
    var sb = getClient();
    if (!sb || !absenceId) return Promise.resolve(null);
    var n = attempt || 0;
    function failed(err) {
      console.warn('Notificação por e-mail não enviada:', err && err.message ? err.message : err);
      var status = err && err.context && err.context.status;
      var refused = status >= 400 && status < 500; // pedido recusado: repetir daria o mesmo
      if (!refused && n < NOTIFY_RETRY_MS.length) {
        setTimeout(function () { notifyAbsence(absenceId, event, n + 1); }, NOTIFY_RETRY_MS[n]);
      }
      return null;
    }
    return sb.functions.invoke('notificar', { body: { absenceId: absenceId, event: event } })
      .then(function (res) { return res && res.error ? failed(res.error) : res && res.data; })
      .catch(failed);
  }

  // Convite por e-mail feito por um Administrador (Edge Function «convidar-utilizador»; v2.9.0).
  // A chave de serviço fica só no Supabase; aqui envia-se apenas a sessão de quem convida.
  async function inviteMember(memberId, resend) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    var res;
    try {
      res = await sb.functions.invoke('convidar-utilizador', {
        body: { memberId: memberId, resend: !!resend, redirectTo: getAuthRedirectUrl() }
      });
    } catch (err) {
      throw new Error('Não foi possível contactar o serviço de convites: ' + (err && err.message ? err.message : err));
    }
    var payload = res && res.data;
    if (res && res.error) {
      var ctx = res.error.context;
      if (ctx && typeof ctx.json === 'function') {
        try { payload = await ctx.json(); } catch (e) { /* ignorar */ }
      }
      if (!payload || !payload.error) {
        var status = ctx && ctx.status;
        if (status === 404 || /not found|failed to send a request/i.test(String(res.error.message || ''))) {
          throw new Error('O serviço de convites ainda não está instalado no Supabase (função «convidar-utilizador»).');
        }
        throw new Error(String(res.error.message || 'Erro ao enviar o convite.'));
      }
    }
    if (!payload || payload.ok !== true) throw new Error((payload && payload.error) || 'Erro ao enviar o convite.');
    return payload;
  }

  async function signOut() {
    forgetData();
    var sb = getClient();
    if (!sb) return;
    await sb.auth.signOut();
  }

  function mapAssignmentFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      memberId: row.member_id,
      sectorId: row.sector_id,
      startDate: row.start_date,
      endDate: row.end_date || null,
      notes: row.notes || ''
    };
  }

  function mapAssignmentToDb(a) {
    return {
      id: a.id,
      member_id: a.memberId,
      sector_id: a.sectorId,
      start_date: a.startDate,
      end_date: a.endDate || null,
      notes: a.notes || ''
    };
  }

  function mapSectorFromDb(row) {
    return {
      id: row.id,
      revision: row.revision || 0,
      areaId: row.area_id || null,
      label: row.label,
      color: row.color,
      bg: row.bg,
      isCoordination: !!row.is_coordination,
      sortOrder: row.sort_order || 0,
      active: row.active !== false
    };
  }

  // Lê a tabela inteira, por páginas (v2.20.0). O Supabase entrega no máximo «Max Rows» linhas por pedido
  // (1000 por omissão) e não avisa quando corta: sem isto, os registos a mais desapareciam em silêncio.
  // O avanço faz-se pelo número de linhas realmente recebidas, para funcionar com qualquer limite do projeto.
  var PAGE_SIZE = 1000;
  async function fetchAllRows(table, orderBy, ascending) {
    var sb = getClient();
    var rows = [];
    var seen = {};
    var from = 0;
    var total = null;
    for (;;) {
      var res = await sb.from(table).select('*', from === 0 ? { count: 'exact' } : undefined)
        .order(orderBy, { ascending: ascending !== false }).order('id').range(from, from + PAGE_SIZE - 1);
      if (res.error) throw res.error;
      var batch = res.data || [];
      batch.forEach(function (r) {
        if (seen[r.id]) return;
        seen[r.id] = true;
        rows.push(r);
      });
      if (from === 0 && typeof res.count === 'number') total = res.count;
      from += batch.length;
      if (!batch.length || (total !== null && from >= total)) return rows;
    }
  }

  async function fetchAssignments() {
    return (await fetchAllRows('member_assignments', 'start_date')).map(mapAssignmentFromDb);
  }

  async function fetchMember(id) {
    var sb = getClient();
    var res = await sb.from('members').select('*').eq('id', id).maybeSingle();
    if (res.error) throw res.error;
    return res.data ? mapMemberFromDb(res.data) : null;
  }

  // ---------------------------------------------------------------------------
  // Edição simultânea (v2.21.0)
  // ---------------------------------------------------------------------------
  // Envia a revisão que o utilizador tinha à frente; a base de dados recusa a gravação se já houver outra mais recente.
  // Registos novos (ou uma base de dados sem a migração 2.21.0) seguem sem revisão.
  function withRevision(dbRow, record) {
    if (record && record.revision > 0) dbRow.revision = record.revision;
    return dbRow;
  }

  // Conflito de edição: actualiza os dados e devolve uma mensagem limpa. Os outros erros seguem inalterados.
  function saveError(error) {
    var msg = String((error && error.message) || '');
    // (v3.0.2) Recusas da base de dados em linguagem corrente.
    if (msg.indexOf('row-level security') >= 0) {
      return new Error('A base de dados não permite esta alteração com o seu perfil de acesso. Nada foi gravado.');
    }
    if (/Failed to fetch|NetworkError|Load failed/.test(msg)) {
      return new Error('Sem ligação à base de dados: não foi possível confirmar a gravação. Verifique a internet e tente de novo.');
    }
    if (error && error.code === 'PGRST202') {
      return new Error('A base de dados ainda não tem a atualização de que esta versão da app precisa. Nada foi gravado; avise um Administrador.');
    }
    if (msg.indexOf('CONFLITO: ') !== 0) return error;
    if (App.Store && App.Store.queueRefresh) App.Store.queueRefresh();
    var err = new Error(msg.slice('CONFLITO: '.length));
    err.isConflict = true;
    return err;
  }

  // (v3.0.2) Sem erro mas sem linhas apagadas = a base de dados recusou (permissões) ou o registo já não existe: não fingir que apagou.
  async function deleteRow(table, id) {
    var res = await getClient().from(table).delete().eq('id', id).select('id');
    if (res.error) throw saveError(res.error);
    if (!res.data || !res.data.length) {
      if (App.Store && App.Store.queueRefresh) App.Store.queueRefresh();
      throw new Error('O registo não foi apagado (sem permissão ou já inexistente). Atualize a página e tente de novo.');
    }
  }

  function mapAreaToDb(a) {
    return { id: a.id, name: a.name, color: a.color, sort_order: a.sortOrder || 0, active: a.active !== false };
  }

  function mapSectorToDb(x) {
    return {
      id: x.id, area_id: x.areaId || null, label: x.label, color: x.color, bg: x.bg,
      is_coordination: !!x.isCoordination, sort_order: x.sortOrder || 0, active: x.active !== false
    };
  }

  async function upsertAssignment(a) {
    var sb = getClient();
    var res = await sb.from('member_assignments').upsert(withRevision(mapAssignmentToDb(a), a)).select().single();
    if (res.error) throw saveError(res.error);
    return mapAssignmentFromDb(res.data);
  }

  async function deleteAssignment(id) {
    await deleteRow('member_assignments', id);
  }

  // Organização do Serviço (só administradores podem gravar; a RLS confirma)
  async function upsertArea(a) {
    var sb = getClient();
    var res = await sb.from('areas').upsert(withRevision(mapAreaToDb(a), a)).select().single();
    if (res.error) throw saveError(res.error);
    return res.data;
  }

  async function deleteArea(id) {
    await deleteRow('areas', id);
  }

  async function upsertSector(x) {
    var sb = getClient();
    var res = await sb.from('sectors').upsert(withRevision(mapSectorToDb(x), x)).select().single();
    if (res.error) throw saveError(res.error);
    return mapSectorFromDb(res.data);
  }

  async function getServiceOverview(fromISO, toISO) {
    var sb = getClient();
    var res = await sb.rpc('get_service_overview', { p_from: fromISO, p_to: toISO });
    if (res.error) throw res.error;
    var d = res.data || {};
    return { members: d.members || [], assignments: d.assignments || [], absences: d.absences || [], rules: d.rules || [] };
  }

  async function claimProfile() {
    var sb = getClient();
    if (!sb) return null;
    var res = await sb.rpc('claim_member_profile');
    if (res.error) throw res.error;
    return res.data;
  }

  function mapSettingsFromDb(row) {
    return {
      revision: (row && row.revision) || 0,
      customHolidays: (row && row.custom_holidays) || [],
      alertOnlyWorkingDays: row ? row.alert_only_working_days !== false : true,
      lastBackupAt: (row && row.last_backup_at) || null,
      lastBackupBy: (row && row.last_backup_by) || '',
      idleLogoutMinutes: row && row.idle_logout_minutes != null ? Number(row.idle_logout_minutes) : 30,
      emailNotifications: !!(row && row.email_notifications),
      vacationStartYear: (row && row.vacation_start_year) || 2027,
      vacationCarryLimit: (row && row.vacation_carry_limit) || null,
      dutyAreas: (row && row.duty_areas) || ['C']
    };
  }

  function mapSettingsToDb(settings) {
    return {
      id: 1,
      custom_holidays: settings.customHolidays || [],
      alert_only_working_days: settings.alertOnlyWorkingDays !== false,
      idle_logout_minutes: App.idleLogoutMinutes(settings),
      email_notifications: settings.emailNotifications === true,
      vacation_start_year: settings.vacationStartYear || 2027,
      vacation_carry_limit: settings.vacationCarryLimit || null,
      duty_areas: settings.dutyAreas || ['C']
    };
  }

  function mapRows(table, orderBy, ascending, mapper) {
    return async function () { return (await fetchAllRows(table, orderBy, ascending)).map(mapper); };
  }

  // Resultado de uma função opcional da base de dados ({ members, absences }); uma falha equivale a nada.
  async function readPeopleRpc(name) {
    var data = null;
    try {
      var res = await getClient().rpc(name);
      if (!res.error) data = res.data;
    } catch (e) { /* perfil sem acesso ou base de dados antiga */ }
    return {
      members: data && Array.isArray(data.members) ? data.members : [],
      // Perfil Consulta (v3.1.0): as linhas chegam no formato das tabelas, já sem as notas.
      absences: (data && Array.isArray(data.absences) ? data.absences : []).concat(((data && data.absenceRows) || []).map(mapAbsenceFromDb)),
      vacations: ((data && data.vacationRows) || []).map(mapVacationFromDb),
      nights: (data && data.nights) || []
    };
  }

  // Leitura de cada tabela. Uma falha interrompe a leitura (v2.20.0): antes, algumas tabelas ficavam vazias sem aviso,
  // e uma cópia de segurança feita nesse momento sairia incompleta.
  var READERS = {
    areas: mapRows('areas', 'sort_order', true, function (a) {
      return { id: a.id, revision: a.revision || 0, name: a.name, color: a.color, sortOrder: a.sort_order || 0, active: a.active !== false };
    }),
    sectors: mapRows('sectors', 'sort_order', true, mapSectorFromDb),
    member_assignments: mapRows('member_assignments', 'start_date', true, mapAssignmentFromDb),
    members: mapRows('members', 'name', true, mapMemberFromDb),
    absences: mapRows('absences', 'start_date', false, mapAbsenceFromDb),
    vacation_entitlements: mapRows('vacation_entitlements', 'year', true, mapVacationFromDb),
    duty_shifts: mapRows('duty_shifts', 'shift_date', true, DUTY.shift.from),
    duty_links: mapRows('duty_links', 'month', true, mapDutyLinkFromDb),
    duty_sheet_changes: mapRows('duty_sheet_changes', 'shift_date', true, mapSheetChangeFromDb),
    duty_swaps: mapRows('duty_swaps', 'shift_date', true, DUTY.swap.from),
    duty_teams: mapRows('duty_teams', 'start_date', true, DUTY.team.from),
    duty_rotation: async function () {
      var res = await getClient().from('duty_rotation').select('*').eq('id', 1).maybeSingle();
      if (res.error) throw res.error;
      return res.data ? { startDate: res.data.start_date, pairs: res.data.pairs } : null;
    },
    coverage_rules: mapRows('coverage_rules', 'sector', true, mapRuleFromDb),
    intern_rotations: mapRows('intern_rotations', 'start_date', false, mapRotationFromDb),
    intern_evaluations: mapRows('intern_evaluations', 'evaluation_date', false, mapEvaluationFromDb),
    student_evaluations: mapRows('student_evaluations', 'evaluation_date', false, mapStudentEvaluationFromDb),
    app_settings: async function () {
      var res = await getClient().from('app_settings').select('*').eq('id', 1).maybeSingle();
      if (res.error) throw res.error;
      return mapSettingsFromDb(res.data);
    },
    // As entradas mais recentes; as restantes pedem-se com fetchAuditLogs (v3.1.0).
    audit_logs: async function () {
      try {
        var res = await getClient().from('audit_logs').select('*', { count: 'exact' }).order('created_at', { ascending: false }).order('id').limit(200);
        if (res.error || !Array.isArray(res.data)) return { rows: [], total: 0 };
        return { rows: res.data.map(mapAuditFromDb), total: typeof res.count === 'number' ? res.count : res.data.length };
      } catch (e) { return { rows: [], total: 0 }; }
    },
    anonymous: function () { return readPeopleRpc('get_anonymous_aggregates'); },
    directory: function () { return readPeopleRpc('get_sector_directory'); }
  };
  // Alterações que só obrigam a reler a própria tabela. As restantes (pessoas, colocações, áreas e enfermarias)
  // mudam o que cada perfil pode ver e obrigam a reler tudo.
  var PARTIAL = {
    absences: ['absences', 'anonymous', 'directory'],
    vacation_entitlements: ['vacation_entitlements', 'directory'],
    duty_shifts: ['duty_shifts', 'duty_links', 'duty_sheet_changes', 'anonymous', 'directory'],
    duty_swaps: ['duty_swaps', 'anonymous', 'directory'],
    duty_teams: ['duty_teams', 'anonymous', 'directory'],
    duty_rotation: ['duty_rotation'],
    coverage_rules: ['coverage_rules'],
    app_settings: ['app_settings'],
    intern_rotations: ['intern_rotations'],
    intern_evaluations: ['intern_evaluations'],
    student_evaluations: ['student_evaluations'],
    audit_logs: ['audit_logs']
  };
  var lastRead = null;

  // Sem «tables», lê tudo. Com a lista das tabelas alteradas, relê só essas e reaproveita o resto (v2.21.0).
  async function fetchAllData(tables) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    var base = lastRead;
    var partial = !!(base && tables && tables.length && tables.every(function (t) { return PARTIAL[t]; }));
    var keys = {};
    if (partial) tables.forEach(function (t) { PARTIAL[t].forEach(function (k) { keys[k] = true; }); });
    else {
      // Aplica mudanças de enfermaria agendadas que entraram hoje em vigor (sem efeito quando nada mudou).
      await sb.rpc('refresh_current_sectors').then(function () {}, function () {});
      Object.keys(READERS).forEach(function (k) { keys[k] = true; });
    }
    var names = Object.keys(keys);
    var values = await Promise.all(names.map(function (k) { return READERS[k](); }));
    var d = Object.assign({}, partial ? base : {});
    names.forEach(function (k, i) { d[k] = values[i]; });
    lastRead = d;
    return {
      areas: d.areas,
      sectors: d.sectors,
      assignments: d.member_assignments,
      members: d.members,
      absences: d.absences,
      internRotations: d.intern_rotations,
      internEvaluations: d.intern_evaluations,
      studentEvaluations: d.student_evaluations,
      auditLogs: d.audit_logs.rows,
      auditTotal: d.audit_logs.total,
      directoryMembers: d.directory.members,
      directoryAbsences: d.directory.absences,
      anonMembers: d.anonymous.members,
      anonAbsences: d.anonymous.absences,
      vacationEntitlements: d.vacation_entitlements.concat(d.directory.vacations),
      wardNights: d.directory.nights.concat(d.anonymous.nights),
      dutyShifts: d.duty_shifts,
      dutyLinks: d.duty_links,
      dutySheetChanges: d.duty_sheet_changes,
      dutySwaps: d.duty_swaps,
      dutyTeams: d.duty_teams,
      dutyRotation: d.duty_rotation,
      coverageRules: d.coverage_rules,
      settings: d.app_settings
    };
  }

  // Todo o registo de auditoria que o utilizador pode consultar (v3.1.0).
  async function fetchAuditLogs() {
    return (await fetchAllRows('audit_logs', 'created_at', false)).map(mapAuditFromDb);
  }

  // Retira às férias os dias de uma baixa (v3.1.0). A base de dados faz tudo numa só operação.
  async function correctSickVacation(vacationId, sickId) {
    var res = await getClient().rpc('correct_sick_vacation', { p_vacation: vacationId, p_sick: sickId });
    if (res.error) throw saveError(res.error);
  }

  // Esquece os dados lidos (ao terminar a sessão ou mudar de conta).
  function forgetData() {
    lastRead = null;
  }

  async function upsertMember(member) {
    var sb = getClient();
    var res = await sb.from('members').upsert(withRevision(mapMemberToDb(member), member)).select().single();
    if (res.error) throw saveError(res.error);
    return mapMemberFromDb(res.data);
  }

  async function upsertMembers(members) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    if (!members || !members.length) return [];
    var res = await sb.from('members').upsert(members.map(function (m) { return withRevision(mapMemberToDb(m), m); })).select();
    if (res.error) throw saveError(res.error);
    return (res.data || []).map(mapMemberFromDb);
  }

  async function deleteMember(id) {
    var sb = getClient();
    var res = await sb.from('members').delete().eq('id', id).select('id');
    if (res.error) throw saveError(res.error);
    // (v2.18.1) Sem erro mas sem linhas apagadas = a base de dados recusou (permissões): não fingir que apagou.
    if (!res.data || !res.data.length) {
      throw new Error('A ficha não foi apagada no servidor (sem permissão ou já inexistente). Atualize a página e tente de novo.');
    }
  }

  // A própria pessoa pede para cancelar ou alterar uma ausência aprovada; sem «change», retira o pedido (v2.22.0).
  async function requestAbsenceChange(id, change) {
    var c = change || {};
    var res = await getClient().rpc('request_absence_change', {
      p_absence: id, p_type: c.type || null, p_start: c.start || null, p_end: c.end || null, p_period: c.period || null, p_note: c.note || null
    });
    if (res.error) throw res.error;
    return mapAbsenceFromDb(res.data);
  }

  async function upsertVacationDays(v) {
    var res = await getClient().from('vacation_entitlements').upsert(withRevision(mapVacationToDb(v), v)).select().single();
    if (res.error) throw saveError(res.error);
    return mapVacationFromDb(res.data);
  }

  // A própria pessoa preenche os seus dias, que ficam a aguardar validação; sem «days», retira o que preencheu (v2.22.0).
  async function proposeVacationDays(v) {
    var res = await getClient().rpc('propose_vacation_days', { p_year: v.year, p_days: v.days, p_carried: v.carried, p_note: v.note || null });
    if (res.error) throw res.error;
    return mapVacationFromDb(res.data);
  }

  async function upsertAbsence(absence) {
    var sb = getClient();
    var res = await sb.from('absences').upsert(withRevision(mapAbsenceToDb(absence), absence)).select().single();
    if (res.error) throw saveError(res.error);
    return mapAbsenceFromDb(res.data);
  }

  async function deleteAbsence(id) {
    await deleteRow('absences', id);
  }

  // (v3.0.2) O estágio externo e a sua ausência gravam-se e apagam-se numa só operação na base de dados: ou tudo ou nada.
  async function saveInternRotation(rotation) {
    var res = await getClient().rpc('save_intern_rotation', { p_rotation: withRevision(mapRotationToDb(rotation), rotation) });
    if (res.error) throw saveError(res.error);
    return { rotation: mapRotationFromDb(res.data.rotation), absence: res.data.absence ? mapAbsenceFromDb(res.data.absence) : null };
  }

  async function deleteInternRotation(id) {
    var res = await getClient().rpc('delete_intern_rotation', { p_id: id });
    if (res.error) throw saveError(res.error);
  }

  async function upsertInternEvaluation(evaluation) {
    var sb = getClient();
    var res = await sb.from('intern_evaluations').upsert(withRevision(mapEvaluationToDb(evaluation), evaluation)).select().single();
    if (res.error) throw saveError(res.error);
    return mapEvaluationFromDb(res.data);
  }

  async function deleteInternEvaluation(id) {
    await deleteRow('intern_evaluations', id);
  }

  async function upsertStudentEvaluation(evaluation) {
    var sb = getClient();
    var res = await sb.from('student_evaluations').upsert(withRevision(mapStudentEvaluationToDb(evaluation), evaluation)).select().single();
    if (res.error) throw saveError(res.error);
    return mapStudentEvaluationFromDb(res.data);
  }

  async function deleteStudentEvaluation(id) {
    await deleteRow('student_evaluations', id);
  }

  async function upsertCoverageRule(rule) {
    var sb = getClient();
    var res = await sb.from('coverage_rules').upsert(withRevision(mapRuleToDb(rule), rule)).select().single();
    if (res.error) throw saveError(res.error);
    return mapRuleFromDb(res.data);
  }

  // Apaga do registo de auditoria as entradas com mais de N meses (só Administradores; v2.18.0).
  async function purgeAuditLogs(months) {
    var sb = getClient();
    var res = await sb.rpc('purge_audit_logs', { p_months: months });
    if (res.error) throw res.error;
    return Number(res.data) || 0;
  }

  // Regista no Supabase a última cópia de segurança completa (só Administradores; v2.7.0).
  async function recordServiceBackup() {
    var sb = getClient();
    var res = await sb.rpc('record_service_backup');
    if (res.error) throw res.error;
    return res.data;
  }

  async function saveSettings(settings) {
    var sb = getClient();
    var res = await sb.from('app_settings').upsert(withRevision(mapSettingsToDb(settings), settings)).select().single();
    if (res.error) throw saveError(res.error);
    return mapSettingsFromDb(res.data);
  }

  // Substitui os dados do Serviço pelos de uma cópia de segurança (só Administradores; v2.21.0). Tudo ou nada.
  async function restoreBackup(backup) {
    var org = backup.organization || {};
    var res = await getClient().rpc('restore_backup', {
      p: Object.assign(dutyBackup(backup), {
        exported_at: backup.exportedAt ? new Date(backup.exportedAt).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : null,
        areas: (org.areas || []).map(mapAreaToDb),
        sectors: (org.sectors || []).map(mapSectorToDb),
        members: backup.members.map(mapMemberToDb),
        assignments: (backup.assignments || []).map(mapAssignmentToDb),
        // (v3.0.2) A data de registo só segue na reposição; nas gravações normais, é a base de dados que a atribui.
        absences: backup.absences.map(function (a) { return Object.assign(mapAbsenceToDb(a), { created_at: a.createdAt || null }); }),
        intern_rotations: (backup.internRotations || []).map(mapRotationToDb),
        intern_evaluations: (backup.internEvaluations || []).map(mapEvaluationToDb),
        student_evaluations: (backup.studentEvaluations || []).map(mapStudentEvaluationToDb),
        coverage_rules: (backup.coverageRules || []).map(mapRuleToDb),
        vacation_entitlements: backup.vacationEntitlements ? backup.vacationEntitlements.map(mapVacationToDb) : undefined,
        settings: backup.settings ? mapSettingsToDb(backup.settings) : null
      })
    });
    if (res.error) throw res.error;
    return res.data;
  }

  async function pushLocalDataToCloud(localState) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    // Áreas e enfermarias da cópia que ainda não existam na Cloud (v2.20.0); as existentes não são alteradas.
    var org = localState.organization;
    if (org && Array.isArray(org.areas) && Array.isArray(org.sectors)) {
      var haveAreas = (await fetchAllRows('areas', 'sort_order')).map(function (a) { return a.id; });
      var haveSectors = (await fetchAllRows('sectors', 'sort_order')).map(function (x) { return x.id; });
      for (var ai = 0; ai < org.areas.length; ai++) {
        if (haveAreas.indexOf(org.areas[ai].id) < 0) await upsertArea(Object.assign({}, org.areas[ai], { revision: 0 }));
      }
      for (var si = 0; si < org.sectors.length; si++) {
        if (haveSectors.indexOf(org.sectors[si].id) < 0) await upsertSector(Object.assign({}, org.sectors[si], { revision: 0 }));
      }
    }
    if (localState.members && localState.members.length) {
      var r1 = await sb.from('members').upsert(localState.members.map(mapMemberToDb));
      if (r1.error) throw r1.error;
    }
    if (localState.assignments && localState.assignments.length) {
      // A base de dados cria uma colocação inicial por pessoa; substitui-se pelo histórico local.
      var ids = localState.members.map(function (m) { return m.id; });
      var r0 = await sb.from('member_assignments').delete().in('member_id', ids);
      if (r0.error) throw r0.error;
      var r0b = await sb.from('member_assignments').upsert(localState.assignments.map(mapAssignmentToDb));
      if (r0b.error) throw r0b.error;
    }
    if (localState.coverageRules && localState.coverageRules.length) {
      var r2 = await sb.from('coverage_rules').upsert(localState.coverageRules.map(mapRuleToDb));
      if (r2.error) throw r2.error;
    }
    if (localState.absences && localState.absences.length) {
      var r3 = await sb.from('absences').upsert(localState.absences.map(mapAbsenceToDb));
      if (r3.error) throw r3.error;
    }
    if (localState.vacationEntitlements && localState.vacationEntitlements.length) {
      var rv = await sb.from('vacation_entitlements').upsert(localState.vacationEntitlements.map(mapVacationToDb), { onConflict: 'member_id,year' });
      if (rv.error) throw rv.error;
    }
    if (localState.internRotations && localState.internRotations.length) {
      var r4 = await sb.from('intern_rotations').upsert(localState.internRotations.map(mapRotationToDb));
      if (r4.error) throw r4.error;
    }
    if (localState.internEvaluations && localState.internEvaluations.length) {
      var r5 = await sb.from('intern_evaluations').upsert(localState.internEvaluations.map(mapEvaluationToDb));
      if (r5.error) throw r5.error;
    }
    if (localState.studentEvaluations && localState.studentEvaluations.length) {
      var r6 = await sb.from('student_evaluations').upsert(localState.studentEvaluations.map(mapStudentEvaluationToDb));
      if (r6.error) throw r6.error;
    }
    await saveSettings(Object.assign({}, localState.settings || { customHolidays: [], alertOnlyWorkingDays: true }, { revision: 0 }));
  }

  // «limited» (v3.1.0): Membros Clássicos, Membros Plus, Consulta e Gestores não recebem os avisos das linhas que não lêem
  // diretamente. Ouvem também os sinais de alteração, que só dizem que tabela mudou. O canal é à parte para que uma falha
  // de um não silencie o outro.
  function subscribeRealtime(onChange, limited) {
    var sb = getClient();
    if (!sb) return;
    unsubscribeRealtime();
    // Depois de uma quebra do canal perderam-se avisos: quando volta a ligar, relê-se tudo.
    var watch = function (channel) {
      var dropped = false;
      channel.subscribe(function (status) {
        if (status === 'SUBSCRIBED') {
          if (dropped) onChange();
          dropped = false;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') dropped = true;
      });
    };
    realtimeChannel = sb.channel('servico-mi-realtime');
    ['members', 'member_assignments', 'areas', 'sectors'].concat(Object.keys(PARTIAL)).forEach(function (table) {
      realtimeChannel.on('postgres_changes', { event: '*', schema: 'public', table: table }, function () { onChange(table); });
    });
    watch(realtimeChannel);
    if (limited) {
      signalChannel = sb.channel('servico-mi-sinais');
      signalChannel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'change_signals' }, function (p) {
        onChange(p && p.new && p.new.table_name);
      });
      watch(signalChannel);
    }
  }

  function unsubscribeRealtime() {
    var sb = getClient();
    if (sb && realtimeChannel) {
      sb.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    if (sb && signalChannel) {
      sb.removeChannel(signalChannel);
      signalChannel = null;
    }
  }

  App.Cloud = {
    loadSavedConfig: loadSavedConfig,
    saveConfig: saveConfig,
    initClient: initClient,
    isConfigured: isConfigured,
    isSdkAvailable: isSdkAvailable,
    getSession: getSession,
    signIn: signIn,
    signUp: signUp,
    translateAuthError: translateAuthError,
    resetPassword: resetPassword,
    updatePassword: updatePassword,
    setRecoveryHandler: setRecoveryHandler,
    consumeRecoveryRedirect: consumeRecoveryRedirect,
    getRecoveryKind: getRecoveryKind,
    inviteMember: inviteMember,
    signOut: signOut,
    claimProfile: claimProfile,
    fetchAllData: fetchAllData,
    fetchAuditLogs: fetchAuditLogs,
    correctSickVacation: correctSickVacation,
    upsertMember: upsertMember,
    upsertMembers: upsertMembers,
    fetchMember: fetchMember,
    fetchAssignments: fetchAssignments,
    upsertAssignment: upsertAssignment,
    deleteAssignment: deleteAssignment,
    getServiceOverview: getServiceOverview,
    upsertArea: upsertArea,
    deleteArea: deleteArea,
    upsertSector: upsertSector,
    deleteMember: deleteMember,
    upsertAbsence: upsertAbsence,
    deleteAbsence: deleteAbsence,
    requestAbsenceChange: requestAbsenceChange,
    upsertVacationDays: upsertVacationDays,
    proposeVacationDays: proposeVacationDays,
    saveInternRotation: saveInternRotation,
    deleteInternRotation: deleteInternRotation,
    upsertInternEvaluation: upsertInternEvaluation,
    deleteInternEvaluation: deleteInternEvaluation,
    upsertStudentEvaluation: upsertStudentEvaluation,
    deleteStudentEvaluation: deleteStudentEvaluation,
    upsertCoverageRule: upsertCoverageRule,
    forgetData: forgetData,
    restoreBackup: restoreBackup,
    needsMfa: needsMfa,
    hasMfa: hasMfa,
    verifyMfa: verifyMfa,
    startMfa: startMfa,
    confirmMfa: confirmMfa,
    removeMfa: removeMfa,
    saveSettings: saveSettings,
    recordServiceBackup: recordServiceBackup,
    purgeAuditLogs: purgeAuditLogs,
    notifyAbsence: notifyAbsence,
    upsertDuty: upsertDuty,
    deleteDuty: deleteDuty,
    importDutyMonth: importDutyMonth,
    refreshDutySheets: refreshDutySheets,
    confirmDutyName: confirmDutyName,
    pushLocalDataToCloud: pushLocalDataToCloud,
    subscribeRealtime: subscribeRealtime,
    unsubscribeRealtime: unsubscribeRealtime
  };
})(window);
