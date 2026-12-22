(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  var client = null;
  var activeConfig = null;
  var realtimeChannel = null;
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
      memberId: row.member_id,
      startDate: row.start_date,
      endDate: row.end_date,
      period: row.period || 'full',
      reason: row.reason,
      status: row.status || 'pendente',
      notes: row.notes || '',
      decisionNote: row.decision_note || '',
      decidedAt: row.decided_at || null
    };
  }

  function mapAbsenceToDb(a) {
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
      decided_at: a.decidedAt || null
    };
  }

  function mapRuleFromDb(row) {
    return {
      id: row.id,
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
      summary: row.summary || ''
    };
  }

  function mapAuditToDb(entry) {
    return {
      id: entry.id,
      created_at: entry.createdAt || new Date().toISOString(),
      actor_id: entry.actorId || null,
      actor_name: entry.actorName || '',
      actor_role: entry.actorRole || '',
      sector: entry.sector || '',
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId || null,
      summary: entry.summary || ''
    };
  }

  async function getSession() {
    var sb = getClient();
    if (!sb) return null;
    var res = await sb.auth.getSession();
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
      return 'A palavra-passe é demasiado fraca (mínimo 6 caracteres).';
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
  function notifyAbsence(absenceId, event) {
    var sb = getClient();
    if (!sb || !absenceId) return Promise.resolve(null);
    return sb.functions.invoke('notificar', { body: { absenceId: absenceId, event: event } })
      .then(function (res) {
        if (res && res.error) console.warn('Notificação por e-mail não enviada:', res.error.message || res.error);
        return res && res.data;
      })
      .catch(function (err) {
        console.warn('Notificação por e-mail não enviada:', err && err.message ? err.message : err);
        return null;
      });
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
    var sb = getClient();
    if (!sb) return;
    await sb.auth.signOut();
  }

  function mapAssignmentFromDb(row) {
    return {
      id: row.id,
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

  async function upsertAssignment(a) {
    var sb = getClient();
    var res = await sb.from('member_assignments').upsert(mapAssignmentToDb(a)).select().single();
    if (res.error) throw res.error;
    return mapAssignmentFromDb(res.data);
  }

  async function deleteAssignment(id) {
    var sb = getClient();
    var res = await sb.from('member_assignments').delete().eq('id', id);
    if (res.error) throw res.error;
  }

  // Organização do Serviço (só administradores podem gravar; a RLS confirma)
  async function upsertArea(a) {
    var sb = getClient();
    var res = await sb.from('areas').upsert({ id: a.id, name: a.name, color: a.color, sort_order: a.sortOrder || 0, active: a.active !== false }).select().single();
    if (res.error) throw res.error;
    return res.data;
  }

  async function deleteArea(id) {
    var sb = getClient();
    var res = await sb.from('areas').delete().eq('id', id);
    if (res.error) throw res.error;
  }

  async function upsertSector(x) {
    var sb = getClient();
    var res = await sb.from('sectors').upsert({
      id: x.id, area_id: x.areaId || null, label: x.label, color: x.color, bg: x.bg,
      is_coordination: !!x.isCoordination, sort_order: x.sortOrder || 0, active: x.active !== false
    }).select().single();
    if (res.error) throw res.error;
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

  async function fetchAllData() {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');

    // Aplica mudanças de enfermaria agendadas que entraram hoje em vigor (sem efeito quando nada mudou).
    await sb.rpc('refresh_current_sectors').then(function () {}, function () {});

    // Uma falha em qualquer destas tabelas interrompe a leitura (v2.20.0): antes, algumas ficavam vazias sem aviso,
    // e uma cópia de segurança feita nesse momento sairia incompleta.
    var results = await Promise.all([
      fetchAllRows('areas', 'sort_order'),
      fetchAllRows('sectors', 'sort_order'),
      fetchAllRows('member_assignments', 'start_date'),
      fetchAllRows('members', 'name'),
      fetchAllRows('absences', 'start_date', false),
      fetchAllRows('coverage_rules', 'sector'),
      fetchAllRows('intern_rotations', 'start_date', false),
      fetchAllRows('intern_evaluations', 'evaluation_date', false),
      fetchAllRows('student_evaluations', 'evaluation_date', false),
      sb.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      sb.rpc('get_anonymous_aggregates').then(function (r) { return r; }, function () { return { data: null }; }),
      sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200).then(function (r) { return r; }, function () { return { data: [] }; }),
      sb.rpc('get_sector_directory').then(function (r) { return r; }, function () { return { data: null }; })
    ]);
    if (results[9].error) throw results[9].error;

    var areaRows = results[0];
    var sectorRows = results[1];
    var assignmentRows = results[2];
    var rotationsRows = results[6];
    var evaluationsRows = results[7];
    var studentEvalsRows = results[8];
    var settingsRow = results[9].data;
    var anonData = (results[10] && !results[10].error && results[10].data) ? results[10].data : { members: [], absences: [] };
    var auditRows = (results[11] && !results[11].error && Array.isArray(results[11].data)) ? results[11].data : [];
    var dirData = (results[12] && !results[12].error && results[12].data) ? results[12].data : { members: [], absences: [] };
    return {
      areas: areaRows.map(function (a) { return { id: a.id, name: a.name, color: a.color, sortOrder: a.sort_order || 0, active: a.active !== false }; }),
      sectors: sectorRows.map(mapSectorFromDb),
      assignments: assignmentRows.map(mapAssignmentFromDb),
      members: results[3].map(mapMemberFromDb),
      absences: results[4].map(mapAbsenceFromDb),
      internRotations: rotationsRows.map(mapRotationFromDb),
      internEvaluations: evaluationsRows.map(mapEvaluationFromDb),
      studentEvaluations: studentEvalsRows.map(mapStudentEvaluationFromDb),
      auditLogs: auditRows.map(mapAuditFromDb),
      directoryMembers: Array.isArray(dirData.members) ? dirData.members : [],
      directoryAbsences: Array.isArray(dirData.absences) ? dirData.absences : [],
      anonMembers: Array.isArray(anonData.members) ? anonData.members : [],
      anonAbsences: Array.isArray(anonData.absences) ? anonData.absences : [],
      coverageRules: results[5].map(mapRuleFromDb),
      settings: {
        customHolidays: (settingsRow && settingsRow.custom_holidays) || [],
        alertOnlyWorkingDays: settingsRow ? settingsRow.alert_only_working_days !== false : true,
        lastBackupAt: (settingsRow && settingsRow.last_backup_at) || null,
        lastBackupBy: (settingsRow && settingsRow.last_backup_by) || '',
        idleLogoutMinutes: settingsRow && settingsRow.idle_logout_minutes != null ? Number(settingsRow.idle_logout_minutes) : 30,
        emailNotifications: !!(settingsRow && settingsRow.email_notifications)
      }
    };
  }

  async function upsertMember(member) {
    var sb = getClient();
    var res = await sb.from('members').upsert(mapMemberToDb(member)).select().single();
    if (res.error) throw res.error;
    return mapMemberFromDb(res.data);
  }

  async function upsertMembers(members) {
    var sb = getClient();
    if (!sb) throw new Error('Supabase não configurado.');
    if (!members || !members.length) return [];
    var res = await sb.from('members').upsert(members.map(mapMemberToDb)).select();
    if (res.error) throw res.error;
    return (res.data || []).map(mapMemberFromDb);
  }

  async function deleteMember(id) {
    var sb = getClient();
    var res = await sb.from('members').delete().eq('id', id).select('id');
    if (res.error) throw res.error;
    // (v2.18.1) Sem erro mas sem linhas apagadas = a base de dados recusou (permissões): não fingir que apagou.
    if (!res.data || !res.data.length) {
      throw new Error('A ficha não foi apagada no servidor (sem permissão ou já inexistente). Atualize a página e tente de novo.');
    }
  }

  async function upsertAbsence(absence) {
    var sb = getClient();
    var res = await sb.from('absences').upsert(mapAbsenceToDb(absence)).select().single();
    if (res.error) throw res.error;
    return mapAbsenceFromDb(res.data);
  }

  async function deleteAbsence(id) {
    var sb = getClient();
    var res = await sb.from('absences').delete().eq('id', id);
    if (res.error) throw res.error;
  }

  async function upsertInternRotation(rotation) {
    var sb = getClient();
    var res = await sb.from('intern_rotations').upsert(mapRotationToDb(rotation)).select().single();
    if (res.error) throw res.error;
    return mapRotationFromDb(res.data);
  }

  async function deleteInternRotation(id) {
    var sb = getClient();
    var res = await sb.from('intern_rotations').delete().eq('id', id);
    if (res.error) throw res.error;
  }

  async function upsertInternEvaluation(evaluation) {
    var sb = getClient();
    var res = await sb.from('intern_evaluations').upsert(mapEvaluationToDb(evaluation)).select().single();
    if (res.error) throw res.error;
    return mapEvaluationFromDb(res.data);
  }

  async function deleteInternEvaluation(id) {
    var sb = getClient();
    var res = await sb.from('intern_evaluations').delete().eq('id', id);
    if (res.error) throw res.error;
  }

  async function upsertStudentEvaluation(evaluation) {
    var sb = getClient();
    var res = await sb.from('student_evaluations').upsert(mapStudentEvaluationToDb(evaluation)).select().single();
    if (res.error) throw res.error;
    return mapStudentEvaluationFromDb(res.data);
  }

  async function deleteStudentEvaluation(id) {
    var sb = getClient();
    var res = await sb.from('student_evaluations').delete().eq('id', id);
    if (res.error) throw res.error;
  }

  async function upsertCoverageRule(rule) {
    var sb = getClient();
    var res = await sb.from('coverage_rules').upsert(mapRuleToDb(rule)).select().single();
    if (res.error) throw res.error;
    return mapRuleFromDb(res.data);
  }

  async function insertAuditLog(entry) {
    try {
      var sb = getClient();
      if (!sb) return null;
      var res = await sb.from('audit_logs').insert(mapAuditToDb(entry)).select().single();
      if (res.error) return null;
      return mapAuditFromDb(res.data);
    } catch (err) {
      return null;
    }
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
    var res = await sb.from('app_settings').upsert({
      id: 1,
      custom_holidays: settings.customHolidays || [],
      alert_only_working_days: settings.alertOnlyWorkingDays !== false,
      idle_logout_minutes: App.idleLogoutMinutes(settings),
      email_notifications: settings.emailNotifications === true
    }).select().single();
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
        if (haveAreas.indexOf(org.areas[ai].id) < 0) await upsertArea(org.areas[ai]);
      }
      for (var si = 0; si < org.sectors.length; si++) {
        if (haveSectors.indexOf(org.sectors[si].id) < 0) await upsertSector(org.sectors[si]);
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
    await saveSettings(localState.settings || { customHolidays: [], alertOnlyWorkingDays: true });
  }

  function subscribeRealtime(onChange) {
    var sb = getClient();
    if (!sb) return;
    unsubscribeRealtime();
    realtimeChannel = sb
      .channel('servico-mi-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_assignments' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'areas' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sectors' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absences' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'intern_rotations' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'intern_evaluations' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'student_evaluations' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'coverage_rules' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_logs' }, onChange)
      .subscribe();
  }

  function unsubscribeRealtime() {
    var sb = getClient();
    if (sb && realtimeChannel) {
      sb.removeChannel(realtimeChannel);
      realtimeChannel = null;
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
    upsertInternRotation: upsertInternRotation,
    deleteInternRotation: deleteInternRotation,
    upsertInternEvaluation: upsertInternEvaluation,
    deleteInternEvaluation: deleteInternEvaluation,
    upsertStudentEvaluation: upsertStudentEvaluation,
    deleteStudentEvaluation: deleteStudentEvaluation,
    upsertCoverageRule: upsertCoverageRule,
    insertAuditLog: insertAuditLog,
    saveSettings: saveSettings,
    recordServiceBackup: recordServiceBackup,
    purgeAuditLogs: purgeAuditLogs,
    notifyAbsence: notifyAbsence,
    pushLocalDataToCloud: pushLocalDataToCloud,
    subscribeRealtime: subscribeRealtime,
    unsubscribeRealtime: unsubscribeRealtime
  };
})(window);
