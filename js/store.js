(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var listeners = [];
  var state = {
    mode: 'local', // 'local' | 'cloud'
    cloudUser: null,
    members: [],
    absences: [],
    internRotations: [],
    internEvaluations: [],
    studentEvaluations: [],
    auditLogs: [],
    vacationEntitlements: [],
    dutyShifts: [],
    dutyLinks: [],
    dutySheetChanges: [],
    dutySwaps: [],
    dutyTeams: [],
    dutyRotation: null,
    assignments: [],
    anonMembers: [],
    anonAbsences: [],
    coverageRules: [],
    settings: {
      customHolidays: [],
      alertOnlyWorkingDays: true
    },
    demoUserId: null
  };

  function notify() {
    invalidateAssignmentIndex();
    excessCache = null;
    nightCache = null;
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](state);
      } catch (e) {
        console.error('Store listener error:', e);
      }
    }
  }

  var LOCAL_AUDIT_MAX = 2000; // o espaço do navegador é limitado; na Cloud não há limite
  function saveLocal() {
    if (state.mode !== 'local') return;
    try {
      global.localStorage.setItem(App.CONFIG.STORAGE_KEY, JSON.stringify({
        members: state.members,
        absences: state.absences,
        internRotations: state.internRotations,
        internEvaluations: state.internEvaluations,
        studentEvaluations: state.studentEvaluations,
        auditLogs: (state.auditLogs || []).slice(0, LOCAL_AUDIT_MAX),
        assignments: state.assignments || [],
        vacationEntitlements: state.vacationEntitlements || [],
        dutyShifts: state.dutyShifts,
        dutySwaps: state.dutySwaps,
        dutyTeams: state.dutyTeams,
        dutyRotation: state.dutyRotation,
        coverageRules: state.coverageRules,
        settings: state.settings,
        organization: state.organization || null,
        demoUserId: state.demoUserId
      }));
    } catch (e) {
      console.error('Erro ao guardar localStorage:', e);
    }
  }

  function normalizeMember(m) {
    var hasExplicitTitle = m.title !== undefined && m.title !== null;
    var title = hasExplicitTitle ? String(m.title).trim() : '';
    var name = (m.name || '').trim();
    if (!hasExplicitTitle) {
      var prefixes = ['Dr.ª ', 'Dr. ', 'Prof.ª ', 'Prof. ', 'Enf.ª ', 'Enf.º ', 'Aluno(a) '];
      for (var i = 0; i < prefixes.length; i++) {
        if (name.indexOf(prefixes[i]) === 0) {
          title = prefixes[i].trim();
          name = name.slice(prefixes[i].length).trim();
          break;
        }
      }
    }
    var isMedical = App.isMedicalCategory ? App.isMedicalCategory(m.category) : false;
    var isStudent = App.isStudentCategory ? App.isStudentCategory(m.category) : m.category === 'Aluno';
    var defaultSchool = (App.CONFIG && App.CONFIG.DEFAULT_MEDICAL_SCHOOL) || 'FMUL';
    var defaultStudentYear = (App.CONFIG && App.CONFIG.DEFAULT_STUDENT_YEAR) || '6.º Ano';
    var rawSchool = m.medicalSchool != null ? String(m.medicalSchool).trim() : '';
    var rawCurricularYear = m.curricularYear != null ? String(m.curricularYear).trim() : '';
    return Object.assign({}, m, {
      title: title,
      name: name,
      specialty: m.specialty || App.CONFIG.DEFAULT_SPECIALTY,
      mecanografico: isMedical && m.mecanografico != null ? String(m.mecanografico).trim() : '',
      omNumber: isMedical && m.omNumber != null ? String(m.omNumber).trim() : '',
      medicalSchool: isStudent ? (rawSchool || defaultSchool) : '',
      studentNumber: isStudent && m.studentNumber != null ? String(m.studentNumber).trim() : '',
      curricularYear: isStudent ? (rawCurricularYear || defaultStudentYear) : '',
      stayStartDate: m.stayStartDate || null,
      stayEndDate: m.stayEndDate || null,
      internYear: m.internYear || '',
      internStartDate: m.internStartDate || null,
      tutorId: m.tutorId || null,
      originService: m.originService || '',
      trainingNotes: m.trainingNotes || ''
    });
  }

  function loadLocal() {
    try {
      var raw = global.localStorage.getItem(App.CONFIG.STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.members)) {
          state.members = parsed.members.map(normalizeMember);
          state.absences = parsed.absences || [];
          state.internRotations = parsed.internRotations || [];
          state.internEvaluations = parsed.internEvaluations || [];
          state.studentEvaluations = parsed.studentEvaluations || [];
          state.auditLogs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];
          state.assignments = Array.isArray(parsed.assignments) ? parsed.assignments : [];
          state.vacationEntitlements = parsed.vacationEntitlements || [];
          setDuty(parsed);
          state.coverageRules = parsed.coverageRules || [];
          state.settings = parsed.settings || { customHolidays: [], alertOnlyWorkingDays: true };
          setOrganization(parsed.organization);
          state.demoUserId = parsed.demoUserId || (parsed.members[0] && parsed.members[0].id) || null;
          return true;
        }
      }
    } catch (e) {
      console.warn('Falha ao ler localStorage, a iniciar base limpa.', e);
    }
    var empty = App.createEmptyData();
    state.members = empty.members;
    state.absences = empty.absences;
    state.internRotations = empty.internRotations || [];
    state.internEvaluations = empty.internEvaluations || [];
    state.studentEvaluations = empty.studentEvaluations || [];
    state.auditLogs = [];
    state.vacationEntitlements = [];
    setDuty({});
    state.assignments = [];
    state.anonMembers = [];
    state.anonAbsences = [];
    state.coverageRules = empty.coverageRules;
    state.settings = empty.settings;
    state.demoUserId = null;
    saveLocal();
    return false;
  }

  async function init() {
    loadLocal();
    if (App.Cloud.isConfigured() && App.Cloud.isSdkAvailable()) {
      App.Cloud.initClient();
      try {
        await openSavedSession();
      } catch (e) {
        console.warn('Não foi possível ler os dados da Cloud:', e);
        markDisconnected();
      }
    }
    notify();
    if (state.mode === 'local' && App.Backup && typeof App.Backup.maybeRunWeekly === 'function') {
      App.Backup.maybeRunWeekly();
    }
  }

  async function openSavedSession() {
    var session = await App.Cloud.getSession();
    if (session && session.user) {
      // Verificação em dois passos por concluir (v2.21.0): sem o código não há acesso aos dados.
      if (await App.Cloud.needsMfa()) state.mfaPendingUser = session.user;
      else await activateCloudSession(session.user);
    }
    return !!(session && session.user);
  }

  // (v3.0.2) Há sessão, mas os dados não chegaram (sem rede ou servidor indisponível): a app mostra «Sem ligação» e
  // volta a tentar sozinha, em vez de dizer que a pessoa não tem acesso.
  var RETRY_MS = 15000;
  var retryTimer = null;
  function markDisconnected() {
    state.mode = 'cloud';
    state.disconnected = true;
    state.cloudUser = state.cloudUser || { id: '', email: '' };
    // Nada do que está guardado neste dispositivo em Modo Local pode aparecer como se fosse da Cloud.
    state.members = [];
    state.absences = [];
    clearTimeout(retryTimer);
    retryTimer = setTimeout(function () { reconnect().catch(function () {}); }, RETRY_MS);
  }

  var reconnecting = null;
  // Nova tentativa (automática, ao voltar a rede ou pelo botão). Devolve true se os dados chegaram.
  function reconnect() {
    if (!state.disconnected) return Promise.resolve(true);
    if (reconnecting) return reconnecting;
    clearTimeout(retryTimer);
    reconnecting = (async function () {
      try {
        var found = await openSavedSession();
        if (!state.disconnected) return true;
        // Sessão terminada entretanto, ou à espera do código da verificação em dois passos: volta ao ecrã de entrada.
        var mfaUser = found ? state.mfaPendingUser : null;
        deactivateCloud();
        state.mfaPendingUser = mfaUser;
        notify();
        return true;
      } catch (e) {
        if (state.disconnected || state.mode === 'cloud') markDisconnected();
        return false;
      } finally {
        reconnecting = null;
      }
    })();
    return reconnecting;
  }
  if (global.addEventListener) {
    global.addEventListener('online', function () {
      if (state.disconnected) reconnect().catch(function () {});
      else if (state.mode === 'cloud') queueRefresh(); // sem rede, as alterações dos outros não chegaram
    });
  }

  async function activateCloudSession(user) {
    state.mfaPendingUser = null;
    App.Cloud.forgetData();
    lastDataText = null;
    state.auditFull = null;
    state.mode = 'cloud';
    state.cloudUser = user;
    try {
      await App.Cloud.claimProfile();
    } catch (e) {
      // Ignorar se já associado ou se não existir
    }
    try {
      await refreshFromCloud();
    } catch (e) {
      markDisconnected();
      notify();
      throw e;
    }
    // Conta autenticada mas sem membro ativo associado (email não registado, inativo ou Sem Acesso).
    state.cloudProfileLinked = state.members.some(function (m) {
      return m.userId === user.id && m.active !== false && m.role !== 'sem_acesso';
    });
    App.Cloud.subscribeRealtime(queueRefresh, !App.isLeadershipRole(getCurrentUser().role));
    lastSheetCheck = 0;
    autoRefreshDutySheets();
    if (App.Backup && typeof App.Backup.maybeRunWeekly === 'function') {
      App.Backup.maybeRunWeekly();
    }
  }

  function isCloudProfileLinked() {
    return state.mode !== 'cloud' || state.cloudProfileLinked !== false;
  }

  // Alterações feitas por outras pessoas (v2.21.0): juntam-se as que chegam seguidas e relêem-se só as tabelas em causa.
  // Antes, cada alteração levava todos os dispositivos a recarregar tudo. Sem «table», relê tudo.
  var refreshQueue = null;
  var refreshTimer = null;
  var refreshRunning = false;
  function queueRefresh(table) {
    refreshQueue = refreshQueue || {};
    refreshQueue[table || '*'] = true;
    if (!refreshTimer && !refreshRunning) refreshTimer = setTimeout(runQueuedRefresh, 500);
  }

  async function runQueuedRefresh() {
    refreshTimer = null;
    var tables = Object.keys(refreshQueue || {});
    refreshQueue = null;
    if (!tables.length || state.mode !== 'cloud') return;
    refreshRunning = true;
    var retry = false;
    try {
      await refreshFromCloud(tables.indexOf('*') >= 0 ? null : tables);
    } catch (e) {
      console.warn('Actualização dos dados falhou; nova tentativa dentro de 15 segundos.', e);
      retry = true;
    }
    refreshRunning = false;
    if (retry) {
      refreshQueue = refreshQueue || {};
      refreshQueue['*'] = true;
    }
    if (refreshQueue && !refreshTimer) refreshTimer = setTimeout(runQueuedRefresh, retry ? 15000 : 500);
  }

  // Impressão digital dos últimos dados lidos: se nada mudou, não se redesenha o ecrã (v3.1.0).
  var lastDataText = null;
  var syncListeners = [];

  async function refreshFromCloud(tables) {
    if (state.mode !== 'cloud') return;
    var data = await App.Cloud.fetchAllData(tables);
    if (state.mode !== 'cloud') return; // a sessão terminou durante a leitura
    var text = JSON.stringify(data);
    var unchanged = text === lastDataText && !state.disconnected;
    lastDataText = text;
    state.lastSyncAt = Date.now();
    state.disconnected = false;
    clearTimeout(retryTimer);
    // (v2.14.0) Membro Plus: as pessoas da enfermaria chegam só com o nome (diretório) e as ausências sem as notas.
    var dirMembers = (data.directoryMembers || []).map(function (m) {
      return normalizeMember(Object.assign({ role: 'membro', email: '', teamMember: true, isLimited: true }, m));
    });
    var ownIds = {};
    (data.members || []).forEach(function (m) { ownIds[m.id] = true; });
    state.members = (data.members || []).map(normalizeMember).concat(dirMembers.filter(function (m) { return !ownIds[m.id]; }));
    state.absences = (data.absences || []).concat((data.directoryAbsences || []).filter(function (a) {
      return !(data.absences || []).some(function (x) { return x.id === a.id; });
    }));
    state.internRotations = data.internRotations || [];
    state.internEvaluations = data.internEvaluations || [];
    state.studentEvaluations = data.studentEvaluations || [];
    state.auditLogs = Array.isArray(data.auditLogs) ? data.auditLogs : [];
    state.auditTotal = data.auditTotal || state.auditLogs.length;
    if (state.auditFull) {
      // O registo completo já foi pedido: juntam-se-lhe as entradas novas.
      var knownLogs = {};
      state.auditFull.forEach(function (x) { knownLogs[x.id] = true; });
      state.auditFull = state.auditLogs.filter(function (x) { return !knownLogs[x.id]; }).concat(state.auditFull);
    }
    state.wardNights = data.wardNights || [];
    state.assignments = Array.isArray(data.assignments) ? data.assignments : [];
    if (Array.isArray(data.areas) && data.areas.length) {
      state.organization = { areas: data.areas.slice(), sectors: (data.sectors || []).slice() };
      applyOrganization(data.areas, data.sectors || []);
    }
    state.anonMembers = data.anonMembers || [];
    state.anonAbsences = data.anonAbsences || [];
    state.vacationEntitlements = data.vacationEntitlements || [];
    setDuty(data);
    state.coverageRules = data.coverageRules;
    state.settings = data.settings;
    if (!unchanged) notify();
    syncListeners.forEach(function (fn) { fn(state.lastSyncAt); });
  }

  // A app volta a ser usada (v3.1.0): a janela reaparece, o computador acorda ou o separador do browser é reaberto.
  // Relê-se tudo, porque entretanto os avisos em tempo real podem ter-se perdido.
  var lastResume = 0;
  function resume() {
    if (state.mode !== 'cloud' || !state.cloudUser || Date.now() - lastResume < 3000) return;
    lastResume = Date.now();
    if (state.disconnected) reconnect().catch(function () {});
    else queueRefresh();
  }
  if (global.document && global.document.addEventListener && global.addEventListener) {
    global.document.addEventListener('visibilitychange', function () { if (!global.document.hidden) resume(); });
    global.addEventListener('focus', resume);
    global.addEventListener('pageshow', function (e) { if (e && e.persisted) resume(); });
    // Um computador que adormece com a app à vista não dispara nenhum dos eventos acima, mas o relógio dá um salto.
    var lastTick = Date.now();
    global.setInterval(function () {
      var slept = Date.now() - lastTick > 90000;
      lastTick = Date.now();
      if (slept) resume();
    }, 30000);
  }

  // Lê todo o registo de auditoria que o utilizador pode consultar (v3.1.0).
  async function loadFullAudit() {
    if (state.mode !== 'cloud' || state.auditFull) return;
    state.auditFull = await App.Cloud.fetchAuditLogs();
    state.auditTotal = state.auditFull.length;
    notify();
  }

  function setDuty(data) {
    state.dutyShifts = (data.dutyShifts || []).map(App.Duty.withUnit);
    state.dutyLinks = data.dutyLinks || [];
    state.dutySheetChanges = data.dutySheetChanges || [];
    state.dutySwaps = (data.dutySwaps || []).map(App.Duty.withUnit);
    state.dutyTeams = data.dutyTeams || [];
    state.dutyRotation = data.dutyRotation || null;
  }

  // Organização guardada neste dispositivo ou vinda de uma cópia de segurança (v2.20.0).
  function setOrganization(org) {
    var ok = org && Array.isArray(org.areas) && org.areas.length && Array.isArray(org.sectors) && org.sectors.length;
    state.organization = ok ? { areas: org.areas.slice(), sectors: org.sectors.slice() } : null;
    if (ok) applyOrganization(state.organization.areas, state.organization.sectors);
  }

  // Substitui as áreas/enfermarias por omissão pelas da base de dados (geridas pelos administradores).
  function applyOrganization(areas, sectors) {
    var toMeta = function (a) {
      var color = a.color || '#0f766e';
      return { id: a.id, name: a.name, color: color, badge: App.getAreaBadge(a.id, color) };
    };
    App.CONFIG.AREAS = areas.filter(function (a) { return a.active !== false; }).map(toMeta);
    App.CONFIG.AREAS_INACTIVE = areas.filter(function (a) { return a.active === false; }).map(toMeta);
    if (sectors.length) {
      App.CONFIG.SECTORS = sectors.filter(function (x) { return x.active !== false; }).map(function (x) {
        return { id: x.id, areaId: x.areaId || null, label: x.label || x.id, color: x.color, bg: x.bg, isCoordination: !!x.isCoordination };
      });
    }
  }

  function deactivateCloud() {
    App.Cloud.unsubscribeRealtime();
    App.Cloud.forgetData();
    state.mfaPendingUser = null;
    state.disconnected = false;
    clearTimeout(retryTimer);
    state.mode = 'local';
    state.cloudUser = null;
    state.cloudProfileLinked = null;
    state.anonMembers = [];
    state.anonAbsences = [];
    state.wardNights = [];
    state.auditFull = null;
    state.auditTotal = 0;
    lastDataText = null;
    loadLocal();
    notify();
  }

  function getCurrentUser() {
    if (state.mode === 'cloud' && state.cloudUser) {
      var byUid = state.members.find(function (m) { return m.userId === state.cloudUser.id; });
      if (byUid) return byUid;
      var email = (state.cloudUser.email || '').toLowerCase();
      var byEmail = state.members.find(function (m) { return (m.email || '').toLowerCase() === email; });
      if (byEmail) return byEmail;
      return {
        id: 'cloud-guest',
        name: state.cloudUser.email || 'Utilizador',
        email: state.cloudUser.email || '',
        sector: '',
        category: 'Outro',
        role: 'sem_acesso',
        vacationQuota: 0,
        active: true
      };
    }
    // Modo local: utilizador escolhido, senão o primeiro Administrador, senão o Administrador local.
    // (Antes usava-se o primeiro membro, o que tirava o acesso a quem acrescentava primeiro um simples membro.)
    return state.members.find(function (m) { return m.id === state.demoUserId; }) ||
      state.members.find(function (m) { return m.role === 'administrador' && m.active !== false; }) ||
      { id: 'local-coord', title: '', name: 'Administrador', email: '', sector: 'Direção', category: 'Especialista', role: 'administrador', vacationQuota: 22, active: true };
  }

  function setDemoUser(memberId) {
    state.demoUserId = memberId;
    saveLocal();
    notify();
  }

  function getMemberById(id) {
    return state.members.find(function (m) { return m.id === id; }) || null;
  }

  function recordAudit(action, entityType, entityId, sector, summary) {
    var actor = getCurrentUser();
    var actorId = actor && actor.id && actor.id !== 'local-coord' && actor.id !== 'cloud-guest' ? actor.id : null;
    var entry = {
      id: App.uuid(),
      createdAt: new Date().toISOString(),
      actorId: actorId,
      actorName: actor ? App.formatMemberName(actor) : 'Sistema',
      actorRole: actor ? (actor.role || '') : '',
      // Alterações gerais de um Administrador (sem enfermaria) ficam sem área: só os Administradores as vêem.
      sector: sector || (actor && actor.role !== 'administrador' ? actor.sector : '') || '',
      action: action,
      entityType: entityType,
      entityId: entityId || null,
      summary: summary || ''
    };
    // Em modo Cloud, é a própria base de dados que regista cada alteração (v2.21.0).
    if (state.mode === 'cloud') return entry;
    state.auditLogs = state.auditLogs || [];
    state.auditLogs.unshift(entry);
    if (state.auditLogs.length > LOCAL_AUDIT_MAX) state.auditLogs = state.auditLogs.slice(0, LOCAL_AUDIT_MAX);
    return entry;
  }

  // Pessoas da equipa (ficam de fora os utilizadores que não são membros da equipa, v2.9.0).
  function getActiveMembers() {
    return state.members.filter(function (m) {
      return m.active !== false && m.teamMember !== false && Permissions.canViewMember(m);
    });
  }

  // ---------------------------------------------------------------------------
  // Áreas e colocações por período
  // ---------------------------------------------------------------------------
  var FAR_FUTURE = '9999-12-31';
  var DIR_RULE_SECTOR = 'Direção';

  function todayISO() {
    return App.Dates.todayISO();
  }

  function addDaysISO(iso, n) {
    return App.Dates.addDaysISO(iso, n);
  }

  // Índice das colocações por pessoa (refeito quando a lista muda), para consultas rápidas por data.
  var assignIndexSrc = null;
  var assignIndexLen = -1;
  var assignIndexSig = '';
  var assignIndex = {};

  function getAssignmentIndex() {
    var list = state.assignments || [];
    var last = list.length ? list[list.length - 1] : null;
    var sig = last ? (last.id + '|' + last.sectorId + '|' + last.startDate + '|' + (last.endDate || '')) : '';
    if (list === assignIndexSrc && list.length === assignIndexLen && sig === assignIndexSig) return assignIndex;
    var idx = {};
    list.forEach(function (a) {
      if (!a || !a.memberId) return;
      (idx[a.memberId] = idx[a.memberId] || []).push(a);
    });
    Object.keys(idx).forEach(function (k) {
      idx[k].sort(function (a, b) { return a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0; });
    });
    assignIndexSrc = list;
    assignIndexLen = list.length;
    assignIndexSig = sig;
    assignIndex = idx;
    return idx;
  }

  function invalidateAssignmentIndex() {
    assignIndexSrc = null;
  }

  function getMemberAssignments(memberId) {
    return (getAssignmentIndex()[memberId] || []).slice();
  }

  // Enfermaria em que a pessoa estava colocada num dado dia (sem histórico: a enfermaria actual).
  function getMemberSectorOn(member, iso) {
    if (!member) return null;
    if (member.isAnonymous || !iso) return member.sector || null;
    var list = getAssignmentIndex()[member.id] || [];
    for (var i = list.length - 1; i >= 0; i--) {
      var a = list[i];
      if (a.startDate <= iso && (!a.endDate || a.endDate >= iso)) return a.sectorId;
    }
    return member.sector || null;
  }

  // Enfermarias em que a pessoa esteve colocada em algum dia de [fromISO, toISO].
  function getMemberSectorsInRange(member, fromISO, toISO) {
    if (!member) return [];
    var list = member.isAnonymous ? [] : (getAssignmentIndex()[member.id] || []);
    var out = [];
    list.forEach(function (a) {
      if (a.startDate <= toISO && (!a.endDate || a.endDate >= fromISO) && out.indexOf(a.sectorId) < 0) out.push(a.sectorId);
    });
    if (!out.length && member.sector) out.push(member.sector);
    return out;
  }

  // Enfermaria principal de uma pessoa num período (onde passou mais dias), preferindo as que passam no filtro.
  function getMemberMainSector(member, fromISO, toISO, filters) {
    if (!member) return null;
    var list = member.isAnonymous ? [] : (getAssignmentIndex()[member.id] || []);
    var best = null;
    var bestDays = -1;
    var bestPass = false;
    list.forEach(function (a) {
      if (!(a.startDate <= toISO && (!a.endDate || a.endDate >= fromISO))) return;
      var s0 = a.startDate > fromISO ? a.startDate : fromISO;
      var e0 = a.endDate && a.endDate < toISO ? a.endDate : toISO;
      var days = (Date.parse(e0) - Date.parse(s0)) / 86400000 + 1;
      var pass = sectorPassesFilter(filters, a.sectorId);
      if ((pass && !bestPass) || (pass === bestPass && days > bestDays)) {
        best = a.sectorId; bestDays = days; bestPass = pass;
      }
    });
    return best || member.sector || null;
  }

  // A enfermaria passa no filtro (lista de enfermarias ou enfermaria única)?
  function sectorPassesFilter(filters, sectorId) {
    if (!filters) return true;
    if (Array.isArray(filters.sectors)) return filters.sectors.indexOf(sectorId) >= 0;
    if (!App.Flt.isAll(filters.sector)) return App.Flt.match(filters.sector, sectorId);
    return true;
  }

  function hasSectorFilter(filters) {
    return !!filters && (Array.isArray(filters.sectors) || !App.Flt.isAll(filters.sector));
  }

  function memberInArea(member, areaId, fromISO, toISO) {
    if (!member || !areaId) return false;
    var list = getMemberAssignments(member.id);
    if (!list.length) return App.getSectorArea(member.sector) === areaId;
    return list.some(function (a) {
      return App.getSectorArea(a.sectorId) === areaId && a.startDate <= toISO && (!a.endDate || a.endDate >= fromISO);
    });
  }

  // Direção e Coordenações: quem lá está (com perfil de consulta da equipa) vê, só para consulta,
  // as pessoas e ausências da Direção e de todas as Coordenações. Espelha private.i_am_dir / member_in_dir.
  function isDirViewer(user) {
    return !!user && ['coordenador', 'gestor_sector', 'consulta'].indexOf(user.role) >= 0 &&
      ((user.teamMember !== false && App.isDirSector(user.sector)) || getUserScopes(user).indexOf('dir') >= 0);
  }

  // Âmbitos de acesso (v2.9.0; espelha private.get_my_areas / my_has_area / my_has_sector).
  // Um membro da equipa tem a sua enfermaria (e área); os âmbitos adicionais acrescentam
  // 'area:<id>', 'sector:<id>' ou 'dir'. Um utilizador fora da equipa só tem os âmbitos atribuídos.
  function getUserScopes(user) {
    return (user && Array.isArray(user.accessScopes)) ? user.accessScopes : [];
  }

  function getUserAreas(user) {
    if (!user) return [];
    var out = [];
    if (user.teamMember !== false) {
      var own = App.getSectorArea(user.sector);
      if (own) out.push(own);
    }
    getUserScopes(user).forEach(function (sc) {
      if (sc.indexOf('area:') === 0) {
        var a = sc.slice(5);
        if (a && out.indexOf(a) < 0) out.push(a);
      }
    });
    return out;
  }

  function userHasArea(user, areaId) {
    return !!areaId && getUserAreas(user).indexOf(areaId) >= 0;
  }

  function userHasSector(user, sectorId) {
    if (!user || !sectorId) return false;
    if (user.teamMember !== false && sectorId === user.sector) return true;
    var sc = getUserScopes(user);
    return sc.indexOf('sector:' + sectorId) >= 0 || sc.indexOf('area:' + (App.getSectorArea(sectorId) || '')) >= 0;
  }

  function memberInUserAreas(member, user, fromISO, toISO) {
    return getUserAreas(user).some(function (a) { return memberInArea(member, a, fromISO, toISO); });
  }

  function memberInDir(member, fromISO, toISO) {
    if (!member) return false;
    var list = getAssignmentIndex()[member.id] || [];
    if (!list.length) return App.isDirSector(member.sector);
    return list.some(function (a) {
      return App.isDirSector(a.sectorId) && a.startDate <= toISO && (!a.endDate || a.endDate >= fromISO);
    });
  }

  function isAdmin(user) {
    return !!user && user.role === 'administrador';
  }

  function getUserArea(user) {
    return user ? App.getSectorArea(user.sector) : null;
  }

  // O coordenador vê pessoas que estiveram na sua área nos últimos 2 anos ou que lá estarão.
  // v2.13.0: o coordenador consulta a informação integral de todas as áreas (só leitura fora da sua).
  function coordSees(user, member) {
    return !!user && user.role === 'coordenador' && !!member;
  }

  // O coordenador gere a pessoa nessas datas (na sua área e sem perfil de coordenação/administração), ou a si próprio.
  function coordManages(user, member, fromISO, toISO) {
    if (!user || user.role !== 'coordenador' || !member) return false;
    if (member.id === user.id) return true;
    if (App.isLeadershipRole(member.role)) return false;
    return memberInUserAreas(member, user, fromISO || todayISO(), toISO || fromISO || todayISO());
  }

  function coordManagesAnyTime(user, member) {
    return coordManages(user, member, addDaysISO(todayISO(), -730), FAR_FUTURE);
  }

  // (v2.14.0) Perfis que o Gestor de Sector pode atribuir e gerir no seu sector.
  var GESTOR_ROLES = ['membro_plus', 'membro', 'consulta', 'sem_acesso'];
  function gestorManages(user, member) {
    return !!(user && user.role === 'gestor_sector' && member && member.id !== user.id &&
      GESTOR_ROLES.indexOf(member.role) >= 0 && userHasSector(user, member.sector));
  }

  function getDutyAreas() {
    return (state.settings && state.settings.dutyAreas) || ['C'];
  }

  function inDutyArea(user) {
    var areas = getDutyAreas();
    return areas.some(function (a) { return userHasArea(user, a); }) ||
      App.CONFIG.SECTORS.some(function (s) { return areas.indexOf(s.areaId) >= 0 && userHasSector(user, s.id); });
  }

  // Quem decide os pedidos de uma pessoa nas datas de uma ausência.
  function decidesFor(absence) {
    var user = getCurrentUser();
    if (isAdmin(user)) return true;
    var m = getMemberById(absence.memberId);
    if (user.role === 'coordenador') return coordManages(user, m, absence.startDate, absence.endDate);
    // O Gestor de Sector decide pelas pessoas da sua enfermaria; os seus próprios pedidos vão ao Coordenador da área.
    return user.role === 'gestor_sector' && !!sameSectorMember(user, m) && m.id !== user.id;
  }

  // Estágio externo a que pertence uma ausência «Estágio» (v3.0.2).
  function getAbsenceRotation(absenceId) {
    return (state.internRotations || []).find(function (r) { return r.absenceId === absenceId; }) || null;
  }
  function assertNotFromRotation(absenceId) {
    var r = getAbsenceRotation(absenceId);
    if (r) throw new Error('Esta ausência pertence ao estágio «' + r.title + '». Altere-a ou elimine-a no próprio estágio (separador Internos).');
  }

  function sameSectorMember(user, member) {
    return !!(user && member && !App.isLeadershipRole(member.role) && userHasSector(user, member.sector));
  }

  function getAggregateActiveMembers() {
    if (!Permissions.hasAppAccess()) return [];
    var user = getCurrentUser();
    var visible = getActiveMembers();
    if (state.mode === 'cloud') {
      var anon = (state.anonMembers || []).filter(function (m) {
        return m && m.active !== false && Permissions.canViewSector(m.sector);
      });
      return visible.concat(anon);
    }
    if (user.role === 'membro') {
      var localAnon = state.members.filter(function (m) {
        return m && m.active !== false && m.teamMember !== false && !App.isLeadershipRole(m.role) && m.sector === user.sector && m.id !== user.id;
      }).map(function (m) {
        return {
          id: m.id,
          sector: m.sector,
          category: m.category,
          stayStartDate: m.stayStartDate || null,
          stayEndDate: m.stayEndDate || null,
          active: true,
          isAnonymous: true
        };
      });
      return visible.concat(localAnon);
    }
    return visible;
  }

  // Membro Plus: vê o motivo das ausências dos colegas (v3.0.1), mas não as notas.
  // Na Cloud a base de dados já as entrega assim; em Modo Local aplica-se aqui a mesma regra.
  function limitedAbsence(a) {
    return Object.assign({}, a, { notes: '', decisionNote: '', isMasked: true });
  }
  function absencesForViewer() {
    var user = getCurrentUser();
    if (state.mode !== 'cloud' && user && user.role === 'membro_plus') {
      // (v3.1.0) De cada colega, só as ausências dos períodos em que esteve na enfermaria.
      return state.absences.filter(function (a) {
        return a.memberId === user.id || getMemberSectorsInRange(getMemberById(a.memberId), a.startDate, a.endDate).some(function (s) { return userHasSector(user, s); });
      }).map(function (a) { return a.memberId === user.id ? a : limitedAbsence(a); });
    }
    if (state.mode !== 'cloud' && user && user.role === 'consulta') {
      return state.absences.map(function (a) {
        return a.memberId === user.id ? a : Object.assign({}, a, { notes: '', decisionNote: '', change: a.change ? Object.assign({}, a.change, { note: '' }) : null });
      });
    }
    return state.absences;
  }
  function limitedMember(m) {
    var isTrainee = App.isInternCategory ? (App.isInternCategory(m.category) || App.isStudentCategory(m.category)) : false;
    return Object.assign({}, m, {
      email: '', specialty: '', vacationQuota: 0, tutorId: null, originService: '', trainingNotes: '', internYear: '',
      curricularYear: '', userId: null, isLimited: true,
      mecanografico: isTrainee ? m.mecanografico : '', omNumber: isTrainee ? m.omNumber : '',
      studentNumber: App.isStudentCategory(m.category) ? m.studentNumber : '', medicalSchool: App.isStudentCategory(m.category) ? m.medicalSchool : ''
    });
  }
  // Pessoa tal como o utilizador a pode ver (Membro Plus em Modo Local: só o nome e a identificação de formandos).
  function viewMember(m) {
    if (!m || state.mode === 'cloud') return m;
    var user = getCurrentUser();
    return user && user.role === 'membro_plus' && m.id !== user.id ? limitedMember(m) : m;
  }
  // Estado tal como o utilizador o pode ver (para as vistas). Só difere do estado interno para o Membro Plus e o perfil Consulta em Modo Local.
  function getViewState() {
    var user = getCurrentUser();
    if (state.mode === 'cloud' || !user) return state;
    if (user.role === 'consulta') {
      return Object.assign({}, state, {
        absences: absencesForViewer(),
        vacationEntitlements: state.vacationEntitlements.map(function (v) { return v.memberId === user.id ? v : Object.assign({}, v, { proposedNote: '', decisionNote: '' }); })
      });
    }
    if (user.role !== 'membro_plus') return state;
    return Object.assign({}, state, {
      members: state.members.map(function (m) { return m.id === user.id ? m : limitedMember(m); }),
      absences: absencesForViewer(),
      internEvaluations: [],
      studentEvaluations: []
    });
  }

  function getAggregateAbsencePool() {
    if (!Permissions.hasAppAccess()) return [];
    var user = getCurrentUser();
    if (state.mode === 'cloud') {
      return state.absences.concat(state.anonAbsences || []);
    }
    if (user.role !== 'membro') {
      return absencesForViewer();
    }
    return state.absences.map(function (a) {
      if (a.memberId === user.id) return a;
      var col = getMemberById(a.memberId);
      if (col && col.active !== false && !App.isLeadershipRole(col.role) && col.sector === user.sector) {
        // (v2.20.0) Sem o motivo: numa enfermaria pequena, a categoria e as datas bastariam para identificar a pessoa.
        return Object.assign(limitedAbsence(a), { reason: 'Ausência', isAnonymous: true });
      }
      return a;
    });
  }

  // Motor de Permissões (espelha as regras RLS de supabase/schema.sql)
  var Permissions = {
    hasAppAccess: function () {
      var role = getCurrentUser().role;
      return !!role && !App.isNoAccessRole(role);
    },
    isAdmin: function () {
      return isAdmin(getCurrentUser());
    },
    isCoordinator: function () {
      return getCurrentUser().role === 'coordenador';
    },
    getMyArea: function () {
      return getUserArea(getCurrentUser());
    },
    getMyAreas: function () {
      return getUserAreas(getCurrentUser());
    },
    hasArea: function (areaId) {
      return userHasArea(getCurrentUser(), areaId);
    },
    canViewSector: function (sectorId) {
      if (!Permissions.hasAppAccess()) return false;
      var user = getCurrentUser();
      if (isAdmin(user)) return true;
      if (isDirViewer(user) && App.isDirSector(sectorId)) return true;
      if (user.role === 'coordenador') return !!sectorId;
      return userHasSector(user, sectorId);
    },
    getVisibleSectors: function () {
      if (!Permissions.hasAppAccess()) return [];
      var user = getCurrentUser();
      if (isAdmin(user)) return App.CONFIG.SECTORS.slice();
      var dir = isDirViewer(user);
      if (user.role === 'coordenador') return App.CONFIG.SECTORS.slice();
      return App.CONFIG.SECTORS.filter(function (s) { return userHasSector(user, s.id) || (dir && App.isDirSector(s.id)); });
    },
    getVisibleAreas: function () {
      if (!Permissions.hasAppAccess()) return [];
      var user = getCurrentUser();
      if (isAdmin(user) || user.role === 'coordenador') return (App.CONFIG.AREAS || []).slice();
      var areas = getUserAreas(user);
      return (App.CONFIG.AREAS || []).filter(function (a) { return areas.indexOf(a.id) >= 0; });
    },
    canViewServiceOverview: function () {
      var user = getCurrentUser();
      return isAdmin(user) || user.role === 'coordenador';
    },
    canViewMember: function (member) {
      if (!member || member.isAnonymous || !Permissions.hasAppAccess()) return false;
      var user = getCurrentUser();
      if (isAdmin(user)) return true;
      if (member.id === user.id) return true;
      if (isDirViewer(user) && memberInDir(member, addDaysISO(todayISO(), -730), FAR_FUTURE)) return true;
      if (user.role === 'coordenador') return coordSees(user, member);
      if (App.isLeadershipRole(member.role) || !userHasSector(user, member.sector)) return false;
      if (user.role === 'gestor_sector' || user.role === 'consulta' || user.role === 'membro_plus') return true;
      return false;
    },
    canViewAbsence: function (absence) {
      if (!absence) return false;
      if (absence.isAnonymous) return false;
      var user = getCurrentUser();
      var m = getMemberById(absence.memberId);
      if (isDirViewer(user) && m && memberInDir(m, absence.startDate, absence.endDate)) return true;
      if (user.role === 'coordenador' && m) return true;
      return Permissions.canViewMember(m);
    },
    canManageTeam: function () {
      var role = getCurrentUser().role;
      return role === 'administrador' || role === 'coordenador' || role === 'gestor_sector';
    },
    // (v2.14.0) Análises: não disponíveis para Membro Plus e Membro Clássico.
    canViewAnalyticsTab: function () {
      if (!Permissions.hasAppAccess()) return false;
      var role = getCurrentUser().role;
      return role !== 'membro' && role !== 'membro_plus';
    },
    // (v2.14.0) Avaliações de Internos e Alunos: o Membro Plus não as vê.
    canViewEvaluations: function () {
      if (!Permissions.hasAppAccess()) return false;
      var role = getCurrentUser().role;
      return role !== 'membro_plus';
    },
    // (v2.14.0) O Membro Plus vê as pessoas da enfermaria só pelo nome e as ausências sem motivo.
    isLimitedViewer: function () {
      return getCurrentUser().role === 'membro_plus';
    },
    // Pode criar/alterar esta pessoa (ficha, colocações)? O servidor confirma a área e o perfil.
    canManageMember: function (member) {
      var user = getCurrentUser();
      if (isAdmin(user)) return true;
      if (!member) return user.role === 'coordenador' || user.role === 'gestor_sector';
      if (user.role === 'gestor_sector') return gestorManages(user, member);
      return coordManages(user, member, todayISO(), todayISO());
    },
    canManageAssignments: function (member) {
      var user = getCurrentUser();
      if (isAdmin(user)) return true;
      return !!member && member.id !== user.id && coordManagesAnyTime(user, member);
    },
    // Perfis que o utilizador pode atribuir a outras pessoas
    getAssignableRoles: function () {
      var user = getCurrentUser();
      var all = Object.keys(App.CONFIG.ROLES);
      if (isAdmin(user)) return all;
      if (user.role === 'coordenador') return all.filter(function (r) { return !App.isLeadershipRole(r); });
      if (user.role === 'gestor_sector') return all.filter(function (r) { return GESTOR_ROLES.indexOf(r) >= 0; });
      return [];
    },
    // Enfermarias onde o utilizador pode colocar pessoas
    getAssignableSectors: function () {
      var user = getCurrentUser();
      if (isAdmin(user)) return App.CONFIG.SECTORS.slice();
      if (user.role === 'coordenador') {
        return App.CONFIG.SECTORS.filter(function (s) { return userHasArea(user, s.areaId); });
      }
      if (user.role === 'gestor_sector') {
        return App.CONFIG.SECTORS.filter(function (s) { return userHasSector(user, s.id); });
      }
      return [];
    },
    canManageSettings: function () {
      // Feriados, definições gerais, áreas e enfermarias: só administradores
      return isAdmin(getCurrentUser());
    },
    canManageCoverageRules: function (sectorId) {
      var user = getCurrentUser();
      if (isAdmin(user)) return true;
      if (user.role !== 'coordenador') return false;
      return sectorId ? userHasArea(user, App.getSectorArea(sectorId)) : true;
    },
    canCreateAbsence: function () {
      if (!Permissions.hasAppAccess()) return false;
      var role = getCurrentUser().role;
      return App.isLeadershipRole(role) || role === 'gestor_sector' || App.isMemberRole(role);
    },
    canCreateForMember: function (targetMemberId, fromISO, toISO) {
      var user = getCurrentUser();
      var m = getMemberById(targetMemberId);
      if (isAdmin(user)) return true;
      if (user.role === 'coordenador') {
        return fromISO ? coordManages(user, m, fromISO, toISO) : coordManagesAnyTime(user, m);
      }
      if (user.role === 'gestor_sector') return sameSectorMember(user, m) || targetMemberId === user.id;
      if (App.isMemberRole(user.role)) return targetMemberId === user.id;
      return false;
    },
    canEditAbsence: function (absence) {
      var user = getCurrentUser();
      if (!absence || absence.isAnonymous) return false;
      // (v3.0.2) A ausência de um estágio externo altera-se e apaga-se no próprio estágio, para nunca ficarem desencontrados.
      if (getAbsenceRotation(absence.id)) return false;
      if (isAdmin(user)) return true;
      var m = getMemberById(absence.memberId);
      if (user.role === 'coordenador' && coordManages(user, m, absence.startDate, absence.endDate)) return true;
      // (v2.20.0) As ausências do próprio Gestor seguem a regra geral: só as pode alterar enquanto pendentes.
      if (user.role === 'gestor_sector' && sameSectorMember(user, m) && m.id !== user.id) return true;
      return absence.memberId === user.id && absence.status === 'pendente';
    },
    canDeleteAbsence: function (absence) {
      return Permissions.canEditAbsence(absence);
    },
    canApproveAbsence: function (absence) {
      return !!absence && !absence.isAnonymous && absence.status === 'pendente' && decidesFor(absence);
    },
    // Pedidos para cancelar ou alterar ausências aprovadas (v2.22.0): decide quem pode aprovar a ausência.
    canDecideChange: function (absence) {
      return !!absence && !absence.isAnonymous && absence.status === 'aprovada' && !!absence.change && decidesFor(absence);
    },
    canRequestChange: function (absence) {
      return !!absence && !absence.isAnonymous && absence.memberId === getCurrentUser().id && absence.status === 'aprovada' &&
        absence.reason !== 'Estágio' && !Permissions.canEditAbsence(absence);
    },
    // Escalas de urgência (v2.23.0), nas áreas escolhidas pelos Administradores (piloto: Área C).
    canViewDuty: function () {
      if (!Permissions.hasAppAccess()) return false;
      // (v3.1.0) Os Coordenadores de todas as áreas consultam as escalas; só alteram as da sua área (canManageDuty).
      return App.isLeadershipRole(getCurrentUser().role) || inDutyArea(getCurrentUser());
    },
    canSeeAllDuty: function () {
      var user = getCurrentUser();
      return isAdmin(user) || user.role === 'coordenador' || (user.role === 'gestor_sector' && inDutyArea(user));
    },
    canManageDuty: function () {
      var user = getCurrentUser();
      return isAdmin(user) || (user.role === 'coordenador' && inDutyArea(user));
    },
    // Equipas da Urgência Externa: quem gere a ficha da pessoa.
    canManageDutyTeams: function (memberId, fromISO, toISO) {
      var user = getCurrentUser();
      var m = getMemberById(memberId);
      return !!m && (isAdmin(user) || coordManages(user, m, fromISO || todayISO(), toISO || FAR_FUTURE) || gestorManages(user, m));
    },
    canManageVacationDays: function (memberId, year) {
      var user = getCurrentUser();
      return isAdmin(user) || coordManages(user, getMemberById(memberId), year + '-01-01', year + '-12-31');
    },
    canViewApprovalsTab: function () {
      if (!Permissions.hasAppAccess()) return false;
      var role = getCurrentUser().role;
      return role !== 'consulta';
    },
    canViewInternsTab: function () {
      if (!Permissions.hasAppAccess()) return false;
      var role = getCurrentUser().role;
      return role !== 'membro';
    },
    canManageInterns: function () {
      var role = getCurrentUser().role;
      return App.isLeadershipRole(role) || role === 'gestor_sector';
    },
    canViewStudentsTab: function () {
      if (!Permissions.hasAppAccess()) return false;
      var role = getCurrentUser().role;
      return role !== 'membro';
    },
    canManageStudents: function () {
      var role = getCurrentUser().role;
      return App.isLeadershipRole(role) || role === 'gestor_sector';
    },
    canManageStudentEvaluation: function (memberId) {
      return Permissions.canManageEvaluation(memberId);
    },
    canManageRotation: function (memberId) {
      var user = getCurrentUser();
      if (isAdmin(user)) return true;
      var m = getMemberById(memberId);
      if (user.role === 'coordenador') return !!m && m.id !== user.id && coordManagesAnyTime(user, m);
      // (v2.20.0) Um estágio externo cria uma ausência já aprovada: o Gestor não regista os seus próprios estágios.
      if (user.role === 'gestor_sector') return sameSectorMember(user, m) && m.id !== user.id;
      return false;
    },
    canManageEvaluation: function (memberId) {
      return Permissions.canManageRotation(memberId);
    },
    getAllowedTargetMembers: function () {
      var user = getCurrentUser();
      var active = getActiveMembers();
      if (isAdmin(user)) return active;
      if (user.role === 'coordenador') {
        return active.filter(function (m) { return coordManagesAnyTime(user, m); });
      }
      if (user.role === 'gestor_sector') {
        return active.filter(function (m) { return sameSectorMember(user, m) || m.id === user.id; });
      }
      if (App.isMemberRole(user.role)) {
        return active.filter(function (m) { return m.id === user.id; });
      }
      return [];
    }
  };

  // ---------------------------------------------------------------------------
  // Ausências sobrepostas (v2.20.0; espelha private.check_absence_overlap)
  // ---------------------------------------------------------------------------
  // Duas ausências da mesma pessoa colidem se tiverem dias em comum e o mesmo turno (ou uma for de dia completo).
  // Excepção: um estágio pode coincidir com outra ausência (por exemplo, férias gozadas durante um estágio externo).
  function findOverlappingAbsence(rec, pool) {
    if (!rec || !rec.memberId || !rec.startDate || !rec.endDate || rec.status === 'rejeitada') return null;
    var period = rec.period || 'full';
    return (pool || state.absences).find(function (a) {
      var aPeriod = a.period || 'full';
      return a.id !== rec.id && a.memberId === rec.memberId && a.status !== 'rejeitada' &&
        a.startDate <= rec.endDate && a.endDate >= rec.startDate &&
        (period === 'full' || aPeriod === 'full' || period === aPeriod) &&
        (a.reason === 'Estágio') === (rec.reason === 'Estágio') &&
        !(isSickness(rec.reason) && a.reason === 'Férias');
    }) || null;
  }

  // ---------------------------------------------------------------------------
  // Baixa durante as férias (v3.1.0)
  // ---------------------------------------------------------------------------
  // A baixa regista-se por cima das férias e a app pede a correção: encurtar ou dividir as férias, para devolver os dias.
  function isSickness(reason) { return (App.CONFIG.SICKNESS_REASONS || []).indexOf(reason) >= 0; }

  // Férias com dias de baixa: [{ vacation, sick, canFix }]. «canFix»: o utilizador pode corrigi-las já.
  function getSickVacations(memberId) {
    var user = getCurrentUser();
    if (!Permissions.hasAppAccess() || user.role === 'membro_plus' && memberId !== user.id) return [];
    var sick = {};
    state.absences.forEach(function (a) {
      if (isSickness(a.reason) && a.status !== 'rejeitada' && !a.isMasked && (!memberId || a.memberId === memberId)) (sick[a.memberId] = sick[a.memberId] || []).push(a);
    });
    var out = [];
    state.absences.forEach(function (v) {
      if (v.reason !== 'Férias' || v.status === 'rejeitada' || !sick[v.memberId]) return;
      sick[v.memberId].forEach(function (b) {
        var samePeriod = (v.period || 'full') === 'full' || (b.period || 'full') === 'full' || v.period === b.period;
        if (!samePeriod || v.startDate > b.endDate || v.endDate < b.startDate || !Permissions.canViewAbsence(v)) return;
        out.push({ vacation: v, sick: b, canFix: v.status === 'aprovada' && b.status === 'aprovada' && (b.period || 'full') === 'full' && Permissions.canEditAbsence(v) });
      });
    });
    return out.sort(function (x, y) { return x.vacation.startDate.localeCompare(y.vacation.startDate); });
  }

  // Férias por corrigir pelo utilizador (a baixa já está aprovada).
  function getSickVacationsToFix() {
    return getSickVacations().filter(function (x) { return x.sick.status === 'aprovada' && Permissions.canEditAbsence(x.vacation); });
  }

  // Como ficam as férias sem os dias da baixa: [{ start, end }] (vazio = nada sobra).
  function vacationWithoutSick(v, b) {
    var out = [];
    if (v.startDate < b.startDate) out.push({ start: v.startDate, end: addDaysISO(b.startDate, -1) });
    if (v.endDate > b.endDate) out.push({ start: addDaysISO(b.endDate, 1), end: v.endDate });
    return out;
  }

  async function correctSickVacation(vacationId, sickId) {
    var hit = getSickVacations().find(function (x) { return x.vacation.id === vacationId && x.sick.id === sickId; });
    if (!hit) throw new Error('Estas férias já não precisam desta correção.');
    if (!hit.canFix) throw new Error('Sem permissão para corrigir estas férias, ou a baixa ainda não está aprovada.');
    if (state.mode === 'cloud') {
      await App.Cloud.correctSickVacation(vacationId, sickId);
      await refreshFromCloud(['absences']);
      return;
    }
    var v = hit.vacation;
    var parts = vacationWithoutSick(v, hit.sick);
    if (!parts.length) {
      Object.assign(v, { status: 'rejeitada', cancelledAt: new Date().toISOString(), decidedAt: new Date().toISOString(), change: null,
        decisionNote: 'Canceladas: os dias foram substituídos por outra ausência.' });
    } else {
      if (parts[1]) state.absences.unshift(Object.assign({}, v, { id: App.uuid(), startDate: parts[1].start, endDate: parts[1].end, change: null }));
      Object.assign(v, { startDate: parts[0].start, endDate: parts[0].end });
    }
    var m = getMemberById(v.memberId);
    recordAudit('editar', 'ausencia', v.id, m ? m.sector : '', 'Férias corrigidas por causa de uma baixa: ' + (m ? App.formatMemberName(m) : v.memberId));
    saveLocal();
    notify();
  }

  // ---------------------------------------------------------------------------
  // Descanso após a noite de urgência (v3.1.0)
  // ---------------------------------------------------------------------------
  // Quem saiu de uma noite não conta como presente nesse dia, se for útil. Não é uma ausência registada: não gasta dias,
  // não aparece nas listas de ausências nem entra nas taxas de absentismo.
  var NIGHT_REST = 'Descanso após a noite';
  var nightCache = null;

  // Quem fez a noite de «iso». Quem não vê a escala completa recebe da base de dados só as noites da sua enfermaria.
  function nightWorkersOn(iso) {
    var month = iso.slice(0, 7);
    nightCache = nightCache || {};
    if (!nightCache[month]) {
      if (state.mode === 'cloud' && !Permissions.canSeeAllDuty()) {
        nightCache[month] = {};
        (state.wardNights || []).forEach(function (n) {
          if (n.date.slice(0, 7) !== month) return;
          var day = nightCache[month][n.date] = nightCache[month][n.date] || [];
          if (day.indexOf(n.memberId) < 0) day.push(n.memberId);
        });
      } else {
        nightCache[month] = App.Duty.nightWorkers(month + '-01', D.addDaysISO(D.addDaysISO(month + '-01', 32).slice(0, 7) + '-01', -1));
      }
    }
    return nightCache[month][iso] || [];
  }

  // Descansos de um dia útil, no formato de uma ausência.
  function getNightRestOnDay(iso) {
    if (!D.isWorkingDay(iso, state.settings.customHolidays || [])) return [];
    var user = getCurrentUser();
    return nightWorkersOn(D.addDaysISO(iso, -1)).map(function (id) {
      var anon = user.role === 'membro' && id !== user.id;
      return { id: 'descanso:' + id + ':' + iso, memberId: id, startDate: iso, endDate: iso, period: 'full', reason: anon ? 'Ausência' : NIGHT_REST,
        status: 'aprovada', notes: '', isNightRest: true, isAnonymous: anon };
    });
  }

  function overlapMessage(a) {
    var st = (App.CONFIG.STATUSES[a.status] || {}).label || a.status;
    return 'Já existe uma ausência nestas datas: ' + a.reason + ', de ' + D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate) +
      ' (' + String(st).toLowerCase() + '). Altere as datas ou corrija primeiro o registo existente.';
  }

  // Edição simultânea (v2.21.0): o registo mudou desde que a janela foi aberta? A base de dados faz a mesma verificação;
  // aqui evita-se começar uma gravação em vários passos que iria falhar a meio.
  function revisionOf(payload, existing) {
    var opened = payload.revision !== undefined ? payload.revision : (existing && existing.revision);
    if (existing && opened > 0 && existing.revision > opened) {
      throw new Error('Outra pessoa alterou este registo enquanto o editava. Os dados já foram atualizados: feche esta janela, abra-a de novo, confirme o que mudou e volte a gravar.');
    }
    return opened || 0;
  }

  // Só se verifica quando a alteração pode criar uma sobreposição: um registo antigo já sobreposto continua a poder
  // ser aprovado, rejeitado ou anotado.
  function assertNoOverlap(rec, before) {
    var touched = !before || before.memberId !== rec.memberId || before.startDate !== rec.startDate || before.endDate !== rec.endDate ||
      (before.period || 'full') !== (rec.period || 'full') || before.reason !== rec.reason || before.status === 'rejeitada';
    if (!touched) return;
    var clash = findOverlappingAbsence(rec);
    if (clash) throw new Error(overlapMessage(clash));
  }

  // Conta cada meio-dia de cada pessoa uma só vez, mesmo que haja registos sobrepostos.
  // Devolve a fracção do dia (0, 0,5 ou 1) ainda não contada e marca-a como contada.
  function takeDay(taken, key, period) {
    var bits = period === 'morning' ? 1 : (period === 'afternoon' ? 2 : 3);
    var free = bits & ~(taken[key] || 0);
    taken[key] = (taken[key] || 0) | bits;
    return ((free & 1) + ((free >> 1) & 1)) * 0.5;
  }

  // Mutações
  async function saveAbsence(payload) {
    var user = getCurrentUser();
    var isNew = !payload.id;
    var existing = null;
    if (isNew && !Permissions.canCreateForMember(payload.memberId)) {
      throw new Error('Sem permissão para registar ausência para este membro.');
    }
    if (!isNew) {
      assertNotFromRotation(payload.id);
      existing = state.absences.find(function (a) { return a.id === payload.id; });
      if (!existing || !Permissions.canEditAbsence(existing)) {
        throw new Error('Sem permissão para editar esta ausência.');
      }
    }
    if (!payload.startDate || !payload.endDate || payload.startDate > payload.endDate) {
      throw new Error('O intervalo de datas é inválido.');
    }

    var targetMember = getMemberById(payload.memberId);
    if (targetMember && targetMember.teamMember === false) {
      throw new Error('Esta pessoa é um utilizador fora da equipa e não regista ausências.');
    }
    var status = payload.status;
    if (isNew) {
      if (App.isLeadershipRole(user.role)) {
        status = payload.status || 'aprovada';
      } else if (user.role === 'gestor_sector') {
        // (v3.0.2) Vale para todas as enfermarias que o Gestor gere, não só para a sua.
        status = (targetMember && targetMember.id !== user.id && sameSectorMember(user, targetMember))
          ? (payload.status || 'aprovada')
          : 'pendente';
      } else {
        status = 'pendente';
      }
    } else if (App.isMemberRole(user.role) || (user.role === 'gestor_sector' && existing.memberId === user.id)) {
      status = 'pendente';
    } else {
      // (v2.20.0) Sem estado indicado (Gestor de Sector), mantém-se o que estava: editar não anula a decisão.
      status = payload.status || existing.status;
    }
    // A nota e a data da decisão só deixam de valer se o estado mudar.
    var decisionNote = payload.decisionNote || '';
    var decidedAt = payload.decidedAt || null;
    if (existing && status === existing.status) {
      decisionNote = payload.decisionNote !== undefined ? payload.decisionNote : (existing.decisionNote || '');
      decidedAt = payload.decidedAt || existing.decidedAt || null;
    } else if (existing && status !== 'pendente') {
      decidedAt = payload.decidedAt || new Date().toISOString();
    }

    var record = {
      id: payload.id || App.uuid(),
      memberId: payload.memberId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      period: payload.period || 'full',
      reason: payload.reason || 'Férias',
      status: status,
      notes: (payload.notes || '').trim(),
      decisionNote: decisionNote,
      decidedAt: decidedAt,
      // Uma ausência que deixa de estar aprovada ou cancelada perde o pedido e a marca respectivos (v2.22.0).
      change: existing && status === 'aprovada' ? existing.change || null : null,
      cancelledAt: existing && status === 'rejeitada' ? existing.cancelledAt || null : null,
      createdAt: existing ? existing.createdAt || null : new Date().toISOString(),
      revision: revisionOf(payload, existing)
    };
    assertNoOverlap(record, existing);

    if (state.mode === 'cloud') {
      record = await App.Cloud.upsertAbsence(record);
    }

    var idx = state.absences.findIndex(function (a) { return a.id === record.id; });
    var wasNew = idx < 0;
    if (idx >= 0) state.absences[idx] = record;
    else state.absences.unshift(record);

    var mName = targetMember ? App.formatMemberName(targetMember) : record.memberId;
    recordAudit(
      wasNew ? 'criar' : 'editar',
      'ausencia',
      record.id,
      targetMember ? targetMember.sector : '',
      (wasNew ? 'Nova ausência: ' : 'Ausência atualizada: ') + mName + ' · ' + record.reason + ' (' + D.formatDatePT(record.startDate) + ' a ' + D.formatDatePT(record.endDate) + ', ' + record.status + ')'
    );
    saveLocal();
    notify();
    if (wasNew && record.status === 'pendente') maybeNotifyAbsence(record.id, 'novo');
    return record;
  }

  // Notificações por e-mail (v2.18.0): só em modo Cloud e se um Administrador as tiver ligado.
  function maybeNotifyAbsence(id, event) {
    if (state.mode !== 'cloud' || !(state.settings && state.settings.emailNotifications)) return;
    if (App.Cloud && typeof App.Cloud.notifyAbsence === 'function') App.Cloud.notifyAbsence(id, event);
  }

  async function decideAbsence(id, newStatus, decisionNote) {
    var existing = state.absences.find(function (a) { return a.id === id; });
    if (!existing) throw new Error('Registo não encontrado.');
    if (!Permissions.canApproveAbsence(existing)) {
      throw new Error('Sem permissão para aprovar/rejeitar este pedido.');
    }
    var updated = Object.assign({}, existing, {
      status: newStatus,
      decisionNote: (decisionNote || '').trim(),
      decidedAt: new Date().toISOString()
    });
    if (state.mode === 'cloud') {
      updated = await App.Cloud.upsertAbsence(updated);
    }
    var idx = state.absences.findIndex(function (a) { return a.id === id; });
    if (idx >= 0) state.absences[idx] = updated;
    var decMember = getMemberById(updated.memberId);
    recordAudit(
      newStatus === 'aprovada' ? 'aprovar' : 'rejeitar',
      'ausencia',
      updated.id,
      decMember ? decMember.sector : '',
      (newStatus === 'aprovada' ? 'Aprovada ausência de ' : 'Rejeitada ausência de ') +
        (decMember ? App.formatMemberName(decMember) : updated.memberId) +
        ' (' + D.formatDatePT(updated.startDate) + ' a ' + D.formatDatePT(updated.endDate) + ')' +
        (updated.decisionNote ? ' · Nota: ' + updated.decisionNote : '')
    );
    saveLocal();
    notify();
    if (newStatus === 'aprovada' || newStatus === 'rejeitada') maybeNotifyAbsence(updated.id, 'decisao');
    return updated;
  }

  async function deleteAbsence(id) {
    assertNotFromRotation(id);
    var existing = state.absences.find(function (a) { return a.id === id; });
    if (!existing || !Permissions.canDeleteAbsence(existing)) {
      throw new Error('Sem permissão para eliminar esta ausência.');
    }
    if (state.mode === 'cloud') {
      await App.Cloud.deleteAbsence(id);
    }
    var delMember = getMemberById(existing.memberId);
    state.absences = state.absences.filter(function (a) { return a.id !== id; });
    recordAudit(
      'eliminar',
      'ausencia',
      id,
      delMember ? delMember.sector : '',
      'Eliminada ausência de ' + (delMember ? App.formatMemberName(delMember) : existing.memberId) + ' (' + D.formatDatePT(existing.startDate) + ' a ' + D.formatDatePT(existing.endDate) + ')'
    );
    saveLocal();
    notify();
  }

  async function saveMember(payload) {
    if (!Permissions.canManageTeam()) {
      throw new Error('Apenas Administradores, Coordenadores e Gestores de Sector podem gerir a equipa.');
    }
    if (!payload.name || !payload.name.trim()) {
      throw new Error('O nome é obrigatório.');
    }
    if (payload.role && !App.CONFIG.ROLES[payload.role]) {
      throw new Error('Perfil de acesso desconhecido: ' + payload.role + '.');
    }
    if (payload.sector && !App.CONFIG.SECTORS.some(function (s) { return s.id === payload.sector; })) {
      throw new Error('Enfermaria desconhecida: ' + payload.sector + '.');
    }
    var actor = getCurrentUser();
    var prevMember = payload.id ? getMemberById(payload.id) : null;
    if (prevMember && !Permissions.canManageMember(prevMember)) {
      throw new Error('Sem permissão para alterar esta pessoa (fora da sua área ou com perfil de gestão).');
    }
    if (!isAdmin(actor)) {
      var editingSelf = prevMember && prevMember.id === actor.id;
      if (editingSelf) {
        if ((payload.role || prevMember.role) !== prevMember.role) {
          throw new Error('Não pode alterar o seu próprio perfil.');
        }
        if (App.getSectorArea(payload.sector) !== App.getSectorArea(prevMember.sector)) {
          throw new Error('Não pode mudar-se para outra área.');
        }
      } else {
        if (Permissions.getAssignableRoles().indexOf(payload.role || 'membro') < 0) {
          throw new Error('Não pode atribuir o perfil «' + ((App.CONFIG.ROLES[payload.role] || {}).label || payload.role) + '».');
        }
        var allowedSectors = Permissions.getAssignableSectors().map(function (x) { return x.id; });
        if (allowedSectors.indexOf(payload.sector) < 0) {
          throw new Error(actor.role === 'gestor_sector'
            ? 'Só pode colocar pessoas no seu sector. As transferências para outras enfermarias são feitas pelo Coordenador da área.'
            : 'Só pode colocar pessoas em enfermarias da sua área. Para mudar alguém de área, use o histórico de colocações.');
        }
      }
    }
    var stayStart = payload.stayStartDate ? String(payload.stayStartDate).trim() : null;
    var stayEnd = payload.stayEndDate ? String(payload.stayEndDate).trim() : null;
    if (stayStart && stayEnd && stayEnd < stayStart) {
      throw new Error('A data de fim do período de permanência deve ser igual ou posterior à data de início.');
    }
    var prev = payload.id ? state.members.find(function (m) { return m.id === payload.id; }) : null;
    var record = normalizeMember({
      id: payload.id || App.uuid(),
      revision: revisionOf(payload, prev),
      userId: payload.userId || null,
      title: payload.title != null ? String(payload.title).trim() : '',
      name: payload.name.trim(),
      email: (payload.email || '').trim().toLowerCase(),
      sector: payload.sector,
      category: payload.category,
      specialty: payload.specialty || App.CONFIG.DEFAULT_SPECIALTY,
      mecanografico: payload.mecanografico !== undefined ? String(payload.mecanografico || '').trim() : (prev ? (prev.mecanografico || '') : ''),
      omNumber: payload.omNumber !== undefined ? String(payload.omNumber || '').trim() : (prev ? (prev.omNumber || '') : ''),
      medicalSchool: payload.medicalSchool !== undefined ? String(payload.medicalSchool || '').trim() : (prev ? (prev.medicalSchool || '') : ''),
      studentNumber: payload.studentNumber !== undefined ? String(payload.studentNumber || '').trim() : (prev ? (prev.studentNumber || '') : ''),
      curricularYear: payload.curricularYear !== undefined ? String(payload.curricularYear || '').trim() : (prev ? (prev.curricularYear || '') : ''),
      role: payload.role || 'membro',
      vacationQuota: Number(payload.vacationQuota != null ? payload.vacationQuota : 22),
      stayStartDate: stayStart || null,
      stayEndDate: stayEnd || null,
      internYear: payload.internYear !== undefined ? String(payload.internYear || '').trim() : (prev ? prev.internYear : ''),
      internStartDate: payload.internStartDate !== undefined ? (payload.internStartDate || null) : (prev ? prev.internStartDate : null),
      tutorId: payload.tutorId !== undefined ? (payload.tutorId || null) : (prev ? prev.tutorId : null),
      originService: payload.originService !== undefined ? String(payload.originService || '').trim() : (prev ? prev.originService : ''),
      trainingNotes: payload.trainingNotes !== undefined ? String(payload.trainingNotes || '').trim() : (prev ? prev.trainingNotes : ''),
      teamMember: payload.teamMember !== undefined ? payload.teamMember !== false : (prev ? prev.teamMember !== false : true),
      jobTitle: payload.jobTitle !== undefined ? String(payload.jobTitle || '').trim() : (prev ? (prev.jobTitle || '') : ''),
      invitedAt: prev ? (prev.invitedAt || null) : null,
      accessScopes: payload.accessScopes !== undefined ? normalizeScopes(payload.accessScopes) : (prev ? (prev.accessScopes || []) : []),
      active: payload.active !== false
    });
    var scopesChanged = JSON.stringify(record.accessScopes || []) !== JSON.stringify((prev && prev.accessScopes) || []);
    if (!isAdmin(actor) && (scopesChanged || record.teamMember !== (prev ? prev.teamMember !== false : true) || (record.jobTitle || '') !== ((prev && prev.jobTitle) || ''))) {
      throw new Error('Apenas um Administrador altera o tipo de utilizador, a função ou os âmbitos de acesso.');
    }
    if (record.teamMember === false && !(record.accessScopes || []).length && record.role !== 'administrador') {
      throw new Error('Indique pelo menos um âmbito de acesso (área, enfermaria ou Direção) para este utilizador.');
    }
    if (record.teamMember === false) {
      // Utilizador fora da equipa: só conta, perfil e âmbito; sem plafond nem dados clínicos.
      record.category = 'Outro';
      record.vacationQuota = 0;
    } else {
      record.jobTitle = '';
    }
    var prevSector = prev ? prev.sector : null;
    // Mudança de enfermaria com tipo escolhido (v2.15.1): «correção» (a colocação actual passa a ser a nova
    // enfermaria, desde o seu início) ou «mudança» a partir de uma data. A ficha mantém a enfermaria anterior
    // e a alteração faz-se no histórico de colocações, que actualiza a enfermaria actual.
    var sectorChange = null;
    if (prev && prevSector && record.sector !== prevSector && payload.sectorChange &&
        (payload.sectorChange.mode === 'correction' || payload.sectorChange.mode === 'move') &&
        Permissions.canManageAssignments(prev)) {
      sectorChange = { mode: payload.sectorChange.mode, date: payload.sectorChange.date || todayISO(), to: record.sector };
      if (sectorChange.mode === 'move') {
        var curMove = currentAssignmentOf(prev.id);
        if (curMove && sectorChange.date <= curMove.startDate) {
          throw new Error('A data da mudança tem de ser posterior ao início da colocação actual (' + D.formatDatePT(curMove.startDate) +
            '). Se a pessoa nunca esteve em ' + App.getSectorMeta(prevSector).label + ', escolha «Correção».');
        }
      }
      record.sector = prevSector;
    }
    // E-mail já usado noutra ficha (v2.18.1): mensagem clara em vez do erro técnico da base de dados.
    if (record.email) {
      var dupe = state.members.find(function (m) {
        return m.id !== record.id && String(m.email || '').trim().toLowerCase() === record.email;
      });
      if (dupe) {
        throw new Error('O e-mail ' + record.email + ' já está na ficha de ' + App.formatMemberName(dupe) +
          (dupe.active === false ? ' (inativa; pode reativá-la em vez de criar outra)' : '') + '.');
      }
    }
    if (state.mode === 'cloud') {
      try {
        record = normalizeMember(await App.Cloud.upsertMember(record));
      } catch (err) {
        if (err && (err.code === '23505' || /members_email_key/.test(String(err.message || '')))) {
          throw new Error('O e-mail ' + record.email + ' já está noutra ficha da base de dados, que não aparece na sua lista ' +
            '(por exemplo, de outra área). Peça a um Administrador que a procure ou a apague.');
        }
        throw err;
      }
    }
    var idx = state.members.findIndex(function (m) { return m.id === record.id; });
    var wasNew = idx < 0;
    if (idx >= 0) state.members[idx] = record;
    else state.members.push(record);
    if (state.mode === 'cloud') {
      // A base de dados regista a colocação automaticamente; recarregar o histórico.
      if (wasNew || prevSector !== record.sector) await reloadAssignmentsFromCloud();
    } else {
      syncLocalAssignmentOnSectorChange(record, wasNew ? null : prevSector, wasNew);
    }
    if (sectorChange) {
      await applySectorChange(record, sectorChange);
      record = getMemberById(record.id) || record;
    }
    recordAudit(
      wasNew ? 'criar' : 'editar',
      'membro',
      record.id,
      record.sector,
      (wasNew ? 'Novo membro: ' : 'Membro atualizado: ') + App.formatMemberName(record) + ' (' + record.sector + ' · ' + record.category + ')'
    );
    saveLocal();
    notify();
    return record;
  }

  // Âmbitos válidos e sem repetições: 'area:<id>', 'sector:<id>' ou 'dir'.
  function normalizeScopes(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (sc) {
      sc = String(sc || '').trim();
      var ok = sc === 'dir' ||
        (sc.indexOf('area:') === 0 && (App.CONFIG.AREAS || []).some(function (a) { return a.id === sc.slice(5); })) ||
        (sc.indexOf('sector:') === 0 && App.CONFIG.SECTORS.some(function (x) { return x.id === sc.slice(7); }));
      if (ok && out.indexOf(sc) < 0) out.push(sc);
    });
    return out;
  }

  // Convite por e-mail (só Administradores, só em modo Cloud; v2.9.0).
  // resend = true volta a enviar o convite a quem ainda não o aceitou.
  async function inviteMember(memberId, resend) {
    var actor = getCurrentUser();
    if (!isAdmin(actor)) throw new Error('Apenas os Administradores podem enviar convites.');
    if (state.mode !== 'cloud') throw new Error('Os convites só funcionam com a Cloud ligada.');
    var m = getMemberById(memberId);
    if (!m) throw new Error('Pessoa não encontrada.');
    if (!m.email) throw new Error('Indique primeiro o e-mail da pessoa.');
    if (m.role === 'sem_acesso') throw new Error('Com o perfil «Sem acesso» a pessoa não pode entrar. Escolha outro perfil antes de convidar.');
    if (m.active === false) throw new Error('A pessoa está inativa.');
    var res = await App.Cloud.inviteMember(memberId, resend);
    m.userId = res.userId || m.userId;
    m.invitedAt = res.status === 'linked' ? null : new Date().toISOString();
    recordAudit(
      res.status === 'linked' ? 'editar' : 'criar',
      'membro',
      m.id,
      m.sector,
      (res.status === 'linked' ? 'Conta existente ligada a ' : (resend ? 'Convite reenviado a ' : 'Convite por e-mail enviado a ')) + App.formatMemberName(m) + ' (' + m.email + ')'
    );
    saveLocal();
    notify();
    return res;
  }

  // Estado da conta de acesso: 'none' (sem conta), 'invited' (convite por aceitar) ou 'linked'.
  function getAccountStatus(m) {
    if (!m || !m.userId) return 'none';
    return m.invitedAt ? 'invited' : 'linked';
  }

  // ---------------------------------------------------------------------------
  // Colocações (histórico de áreas/enfermarias por período)
  // ---------------------------------------------------------------------------
  // Colocação em vigor hoje; na falta dela, a mais recente já iniciada; em quem ainda não começou, a primeira (v2.29.0).
  function currentAssignmentOf(memberId) {
    var today = todayISO();
    var list = getMemberAssignments(memberId);
    return list.filter(function (a) { return a.startDate <= today && (!a.endDate || a.endDate >= today); }).pop() ||
      list.filter(function (a) { return a.startDate <= today; }).pop() || list[0] || null;
  }

  // Aplica uma mudança de enfermaria pedida na ficha: correção da colocação actual ou mudança a partir de uma data.
  async function applySectorChange(member, change) {
    var cur = currentAssignmentOf(member.id);
    if (change.mode === 'correction') {
      if (cur) {
        await saveAssignment(Object.assign({}, cur, { sectorId: change.to,
          notes: ((cur.notes ? cur.notes + ' · ' : '') + 'Corrigida (antes ' + App.getSectorMeta(cur.sectorId).label + ')').slice(0, 200) }));
      } else {
        await saveAssignment({ memberId: member.id, sectorId: change.to, startDate: member.stayStartDate || '2000-01-01', endDate: null, notes: 'Colocação (correção)' });
      }
      return;
    }
    var start = change.date;
    var prevEnd = cur ? cur.endDate : null;
    if (cur) {
      await saveAssignment(Object.assign({}, cur, { endDate: addDaysISO(start, -1) }));
    } else {
      await saveAssignment({ memberId: member.id, sectorId: member.sector, startDate: member.stayStartDate && member.stayStartDate < start ? member.stayStartDate : addDaysISO(start, -365),
        endDate: addDaysISO(start, -1), notes: 'Colocação anterior' });
    }
    await saveAssignment({ memberId: member.id, sectorId: change.to, startDate: start, endDate: prevEnd && prevEnd >= start ? prevEnd : null, notes: 'Mudança de enfermaria (data indicada na ficha)' });
  }

  // Espelha em modo local os gatilhos da base de dados (after_member_sector_change / refresh_member_sector).
  function syncLocalAssignmentOnSectorChange(member, prevSector, isNew) {
    state.assignments = state.assignments || [];
    var today = todayISO();
    if (isNew) {
      state.assignments.push({ id: App.uuid(), memberId: member.id, sectorId: member.sector,
        startDate: member.stayStartDate || today, endDate: null, notes: 'Colocação inicial' });
      return;
    }
    if (!prevSector || prevSector === member.sector) return;
    state.assignments.forEach(function (a) {
      if (a.memberId === member.id && a.startDate < today && (!a.endDate || a.endDate >= today)) {
        a.endDate = addDaysISO(today, -1) < a.startDate ? a.startDate : addDaysISO(today, -1);
      }
    });
    state.assignments = state.assignments.filter(function (a) { return !(a.memberId === member.id && a.startDate === today); });
    state.assignments.push({ id: App.uuid(), memberId: member.id, sectorId: member.sector, startDate: today, endDate: null, notes: 'Mudança de enfermaria' });
  }

  function refreshLocalMemberSector(memberId) {
    var m = getMemberById(memberId);
    if (!m) return;
    var today = todayISO();
    var list = getMemberAssignments(memberId);
    var current = list.filter(function (a) { return a.startDate <= today && (!a.endDate || a.endDate >= today); }).pop() ||
      list.filter(function (a) { return a.startDate <= today; }).pop() || list[0];
    if (current && current.sectorId !== m.sector) m.sector = current.sectorId;
  }

  async function reloadAssignmentsFromCloud() {
    if (state.mode !== 'cloud' || !App.Cloud.fetchAssignments) return;
    try {
      state.assignments = await App.Cloud.fetchAssignments();
    } catch (e) {
      console.warn('Não foi possível recarregar as colocações:', e);
    }
  }

  function validateAssignment(record) {
    if (!record.memberId || !getMemberById(record.memberId)) throw new Error('Pessoa não encontrada.');
    if (!record.sectorId || !App.CONFIG.SECTORS.some(function (x) { return x.id === record.sectorId; })) {
      throw new Error('Escolha a enfermaria.');
    }
    if (!record.startDate) throw new Error('A data de início é obrigatória.');
    if (record.endDate && record.endDate < record.startDate) throw new Error('A data de fim deve ser igual ou posterior à data de início.');
    var clash = getMemberAssignments(record.memberId).find(function (a) {
      return a.id !== record.id && a.startDate <= (record.endDate || FAR_FUTURE) && (a.endDate || FAR_FUTURE) >= record.startDate;
    });
    if (clash) {
      throw new Error('Este período sobrepõe-se à colocação em ' + App.getSectorMeta(clash.sectorId).label + ' (' +
        D.formatDatePT(clash.startDate) + (clash.endDate ? ' a ' + D.formatDatePT(clash.endDate) : ' em diante') +
        '). Termine primeiro essa colocação.');
    }
  }

  async function saveAssignment(payload) {
    var member = getMemberById(payload.memberId);
    if (!Permissions.canManageAssignments(member)) {
      throw new Error('Sem permissão para alterar as colocações desta pessoa.');
    }
    var existing = payload.id ? (state.assignments || []).find(function (a) { return a.id === payload.id; }) : null;
    var user = getCurrentUser();
    if (existing && !isAdmin(user) && !userHasArea(user, App.getSectorArea(existing.sectorId))) {
      throw new Error('Só pode alterar colocações da sua área.');
    }
    var record = {
      id: payload.id || App.uuid(),
      memberId: payload.memberId,
      sectorId: payload.sectorId,
      startDate: payload.startDate,
      endDate: payload.endDate || null,
      notes: (payload.notes || '').trim(),
      revision: revisionOf(payload, existing)
    };
    validateAssignment(record);
    if (state.mode === 'cloud') {
      await App.Cloud.upsertAssignment(record);
      await reloadAssignmentsFromCloud();
      var fresh = await App.Cloud.fetchMember(record.memberId).catch(function () { return null; });
      if (fresh) {
        var i = state.members.findIndex(function (m) { return m.id === fresh.id; });
        if (i >= 0) state.members[i] = normalizeMember(fresh);
      }
    } else {
      state.assignments = (state.assignments || []).filter(function (a) { return a.id !== record.id; });
      state.assignments.push(record);
      refreshLocalMemberSector(record.memberId);
    }
    recordAudit(existing ? 'editar' : 'criar', 'colocacao', record.id, record.sectorId,
      'Colocação de ' + App.formatMemberName(member) + ': ' + App.getSectorMeta(record.sectorId).label + ' (' + App.getAreaMeta(App.getSectorArea(record.sectorId)).name + ') de ' +
      D.formatDatePT(record.startDate) + (record.endDate ? ' a ' + D.formatDatePT(record.endDate) : ' em diante'));
    saveLocal();
    notify();
    return record;
  }

  async function deleteAssignment(id) {
    var existing = (state.assignments || []).find(function (a) { return a.id === id; });
    if (!existing) throw new Error('Colocação não encontrada.');
    var member = getMemberById(existing.memberId);
    var user = getCurrentUser();
    if (!Permissions.canManageAssignments(member) || (!isAdmin(user) && !userHasArea(user, App.getSectorArea(existing.sectorId)))) {
      throw new Error('Sem permissão para apagar esta colocação.');
    }
    if (getMemberAssignments(existing.memberId).length <= 1) {
      throw new Error('A pessoa tem de ter pelo menos uma colocação.');
    }
    if (state.mode === 'cloud') {
      await App.Cloud.deleteAssignment(id);
      await reloadAssignmentsFromCloud();
    } else {
      state.assignments = state.assignments.filter(function (a) { return a.id !== id; });
      refreshLocalMemberSector(existing.memberId);
    }
    recordAudit('eliminar', 'colocacao', id, existing.sectorId,
      'Eliminada colocação de ' + App.formatMemberName(member) + ' em ' + App.getSectorMeta(existing.sectorId).label);
    saveLocal();
    notify();
  }

  async function deleteMember(id) {
    if (!Permissions.canManageTeam()) {
      throw new Error('Apenas Administradores, Coordenadores e Gestores de Sector podem remover elementos da equipa.');
    }
    var target = state.members.find(function (m) { return m.id === id; });
    if (!target) {
      throw new Error('Elemento não encontrado.');
    }
    if (!Permissions.canManageMember(target)) {
      throw new Error('Sem permissão para remover esta pessoa (fora da sua área ou com perfil de gestão).');
    }
    if (id === getCurrentUser().id) {
      throw new Error('Não pode remover o seu próprio utilizador ativo.');
    }
    if (target.role === 'administrador') {
      var otherAdmin = state.members.some(function (m) {
        return m.id !== id && m.active !== false && m.role === 'administrador';
      });
      if (!otherAdmin) {
        throw new Error('Não é possível remover o único Administrador ativo.');
      }
    }
    if (state.mode === 'cloud') {
      await App.Cloud.deleteMember(id);
    }
    state.members = state.members.filter(function (m) { return m.id !== id; });
    state.members.forEach(function (m) {
      if (m.tutorId === id) m.tutorId = null;
    });
    state.absences = state.absences.filter(function (a) { return a.memberId !== id; });
    state.vacationEntitlements = (state.vacationEntitlements || []).filter(function (v) { return v.memberId !== id; });
    state.dutyShifts = state.dutyShifts.filter(function (x) { return x.memberId !== id; });
    state.dutyTeams = state.dutyTeams.filter(function (x) { return x.memberId !== id; });
    state.dutySwaps = state.dutySwaps.filter(function (x) { return x.outMemberId !== id; });
    state.dutySwaps.forEach(function (x) { if (x.inMemberId === id) x.inMemberId = null; });
    state.internRotations = state.internRotations.filter(function (r) { return r.memberId !== id; });
    state.internEvaluations = state.internEvaluations.filter(function (e) { return e.memberId !== id; });
    state.studentEvaluations = state.studentEvaluations.filter(function (e) { return e.memberId !== id; });
    if (state.demoUserId === id) {
      state.demoUserId = (state.members[0] && state.members[0].id) || null;
    }
    recordAudit(
      'eliminar',
      'membro',
      id,
      target.sector,
      'Removido membro: ' + App.formatMemberName(target) + ' (' + target.sector + ')'
    );
    saveLocal();
    notify();
  }

  async function saveInternRotation(payload) {
    if (!payload.memberId || !Permissions.canManageRotation(payload.memberId)) {
      throw new Error('Sem permissão para gerir estágios deste interno.');
    }
    var title = (payload.title || '').trim();
    if (!title) {
      throw new Error('O nome/título do estágio é obrigatório.');
    }
    if (!payload.startDate || !payload.endDate || payload.endDate < payload.startDate) {
      throw new Error('O intervalo de datas do estágio é inválido.');
    }
    var rotationType = payload.rotationType === 'interno' ? 'interno' : 'externo';
    var location = (payload.location || '').trim();
    var notes = (payload.notes || '').trim();
    var existing = payload.id ? state.internRotations.find(function (r) { return r.id === payload.id; }) : null;
    var oldAbsenceId = existing ? existing.absenceId : null;
    var oldAbsence = oldAbsenceId ? state.absences.find(function (a) { return a.id === oldAbsenceId; }) : null;
    var absRecord = null;
    if (rotationType === 'externo') {
      absRecord = {
        id: oldAbsence ? oldAbsence.id : App.uuid(),
        revision: oldAbsence ? oldAbsence.revision : 0,
        memberId: payload.memberId,
        startDate: payload.startDate,
        endDate: payload.endDate,
        period: 'full',
        reason: 'Estágio',
        status: 'aprovada',
        notes: 'Estágio: ' + title + (location ? ' (' + location + ')' : ''),
        decisionNote: '',
        decidedAt: (oldAbsence && oldAbsence.decidedAt) || new Date().toISOString(),
        createdAt: (oldAbsence && oldAbsence.createdAt) || new Date().toISOString()
      };
      assertNoOverlap(absRecord, oldAbsence);
    }
    var rotRecord = {
      id: payload.id || App.uuid(),
      memberId: payload.memberId,
      title: title,
      location: location,
      rotationType: rotationType,
      startDate: payload.startDate,
      endDate: payload.endDate,
      absenceId: absRecord ? absRecord.id : null,
      notes: notes,
      revision: revisionOf(payload, existing)
    };
    // (v3.0.2) Na Cloud, o estágio e a sua ausência gravam-se juntos na base de dados: se algo falhar, não fica nada a meio.
    if (state.mode === 'cloud') {
      var saved = await App.Cloud.saveInternRotation(rotRecord);
      rotRecord = saved.rotation;
      absRecord = saved.absence;
    }
    state.absences = state.absences.filter(function (a) { return a.id !== oldAbsenceId && !(absRecord && a.id === absRecord.id); });
    if (absRecord) state.absences.unshift(absRecord);
    var rIdx = state.internRotations.findIndex(function (r) { return r.id === rotRecord.id; });
    var wasNewRot = rIdx < 0;
    if (rIdx >= 0) state.internRotations[rIdx] = rotRecord;
    else state.internRotations.unshift(rotRecord);

    var rotMember = getMemberById(rotRecord.memberId);
    recordAudit(
      wasNewRot ? 'criar' : 'editar',
      'estagio',
      rotRecord.id,
      rotMember ? rotMember.sector : '',
      (wasNewRot ? 'Novo estágio (' : 'Estágio atualizado (') + rotRecord.rotationType + '): ' +
        (rotMember ? App.formatMemberName(rotMember) : rotRecord.memberId) + ' — ' + rotRecord.title +
        ' (' + D.formatDatePT(rotRecord.startDate) + ' a ' + D.formatDatePT(rotRecord.endDate) + ')'
    );
    saveLocal();
    notify();
    return rotRecord;
  }

  async function deleteInternRotation(id) {
    var existing = state.internRotations.find(function (r) { return r.id === id; });
    if (!existing) throw new Error('Estágio não encontrado.');
    if (!Permissions.canManageRotation(existing.memberId)) {
      throw new Error('Sem permissão para eliminar este estágio.');
    }
    if (state.mode === 'cloud') {
      await App.Cloud.deleteInternRotation(id); // apaga também a ausência associada
    }
    if (existing.absenceId) {
      state.absences = state.absences.filter(function (a) { return a.id !== existing.absenceId; });
    }
    state.internRotations = state.internRotations.filter(function (r) { return r.id !== id; });
    state.internEvaluations.forEach(function (ev) {
      if (ev.rotationId === id) ev.rotationId = null;
    });
    var delRotMember = getMemberById(existing.memberId);
    recordAudit(
      'eliminar',
      'estagio',
      id,
      delRotMember ? delRotMember.sector : '',
      'Eliminado estágio: ' + (delRotMember ? App.formatMemberName(delRotMember) : existing.memberId) + ' — ' + existing.title
    );
    saveLocal();
    notify();
  }

  async function saveInternEvaluation(payload) {
    if (!payload.memberId || !Permissions.canManageEvaluation(payload.memberId)) {
      throw new Error('Sem permissão para registar avaliações deste interno.');
    }
    var member = getMemberById(payload.memberId);
    if (!member || !App.isInternMember(member)) {
      throw new Error('O elemento selecionado não é um interno.');
    }
    if (!payload.evaluationDate) {
      throw new Error('A data da avaliação é obrigatória.');
    }
    var scoreNum = null;
    if (payload.score !== null && payload.score !== undefined && String(payload.score).trim() !== '') {
      var rawScore = String(payload.score).trim().replace(',', '.');
      scoreNum = Math.round(Number(rawScore) * 10) / 10;
      if (isNaN(scoreNum) || scoreNum < 1 || scoreNum > 20) {
        throw new Error('A classificação deve estar entre 1,0 e 20,0 valores.');
      }
    }

    var isMI = App.isInternalMedicineIFE(member);
    var evType = payload.evaluationType;
    var residencyYear = '';
    if (isMI) {
      if (evType !== 'anual' && evType !== 'estagio_externo') {
        throw new Error('Para IFE de Medicina Interna, selecione Avaliação Anual ou de Estágio Externo.');
      }
      residencyYear = (payload.residencyYear || '').trim();
      if (!residencyYear) {
        throw new Error('Selecione o ano do internato a que respeita a avaliação.');
      }
    } else {
      evType = 'estagio';
      residencyYear = '';
    }

    var record = {
      id: payload.id || App.uuid(),
      memberId: payload.memberId,
      revision: revisionOf(payload, payload.id ? state.internEvaluations.find(function (e) { return e.id === payload.id; }) : null),
      evaluationType: evType,
      residencyYear: residencyYear,
      rotationId: payload.rotationId || null,
      subject: (payload.subject || '').trim(),
      evaluationDate: payload.evaluationDate,
      juryMember1: (payload.juryMember1 || '').trim(),
      juryMember2: (payload.juryMember2 || '').trim(),
      juryMember3: (payload.juryMember3 || '').trim(),
      score: scoreNum,
      notes: (payload.notes || '').trim()
    };

    if (state.mode === 'cloud') {
      record = await App.Cloud.upsertInternEvaluation(record);
    }
    var idx = state.internEvaluations.findIndex(function (e) { return e.id === record.id; });
    var wasNewEv = idx < 0;
    if (idx >= 0) state.internEvaluations[idx] = record;
    else state.internEvaluations.unshift(record);

    recordAudit(
      wasNewEv ? 'criar' : 'editar',
      'avaliacao',
      record.id,
      member.sector,
      (wasNewEv ? 'Nova avaliação: ' : 'Avaliação atualizada: ') + App.formatMemberName(member) + ' (' + D.formatDatePT(record.evaluationDate) + ')'
    );
    saveLocal();
    notify();
    return record;
  }

  function normalizeJuryName(name) {
    return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function getEvaluationConflicts(candidate) {
    var date = candidate && candidate.evaluationDate ? String(candidate.evaluationDate).trim() : '';
    var empty = {
      date: date,
      hasSameDay: false,
      hasJuryConflict: false,
      sameDayEvaluations: [],
      juryConflicts: [],
      sharedJuryNames: []
    };
    if (!date) return empty;

    var candJuryMap = {};
    [candidate.juryMember1, candidate.juryMember2, candidate.juryMember3].forEach(function (j) {
      var trimmed = String(j || '').trim().replace(/\s+/g, ' ');
      var norm = normalizeJuryName(trimmed);
      if (norm && !candJuryMap[norm]) candJuryMap[norm] = trimmed;
    });

    var sameDayEvaluations = [];
    var juryConflicts = [];
    var sharedJuryByNorm = {};

    var allEvaluationsPool = (state.internEvaluations || []).concat(state.studentEvaluations || []);
    allEvaluationsPool.forEach(function (other) {
      if (!other || other.evaluationDate !== date) return;
      if (candidate.id && other.id === candidate.id) return;

      var sharedForOther = [];
      var seenOtherNorm = {};
      [other.juryMember1, other.juryMember2, other.juryMember3].forEach(function (j) {
        var norm = normalizeJuryName(j);
        if (norm && candJuryMap[norm] && !seenOtherNorm[norm]) {
          seenOtherNorm[norm] = true;
          sharedForOther.push(candJuryMap[norm]);
          if (!sharedJuryByNorm[norm]) sharedJuryByNorm[norm] = candJuryMap[norm];
        }
      });

      var m = getMemberById(other.memberId);
      if (!m || !Permissions.canViewMember(m)) return;
      var internName = App.formatMemberName(m) + (App.isStudentMember(m) ? ' (Aluno)' : '');
      var entry = {
        evaluation: other,
        internName: internName,
        sharedJury: sharedForOther
      };
      sameDayEvaluations.push(entry);
      if (sharedForOther.length > 0) {
        juryConflicts.push(entry);
      }
    });

    return {
      date: date,
      hasSameDay: sameDayEvaluations.length > 0,
      hasJuryConflict: juryConflicts.length > 0,
      sameDayEvaluations: sameDayEvaluations,
      juryConflicts: juryConflicts,
      sharedJuryNames: Object.keys(sharedJuryByNorm).map(function (k) { return sharedJuryByNorm[k]; })
    };
  }

  function formatEvaluationConflictAlert(conflicts) {
    if (!conflicts || !conflicts.hasSameDay) return null;

    function joinUniqueInterns(list) {
      var seen = {};
      var names = [];
      list.forEach(function (item) {
        if (!seen[item.internName]) {
          seen[item.internName] = true;
          names.push(item.internName);
        }
      });
      return names.join(', ');
    }

    var dateLabel = D.formatDatePT(conflicts.date);
    if (conflicts.hasJuryConflict) {
      var conflictInterns = joinUniqueInterns(conflicts.juryConflicts);
      var extraCount = conflicts.sameDayEvaluations.length - conflicts.juryConflicts.length;
      var extraSameDayNote = extraCount > 0
        ? ' (e mais ' + extraCount + ' outro(s) agendamento(s) nessa data).'
        : '';
      return {
        level: 'danger',
        title: 'Alerta: Elemento(s) do júri em comum no mesmo dia',
        message: 'Em ' + dateLabel + ', ' + conflicts.sharedJuryNames.join(', ') +
          ' já consta(m) no júri de outra(s) avaliação(ões) agendada(s) para o mesmo dia (' + conflictInterns + ').' + extraSameDayNote
      };
    }

    var sameDayInterns = joinUniqueInterns(conflicts.sameDayEvaluations);
    return {
      level: 'warning',
      title: 'Alerta: Já existem agendamentos para esta data',
      message: 'Em ' + dateLabel + ' já existe(m) ' + conflicts.sameDayEvaluations.length +
        ' outra(s) avaliação(ões) agendada(s) (' + sameDayInterns + ').'
    };
  }

  async function deleteInternEvaluation(id) {
    var existing = state.internEvaluations.find(function (e) { return e.id === id; });
    if (!existing) throw new Error('Avaliação não encontrada.');
    if (!Permissions.canManageEvaluation(existing.memberId)) {
      throw new Error('Sem permissão para eliminar esta avaliação.');
    }
    if (state.mode === 'cloud') {
      await App.Cloud.deleteInternEvaluation(id);
    }
    state.internEvaluations = state.internEvaluations.filter(function (e) { return e.id !== id; });
    var delEvMember = getMemberById(existing.memberId);
    recordAudit(
      'eliminar',
      'avaliacao',
      id,
      delEvMember ? delEvMember.sector : '',
      'Eliminada avaliação de ' + (delEvMember ? App.formatMemberName(delEvMember) : existing.memberId) + ' (' + D.formatDatePT(existing.evaluationDate) + ')'
    );
    saveLocal();
    notify();
  }

  function getInterns() {
    return state.members.filter(function (m) {
      return App.isInternMember(m) && m.teamMember !== false && Permissions.canViewMember(m);
    });
  }

  function getStudents() {
    return state.members.filter(function (m) {
      return App.isStudentMember(m) && m.teamMember !== false && Permissions.canViewMember(m);
    });
  }

  async function saveStudentEvaluation(payload) {
    if (!payload.memberId || !Permissions.canManageStudentEvaluation(payload.memberId)) {
      throw new Error('Sem permissão para registar avaliações deste aluno.');
    }
    var member = getMemberById(payload.memberId);
    if (!member || !App.isStudentMember(member)) {
      throw new Error('O elemento selecionado não é um aluno.');
    }
    if (!payload.evaluationDate) {
      throw new Error('A data da avaliação é obrigatória.');
    }
    var scoreNum = null;
    if (payload.score !== null && payload.score !== undefined && String(payload.score).trim() !== '') {
      var rawScore = String(payload.score).trim().replace(',', '.');
      scoreNum = Math.round(Number(rawScore) * 10) / 10;
      if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 20) {
        throw new Error('A classificação deve estar entre 0,0 e 20,0 valores.');
      }
    }

    var record = {
      id: payload.id || App.uuid(),
      memberId: payload.memberId,
      revision: revisionOf(payload, payload.id ? state.studentEvaluations.find(function (e) { return e.id === payload.id; }) : null),
      subject: (payload.subject || '').trim(),
      evaluationDate: payload.evaluationDate,
      juryMember1: (payload.juryMember1 || '').trim(),
      juryMember2: (payload.juryMember2 || '').trim(),
      juryMember3: (payload.juryMember3 || '').trim(),
      score: scoreNum,
      notes: (payload.notes || '').trim()
    };

    if (state.mode === 'cloud') {
      record = await App.Cloud.upsertStudentEvaluation(record);
    }
    var idx = state.studentEvaluations.findIndex(function (e) { return e.id === record.id; });
    var wasNew = idx < 0;
    if (idx >= 0) state.studentEvaluations[idx] = record;
    else state.studentEvaluations.unshift(record);

    recordAudit(
      wasNew ? 'criar' : 'editar',
      'avaliacao_aluno',
      record.id,
      member.sector,
      (wasNew ? 'Nova avaliação de aluno: ' : 'Avaliação de aluno atualizada: ') + App.formatMemberName(member) + ' (' + D.formatDatePT(record.evaluationDate) + ')'
    );
    saveLocal();
    notify();
    return record;
  }

  async function deleteStudentEvaluation(id) {
    var existing = state.studentEvaluations.find(function (e) { return e.id === id; });
    if (!existing) throw new Error('Avaliação não encontrada.');
    if (!Permissions.canManageStudentEvaluation(existing.memberId)) {
      throw new Error('Sem permissão para eliminar esta avaliação.');
    }
    if (state.mode === 'cloud') {
      await App.Cloud.deleteStudentEvaluation(id);
    }
    state.studentEvaluations = state.studentEvaluations.filter(function (e) { return e.id !== id; });
    var delMember = getMemberById(existing.memberId);
    recordAudit(
      'eliminar',
      'avaliacao_aluno',
      id,
      delMember ? delMember.sector : '',
      'Eliminada avaliação de aluno: ' + (delMember ? App.formatMemberName(delMember) : existing.memberId) + ' (' + D.formatDatePT(existing.evaluationDate) + ')'
    );
    saveLocal();
    notify();
  }

  function canImportUnassigned() {
    return state.mode === 'cloud' && isAdmin(getCurrentUser());
  }

  // Cria (ou reativa) a área e a enfermaria provisórias «Por atribuir» (v2.29.0).
  async function ensureUnassignedSector() {
    var U = App.UNASSIGNED;
    if (App.CONFIG.SECTORS.some(function (s) { return s.id === U.sectorId; })) return;
    checkOrgPermission();
    var org = getOrganization();
    var area = org.areas.find(function (a) { return a.id === U.areaId; });
    var sector = org.sectors.find(function (x) { return x.id === U.sectorId; });
    function lastOrder(list) { return list.reduce(function (mx, x) { return Math.max(mx, x.sortOrder || 0); }, 0); }
    if (!area || area.active === false) {
      await App.Cloud.upsertArea(Object.assign({ id: U.areaId, revision: 0, name: U.name, color: U.color, sortOrder: lastOrder(org.areas) + 1 }, area, { active: true }));
    }
    await App.Cloud.upsertSector(Object.assign({
      id: U.sectorId, revision: 0, areaId: U.areaId, label: U.name, color: U.color, bg: U.bg, isCoordination: false,
      sortOrder: (Math.floor(lastOrder(org.sectors) / 10) + 1) * 10 + 1
    }, sector, { active: true }));
    recordAudit('criar', 'enfermaria', U.sectorId, U.sectorId, 'Enfermaria provisória «' + U.name + '» disponível');
    await refreshFromCloud();
  }

  async function importTeamMembers(items) {
    if (!Permissions.canManageTeam()) {
      throw new Error('Apenas Administradores, Coordenadores e Gestores de Sector podem importar membros.');
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Não existem registos válidos para importar.');
    }

    function normalizeImportKey(str) {
      return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
    }

    var records = items.map(function (payload) {
      if (!payload.name || !String(payload.name).trim()) {
        throw new Error('Todos os membros importados devem ter nome.');
      }
      var stayStart = payload.stayStartDate ? String(payload.stayStartDate).trim() : null;
      var stayEnd = payload.stayEndDate ? String(payload.stayEndDate).trim() : null;
      if (stayStart && stayEnd && stayEnd < stayStart) {
        throw new Error('Permanência inválida para ' + payload.name + '.');
      }
      var existing = payload.id ? getMemberById(payload.id) : null;
      // (v2.29.0) Uma célula vazia não apaga o que já está na ficha.
      function keep(has, value, field) {
        var v = has ? String(value || '').trim() : '';
        return v || (existing ? (existing[field] || '') : '');
      }
      return normalizeMember({
        id: payload.id || App.uuid(),
        revision: existing ? (existing.revision || 0) : 0,
        // Tipo de utilizador, âmbitos e convite não constam do ficheiro: mantêm-se.
        teamMember: existing ? existing.teamMember !== false : true,
        jobTitle: existing ? (existing.jobTitle || '') : '',
        accessScopes: existing ? (existing.accessScopes || []) : [],
        invitedAt: existing ? (existing.invitedAt || null) : null,
        userId: payload.userId || (existing ? existing.userId : null) || null,
        // (v3.0.2) O mesmo vale para o título, a especialidade, o perfil, o plafond, a permanência e o estado.
        title: payload.title != null ? String(payload.title).trim() : (existing ? (existing.title || '') : ''),
        name: String(payload.name).trim(),
        email: ((payload.email || '').trim() || (existing ? (existing.email || '') : '')).toLowerCase(),
        sector: payload.sector,
        category: payload.category,
        specialty: payload.specialty || (existing && existing.specialty) || App.CONFIG.DEFAULT_SPECIALTY,
        mecanografico: keep(payload.hasMecanografico, payload.mecanografico, 'mecanografico'),
        omNumber: keep(payload.hasOmNumber, payload.omNumber, 'omNumber'),
        medicalSchool: keep(payload.hasMedicalSchool, payload.medicalSchool, 'medicalSchool'),
        studentNumber: keep(payload.hasStudentNumber, payload.studentNumber, 'studentNumber'),
        curricularYear: keep(payload.hasCurricularYear, payload.curricularYear, 'curricularYear'),
        role: payload.role || (existing && existing.role) || 'membro',
        vacationQuota: Number(payload.vacationQuota != null ? payload.vacationQuota : (existing && existing.vacationQuota != null ? existing.vacationQuota : 22)),
        stayStartDate: stayStart || (existing && existing.stayStartDate) || null,
        stayEndDate: stayEnd || (existing && existing.stayEndDate) || null,
        internYear: existing ? (existing.internYear || '') : '',
        internStartDate: payload.internStartDate || (existing && existing.internStartDate) || null,
        tutorId: payload.tutorId || (existing && !payload.tutorRaw ? (existing.tutorId || null) : null),
        originService: keep(payload.hasOriginService, payload.originService, 'originService'),
        trainingNotes: keep(payload.hasTrainingNotes, payload.trainingNotes, 'trainingNotes'),
        active: payload.active != null ? payload.active !== false : (!existing || existing.active !== false)
      });
    });

    // (v2.14.0) Fora dos Administradores, cada registo respeita o âmbito de quem importa (como na ficha individual).
    if (!Permissions.isAdmin()) {
      var impRoles = Permissions.getAssignableRoles();
      var impSectors = Permissions.getAssignableSectors().map(function (x) { return x.id; });
      records.forEach(function (rec) {
        var prevRec = getMemberById(rec.id);
        if (prevRec && !Permissions.canManageMember(prevRec)) {
          throw new Error('Sem permissão para alterar ' + rec.name + ' (fora do seu âmbito ou com perfil de gestão).');
        }
        if (impRoles.indexOf(rec.role) < 0) {
          throw new Error('Não pode atribuir o perfil «' + ((App.CONFIG.ROLES[rec.role] || {}).label || rec.role) + '» (' + rec.name + ').');
        }
        if (impSectors.indexOf(rec.sector) < 0) {
          throw new Error('Não pode colocar ' + rec.name + ' na enfermaria ' + rec.sector + '.');
        }
      });
    }

    // Segunda passagem: permite resolver o Orientador/Tutor (Especialistas ou IFE para Alunos) importados no mesmo ficheiro
    var tutorLookup = {};
    function registerTutor(m) {
      if (!m || !App.isStudentTutorEligible(m)) return;
      if (m.email) tutorLookup[normalizeImportKey(m.email)] = m.id;
      if (m.name) tutorLookup[normalizeImportKey(m.name)] = m.id;
      tutorLookup[normalizeImportKey(App.formatMemberName(m))] = m.id;
    }
    state.members.forEach(registerTutor);
    records.forEach(registerTutor);

    records.forEach(function (rec, idx) {
      var payload = items[idx];
      if (payload && payload.hasTutor && !rec.tutorId && payload.tutorRaw) {
        var matchedTutorId = tutorLookup[normalizeImportKey(payload.tutorRaw)];
        if (matchedTutorId) rec.tutorId = matchedTutorId;
      }
      // Orientador não reconhecido: mantém-se o que está na ficha (v3.0.2).
      var before = rec.tutorId ? null : getMemberById(rec.id);
      if (before && before.tutorId) rec.tutorId = before.tutorId;
    });

    if (records.some(function (r) { return r.sector === App.UNASSIGNED.sectorId; })) await ensureUnassignedSector();

    // (v2.29.0) Quem estava «Por atribuir», ou ainda não começou, nunca esteve noutra enfermaria: a nova substitui a
    // colocação prevista desde o seu início, em vez de ficar registada como uma mudança a partir de hoje.
    var placements = [];
    records.forEach(function (rec) {
      var before = getMemberById(rec.id);
      if (!before || before.sector === rec.sector) return;
      var placed = currentAssignmentOf(rec.id);
      if (placed && (before.sector === App.UNASSIGNED.sectorId || placed.startDate > todayISO())) {
        placements.push(Object.assign({}, placed, { sectorId: rec.sector, notes: 'Colocação inicial' }));
        rec.sector = before.sector;
      }
    });

    // Garantir que Especialistas (e depois IFE) são gravados antes de outros registos para respeitar a FK tutor_id na Cloud
    records.sort(function (a, b) {
      function rank(m) {
        if (m.category === 'Especialista') return 0;
        if (m.category === 'Interno Formação Específica') return 1;
        return 2;
      }
      return rank(a) - rank(b);
    });

    var updated = records.filter(function (rec) { return !!getMemberById(rec.id); }).length;
    var added = records.length - updated;
    if (state.mode === 'cloud') {
      records = (await App.Cloud.upsertMembers(records)).map(normalizeMember);
      for (var p = 0; p < placements.length; p++) await App.Cloud.upsertAssignment(placements[p]);
    }

    records.forEach(function (rec) {
      var idx = state.members.findIndex(function (m) { return m.id === rec.id; });
      var before = idx >= 0 ? state.members[idx] : null;
      if (idx >= 0) state.members[idx] = rec;
      else state.members.push(rec);
      if (state.mode !== 'cloud') syncLocalAssignmentOnSectorChange(rec, before && before.sector, !before);
    });
    if (state.mode === 'cloud') {
      // As colocações são registadas pela base de dados, que acerta também a enfermaria de cada pessoa.
      await refreshFromCloud();
    } else {
      placements.forEach(function (a) {
        state.assignments = state.assignments.map(function (x) { return x.id === a.id ? a : x; });
        refreshLocalMemberSector(a.memberId);
      });
    }

    saveLocal();
    notify();
    return { added: added, updated: updated, total: records.length };
  }

  async function saveCoverageRule(sector, category, minPresent) {
    if (!Permissions.canManageCoverageRules(sector)) {
      throw new Error('Apenas Administradores e o Coordenador da área podem alterar as regras de cobertura desta enfermaria.');
    }
    var existing = state.coverageRules.find(function (r) {
      return r.sector === sector && r.category === category;
    });
    var rule = {
      id: existing ? existing.id : App.uuid(),
      revision: existing ? existing.revision : 0,
      sector: sector,
      category: category,
      minPresent: Math.max(0, Number(minPresent) || 0)
    };
    if (state.mode === 'cloud') {
      rule = await App.Cloud.upsertCoverageRule(rule);
    }
    if (existing) {
      existing.minPresent = rule.minPresent;
      existing.revision = rule.revision;
    } else {
      state.coverageRules.push(rule);
    }
    saveLocal();
    notify();
    return rule;
  }

  // ---------------------------------------------------------------------------
  // Organização do Serviço: áreas e enfermarias (só Administradores, só em Modo Cloud)
  // ---------------------------------------------------------------------------
  function getOrganization() {
    if (state.organization) return state.organization;
    return {
      areas: (App.CONFIG.AREAS || []).map(function (a, i) { return { id: a.id, name: a.name, color: a.color, sortOrder: i + 1, active: true }; }),
      sectors: (App.CONFIG.SECTORS || []).map(function (x, i) {
        return { id: x.id, areaId: x.areaId, label: x.label, color: x.color, bg: x.bg, isCoordination: !!x.isCoordination, sortOrder: i, active: true };
      })
    };
  }

  function checkOrgPermission() {
    if (!Permissions.canManageSettings()) throw new Error('Apenas um Administrador pode alterar áreas e enfermarias.');
    if (state.mode !== 'cloud') throw new Error('As áreas e enfermarias só podem ser alteradas com sessão iniciada na Cloud.');
  }

  function isHexColor(c) {
    return /^#[0-9a-fA-F]{6}$/.test(String(c || ''));
  }

  // Criar ou alterar uma área. Ao criar, pode criar-se também a respectiva «Coord. X».
  async function saveArea(payload) {
    checkOrgPermission();
    var org = getOrganization();
    var isNew = !!payload.isNew;
    var id = String(payload.id || '').trim().toUpperCase();
    var existing = org.areas.find(function (a) { return a.id === id; });
    if (isNew) {
      if (!/^[A-Z0-9]{1,3}$/.test(id) || id === 'DIR') throw new Error('O código da área deve ter 1 a 3 letras ou algarismos (ex.: E).');
      if (existing) {
        throw new Error(existing.active === false
          ? 'Já existe uma área removida com o código «' + id + '». Reative-a em vez de criar uma nova.'
          : 'Já existe uma área com o código «' + id + '».');
      }
    } else if (!existing) {
      throw new Error('Área desconhecida.');
    }
    var name = String(payload.name || '').trim() || (isNew ? 'Área ' + id : '');
    if (!name) throw new Error('Indique o nome da área.');
    if (!isHexColor(payload.color)) throw new Error('Cor inválida.');
    var maxOrder = org.areas.reduce(function (mx, a) { return Math.max(mx, a.sortOrder || 0); }, 0);
    await App.Cloud.upsertArea({
      id: id, revision: existing ? existing.revision : 0, name: name, color: payload.color,
      sortOrder: existing ? existing.sortOrder : maxOrder + 1,
      active: existing ? existing.active !== false : true
    });
    if (isNew && payload.createCoordination) {
      var coordId = 'Coord. ' + id;
      if (!org.sectors.some(function (x) { return x.id === coordId; })) {
        var lastOrder = org.sectors.reduce(function (mx, x) { return Math.max(mx, x.sortOrder || 0); }, 0);
        await App.Cloud.upsertSector({
          id: coordId, areaId: id, label: 'Coordenação ' + id, color: payload.color,
          bg: isHexColor(payload.bg) ? payload.bg : '#e2e8f0', isCoordination: true,
          sortOrder: (Math.floor(lastOrder / 10) + 1) * 10, active: true
        });
      }
    }
    recordAudit(isNew ? 'criar' : 'editar', 'area', id, '', (isNew ? 'Nova área: ' : 'Área ' + id + ' actualizada: ') + name);
    await refreshFromCloud();
  }

  // Remover uma área: só quando nenhuma das suas enfermarias tem pessoas ativas colocadas.
  // Sem enfermarias, a área é apagada; caso contrário, a área e as suas enfermarias ficam inativas
  // (o histórico de colocações continua a referi-las) e podem ser reativadas.
  async function removeArea(areaId) {
    checkOrgPermission();
    var org = getOrganization();
    var area = org.areas.find(function (a) { return a.id === areaId; });
    if (!area) throw new Error('Área desconhecida.');
    if (area.active === false) throw new Error('Esta área já foi removida.');
    var activeAreas = org.areas.filter(function (a) { return a.active !== false; });
    if (activeAreas.length <= 1) throw new Error('O Serviço tem de ter pelo menos uma área.');
    var areaSectors = org.sectors.filter(function (x) { return x.areaId === areaId; });
    var sectorIds = {};
    areaSectors.forEach(function (x) { sectorIds[x.id] = true; });
    var people = state.members.filter(function (m) { return m.active !== false && sectorIds[m.sector]; });
    if (people.length) {
      throw new Error('A ' + area.name + ' ainda tem ' + people.length + (people.length === 1 ? ' pessoa ativa colocada' : ' pessoas ativas colocadas') +
        ' (ex.: ' + people[0].name + '). Mude-as primeiro de enfermaria ou de área.');
    }
    if (!areaSectors.length) {
      await App.Cloud.deleteArea(areaId);
      recordAudit('eliminar', 'area', areaId, '', 'Área removida: ' + area.name);
    } else {
      for (var i = 0; i < areaSectors.length; i++) {
        var x = areaSectors[i];
        if (x.active !== false) await App.Cloud.upsertSector(Object.assign({}, x, { active: false }));
      }
      await App.Cloud.upsertArea({ id: area.id, revision: area.revision, name: area.name, color: area.color, sortOrder: area.sortOrder, active: false });
      recordAudit('eliminar', 'area', areaId, '', 'Área removida: ' + area.name + ' (enfermarias desativadas: ' +
        areaSectors.map(function (x) { return x.id; }).join(', ') + ')');
    }
    await refreshFromCloud();
  }

  // Reativar uma área removida (as enfermarias ficam inativas até serem reativadas uma a uma, exceto a Coordenação).
  async function restoreArea(areaId) {
    checkOrgPermission();
    var org = getOrganization();
    var area = org.areas.find(function (a) { return a.id === areaId; });
    if (!area) throw new Error('Área desconhecida.');
    await App.Cloud.upsertArea({ id: area.id, revision: area.revision, name: area.name, color: area.color, sortOrder: area.sortOrder, active: true });
    var coords = org.sectors.filter(function (x) { return x.areaId === areaId && x.isCoordination && x.active === false; });
    for (var i = 0; i < coords.length; i++) await App.Cloud.upsertSector(Object.assign({}, coords[i], { active: true }));
    recordAudit('editar', 'area', areaId, '', 'Área reativada: ' + area.name);
    await refreshFromCloud();
  }

  async function saveSector(payload) {
    checkOrgPermission();
    var org = getOrganization();
    var isNew = !!payload.isNew;
    var id = String(payload.id || '').trim();
    var label = String(payload.label || '').trim();
    if (!id) throw new Error('Indique o código da enfermaria (ex.: Med. 2-G).');
    if (!label) throw new Error('Indique o nome da enfermaria.');
    var existing = org.sectors.find(function (x) { return x.id === id; });
    if (isNew && existing) throw new Error('Já existe uma enfermaria com o código «' + id + '».');
    if (!isNew && !existing) throw new Error('Enfermaria desconhecida.');
    var areaId = payload.areaId || null;
    if (areaId && !org.areas.some(function (a) { return a.id === areaId; })) throw new Error('Área desconhecida.');
    if (!isHexColor(payload.color)) throw new Error('Cor inválida.');
    if (existing && payload.active === false && existing.active !== false) {
      var inUse = state.members.some(function (m) { return m.active !== false && m.sector === id; });
      if (inUse) throw new Error('Há pessoas ativas colocadas em «' + label + '». Mude-as primeiro de enfermaria.');
    }
    var sameArea = org.sectors.filter(function (x) { return (x.areaId || null) === areaId; });
    var maxOrder = (sameArea.length ? sameArea : org.sectors).reduce(function (mx, x) { return Math.max(mx, x.sortOrder || 0); }, 0);
    var record = {
      id: id,
      revision: existing ? existing.revision : 0,
      areaId: areaId,
      label: label,
      color: payload.color,
      bg: isHexColor(payload.bg) ? payload.bg : (existing && existing.bg) || '#e2e8f0',
      isCoordination: existing ? !!existing.isCoordination : !!payload.isCoordination,
      sortOrder: existing ? (Number(payload.sortOrder) || existing.sortOrder || 0) : (Number(payload.sortOrder) || maxOrder + 1),
      active: payload.active !== false
    };
    await App.Cloud.upsertSector(record);
    recordAudit(isNew ? 'criar' : 'editar', 'enfermaria', id, id,
      (isNew ? 'Nova enfermaria: ' : 'Enfermaria actualizada: ') + label + ' (' + (areaId ? App.getAreaMeta(areaId).name : 'Direção do Serviço') + (record.active ? '' : ', inativa') + ')');
    await refreshFromCloud();
  }

  async function updateSettings(partial) {
    if (!Permissions.canManageSettings()) {
      throw new Error('Apenas um Administrador pode alterar definições.');
    }
    var next = Object.assign({}, state.settings, partial);
    if (state.mode === 'cloud') {
      next = Object.assign(next, await App.Cloud.saveSettings(next));
    }
    state.settings = next;
    saveLocal();
    notify();
  }

  // Limpeza do registo de auditoria: apaga as entradas com mais de N meses (mínimo 12; v2.18.0).
  async function purgeAuditLogs(months) {
    if (!Permissions.isAdmin()) throw new Error('Apenas os Administradores podem limpar o registo de auditoria.');
    var m = Math.max(12, Math.round(Number(months) || 24));
    var n;
    if (state.mode === 'cloud') {
      n = await App.Cloud.purgeAuditLogs(m);
      await refreshFromCloud();
    } else {
      var limit = new Date();
      limit.setMonth(limit.getMonth() - m);
      var before = (state.auditLogs || []).length;
      state.auditLogs = (state.auditLogs || []).filter(function (e) { return !e.createdAt || Date.parse(e.createdAt) >= limit.getTime(); });
      n = before - state.auditLogs.length;
      saveLocal();
    }
    notify();
    return n;
  }

  function clearLocalData() {
    var empty = App.createEmptyData();
    state.members = empty.members;
    state.absences = empty.absences;
    state.internRotations = empty.internRotations || [];
    state.internEvaluations = empty.internEvaluations || [];
    state.studentEvaluations = empty.studentEvaluations || [];
    state.auditLogs = [];
    state.vacationEntitlements = [];
    setDuty({});
    state.assignments = [];
    state.anonMembers = [];
    state.anonAbsences = [];
    state.organization = null;
    state.coverageRules = empty.coverageRules;
    state.settings = empty.settings;
    state.demoUserId = null;
    saveLocal();
    notify();
  }

  function exportBackupJSON() {
    return JSON.stringify({
      version: 2,
      // Só a cópia de um Administrador (ou de dados locais) é completa e pode ser reposta na Cloud (v2.21.0).
      complete: state.mode !== 'cloud' || isAdmin(getCurrentUser()),
      exportedAt: new Date().toISOString(),
      // (v2.20.0) Áreas, enfermarias e histórico de colocações: sem eles, um restauro perdia quem esteve onde e quando.
      organization: getOrganization(),
      members: state.members,
      assignments: state.assignments || [],
      absences: state.absences,
      vacationEntitlements: state.vacationEntitlements || [],
      dutyShifts: state.dutyShifts,
      dutySwaps: state.dutySwaps,
      dutyTeams: state.dutyTeams,
      dutyRotation: state.dutyRotation,
      internRotations: state.internRotations,
      internEvaluations: state.internEvaluations,
      studentEvaluations: state.studentEvaluations,
      coverageRules: state.coverageRules,
      settings: state.settings
    }, null, 2);
  }

  // ---------------------------------------------------------------------------
  // Repor uma cópia de segurança na Cloud (só Administradores; v2.21.0)
  // ---------------------------------------------------------------------------
  // Lê o ficheiro e descreve o que a reposição mudaria, sem alterar nada.
  function inspectBackup(json) {
    if (state.mode !== 'cloud' || !Permissions.isAdmin()) throw new Error('Apenas um Administrador, com sessão iniciada, pode repor uma cópia na Cloud.');
    var b;
    try { b = JSON.parse(json); } catch (e) { b = null; }
    if (!b || !Array.isArray(b.members) || !b.members.length || !Array.isArray(b.absences)) {
      throw new Error('Este ficheiro não é uma cópia de segurança da Gestão de Pessoas.');
    }
    if (b.complete === false) {
      throw new Error('Esta cópia foi feita por um Coordenador e pode não conter todos os dados do Serviço. Escolha uma cópia feita por um Administrador.');
    }
    var me = getCurrentUser();
    if (!b.members.some(function (m) { return m.id === me.id && m.role === 'administrador' && m.active !== false; })) {
      throw new Error('Nesta cópia, a sua ficha não existe ou não é de Administrador: ao repô-la, perderia o acesso. Peça a outro Administrador que o faça.');
    }
    b.members = b.members.map(normalizeMember);
    var inCopy = {};
    b.members.forEach(function (m) { inCopy[m.id] = true; });
    var evals = function (x) { return (x.internEvaluations || []).length + (x.studentEvaluations || []).length; };
    return {
      backup: b,
      exportedAt: b.exportedAt || null,
      hasAssignments: Array.isArray(b.assignments) && b.assignments.length > 0,
      removed: state.members.filter(function (m) { return !inCopy[m.id]; }).map(App.formatMemberName),
      rows: [
        ['Pessoas', state.members.length, b.members.length],
        ['Colocações', (state.assignments || []).length, (b.assignments || []).length],
        ['Ausências', state.absences.length, b.absences.length],
        ['Estágios', state.internRotations.length, (b.internRotations || []).length],
        ['Avaliações', evals(state), evals(b)],
        ['Turnos de urgência importados ou extra', state.dutyShifts.length, b.dutyShifts ? b.dutyShifts.length : state.dutyShifts.length],
        ['Regras de cobertura', state.coverageRules.length, (b.coverageRules || []).length]
      ]
    };
  }

  async function restoreBackup(backup) {
    if (state.mode !== 'cloud' || !Permissions.isAdmin()) throw new Error('Apenas um Administrador, com sessão iniciada, pode repor uma cópia na Cloud.');
    var res = await App.Cloud.restoreBackup(backup);
    await refreshFromCloud();
    return res;
  }

  function importBackupJSON(jsonText) {
    if (state.mode !== 'local') {
      throw new Error('Importação JSON direta disponível apenas no Modo Local.');
    }
    var parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.members) || !Array.isArray(parsed.absences)) {
      throw new Error('Ficheiro JSON inválido.');
    }
    setOrganization(parsed.organization);
    state.members = parsed.members.map(normalizeMember);
    // As cópias anteriores à versão 2.20.0 não têm colocações: vale a enfermaria indicada em cada ficha.
    state.assignments = Array.isArray(parsed.assignments) ? parsed.assignments : [];
    state.absences = parsed.absences;
    state.vacationEntitlements = parsed.vacationEntitlements || [];
    setDuty(parsed);
    state.internRotations = parsed.internRotations || [];
    state.internEvaluations = parsed.internEvaluations || [];
    state.studentEvaluations = parsed.studentEvaluations || [];
    state.coverageRules = parsed.coverageRules || state.coverageRules;
    state.settings = parsed.settings || state.settings;
    state.demoUserId = (parsed.members[0] && parsed.members[0].id) || state.demoUserId;
    saveLocal();
    notify();
  }

  function isMemberActiveOnDate(member, isoDate) {
    if (!member || member.active === false) return false;
    if (member.stayStartDate && isoDate < member.stayStartDate) return false;
    if (member.stayEndDate && isoDate > member.stayEndDate) return false;
    return true;
  }

  function isMemberActiveInRange(member, startIso, endIso) {
    if (!member || member.active === false) return false;
    if (member.stayStartDate && member.stayStartDate > endIso) return false;
    if (member.stayEndDate && member.stayEndDate < startIso) return false;
    return true;
  }

  // Cálculos de Presenças, Cobertura e Análises
  function filterMembers(filters, dateOrRange, opts) {
    var pool = (opts && opts.includeAnonymous) ? getAggregateActiveMembers() : getActiveMembers();
    return pool.filter(function (m) {
      if (dateOrRange) {
        if (typeof dateOrRange === 'string') {
          if (!isMemberActiveOnDate(m, dateOrRange)) return false;
        } else if (dateOrRange.start && dateOrRange.end) {
          if (!isMemberActiveInRange(m, dateOrRange.start, dateOrRange.end)) return false;
        }
      }
      if (!filters) return true;
      if (hasSectorFilter(filters)) {
        // Usa o histórico de colocações: conta a enfermaria em que a pessoa estava nessa data (ou período).
        var secs;
        if (typeof dateOrRange === 'string') secs = [getMemberSectorOn(m, dateOrRange)];
        else if (dateOrRange && dateOrRange.start && dateOrRange.end) secs = getMemberSectorsInRange(m, dateOrRange.start, dateOrRange.end);
        else secs = [m.sector];
        if (!secs.some(function (sid) { return sectorPassesFilter(filters, sid); })) return false;
      }
      if (!App.Flt.match(filters.category, m.category)) return false;
      if (!App.Flt.match(filters.memberId, m.id)) return false;
      return true;
    });
  }

  function getAbsencesOnDay(isoDate, options) {
    options = options || {};
    var includePending = !!options.includePending;
    var includeAnonymous = !!options.includeAnonymous;
    var reasonFilter = App.Flt.isAll(options.reason) ? null : options.reason;
    var source = includeAnonymous ? getAggregateAbsencePool() : absencesForViewer();
    var anonAllowedIds = null;
    if (includeAnonymous && state.mode === 'cloud') {
      anonAllowedIds = {};
      (state.anonMembers || []).forEach(function (am) {
        if (am && am.active !== false && Permissions.canViewSector(am.sector)) {
          anonAllowedIds[am.id] = true;
        }
      });
    }
    var list = [];
    for (var i = 0; i < source.length; i++) {
      var a = source[i];
      // Primeiro a data: verificar as permissões de todas as ausências em cada dia tornava lenta a vista anual (v2.21.0).
      if (a.startDate > isoDate || a.endDate < isoDate) continue;
      if (a.isAnonymous) {
        if (anonAllowedIds && !anonAllowedIds[a.memberId]) continue;
      } else if (!Permissions.canViewAbsence(a)) {
        continue;
      }
      if (a.status === 'rejeitada') continue;
      if (a.status === 'pendente' && !includePending) continue;
      if (reasonFilter && !App.Flt.match(reasonFilter, a.reason)) continue;
      list.push(a);
    }
    getNightRestOnDay(isoDate).forEach(function (r) {
      if (r.isAnonymous ? !includeAnonymous || (anonAllowedIds && !anonAllowedIds[r.memberId]) : !Permissions.canViewMember(getMemberById(r.memberId))) return;
      if (reasonFilter && !App.Flt.match(reasonFilter, r.reason)) return;
      // Já ausente o dia todo: conta a ausência registada.
      if (list.some(function (a) { return a.memberId === r.memberId && (a.period || 'full') === 'full'; })) return;
      list.push(r);
    });
    return list;
  }

  function evaluateCoverageAlertsForDay(isoDate, memberAbsenceMap, customHolidays) {
    if (state.settings.alertOnlyWorkingDays !== false && !D.isWorkingDay(isoDate, customHolidays)) {
      return [];
    }
    // Alunos não contam para os alertas de cobertura mínima (nem por categoria nem no TOTAL)
    var active = getAggregateActiveMembers().filter(function (m) {
      return isMemberActiveOnDate(m, isoDate) && !App.isStudentCategory(m.category);
    });
    var alerts = [];
    if (!active.length) return alerts; // equipa por preencher (ou ainda por carregar): não há o que avaliar
    // A Direção e as Coordenações têm uma única regra conjunta (guardada na enfermaria «Direção», categoria Total):
    // contam-se em conjunto todas as pessoas colocadas na Direção ou numa Coordenação. Outras regras desse grupo são ignoradas.
    var rules = (state.coverageRules || []).filter(function (r) {
      if (!Permissions.canViewSector(r.sector) || App.isStudentCategory(r.category)) return false;
      if (App.isDirSector(r.sector)) return r.sector === DIR_RULE_SECTOR && r.category === 'TOTAL';
      return App.CONFIG.SECTORS.some(function (x) { return x.id === r.sector; }); // enfermarias removidas não alertam
    });

    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      if (!rule.minPresent || rule.minPresent <= 0) continue;

      var isGroupRule = rule.sector === DIR_RULE_SECTOR;
      var pool = active.filter(function (m) {
        var sec = getMemberSectorOn(m, isoDate);
        if (isGroupRule) return App.isDirSector(sec);
        if (sec !== rule.sector) return false;
        if (rule.category !== 'TOTAL' && m.category !== rule.category) return false;
        return true;
      });
      // (v3.0.2) Ninguém colocado também é falta de cobertura: zero presentes, abaixo do mínimo.

      var presentFTE = 0;
      var presentFull = 0;
      for (var j = 0; j < pool.length; j++) {
        var absList = memberAbsenceMap[pool[j].id] || [];
        var absentFactor = 0;
        var hasMorning = false;
        var hasAfternoon = false;
        for (var k = 0; k < absList.length; k++) {
          if (absList[k].period === 'full') { absentFactor = 1; break; }
          if (absList[k].period === 'morning') hasMorning = true;
          if (absList[k].period === 'afternoon') hasAfternoon = true;
        }
        if (absentFactor < 1) {
          if (hasMorning && hasAfternoon) absentFactor = 1;
          else if (hasMorning || hasAfternoon) absentFactor = 0.5;
        }
        var pres = 1 - absentFactor;
        presentFTE += pres;
        if (pres > 0) presentFull += pres;
      }

      if (presentFTE < rule.minPresent) {
        alerts.push({
          date: isoDate,
          sector: rule.sector,
          category: rule.category,
          minPresent: rule.minPresent,
          actualPresent: presentFTE,
          totalInGroup: pool.length
        });
      }
    }
    return alerts;
  }

  function getDaySnapshot(isoDate, options) {
    options = options || {};
    var customHolidays = state.settings.customHolidays || [];
    var holiday = D.getHoliday(isoDate, customHolidays);
    var weekend = D.isWeekend(isoDate);

    // Mapa global de ausências (sem filtros de sector/categoria/pessoa para alertas de cobertura fiáveis)
    var allAbsencesDay = getAbsencesOnDay(isoDate, { includePending: options.includePending, includeAnonymous: true });
    var globalMemberAbsMap = {};
    for (var i = 0; i < allAbsencesDay.length; i++) {
      var ab = allAbsencesDay[i];
      if (!globalMemberAbsMap[ab.memberId]) globalMemberAbsMap[ab.memberId] = [];
      globalMemberAbsMap[ab.memberId].push(ab);
    }

    var filteredAbsencesDay = getAbsencesOnDay(isoDate, {
      includePending: options.includePending,
      reason: options.reason,
      includeAnonymous: true
    });
    var filteredMemberAbsMap = {};
    for (var j = 0; j < filteredAbsencesDay.length; j++) {
      var fab = filteredAbsencesDay[j];
      if (!filteredMemberAbsMap[fab.memberId]) filteredMemberAbsMap[fab.memberId] = [];
      filteredMemberAbsMap[fab.memberId].push(fab);
    }

    var members = filterMembers(options.filters, isoDate, { includeAnonymous: true });

    var presentByCategory = {};
    var absentByCategory = {};
    var partialByCategory = {};
    var categoryTotals = {};
    App.CONFIG.CATEGORIES.forEach(function (c) {
      presentByCategory[c.id] = [];
      absentByCategory[c.id] = [];
      partialByCategory[c.id] = [];
      categoryTotals[c.id] = { total: 0, presentFull: 0, partial: 0, absentFull: 0, presentFTE: 0, absentFTE: 0 };
    });

    var sectorMatrix = {};
    App.CONFIG.SECTORS.forEach(function (s) {
      sectorMatrix[s.id] = { total: 0, presentFTE: 0, byCategory: {} };
      App.CONFIG.CATEGORIES.forEach(function (c) {
        sectorMatrix[s.id].byCategory[c.id] = { total: 0, presentFTE: 0 };
      });
    });

    var totalPresentFTE = 0;
    var totalPresentFull = 0;
    var totalPartial = 0;
    var totalAbsentFull = 0;
    // Contributo de cada pessoa (sem nome nem id) para as matrizes agregadas por Área, Sector e Categoria.
    var memberRows = [];

    for (var mIdx = 0; mIdx < members.length; mIdx++) {
      var member = members[mIdx];
      var mAbs = filteredMemberAbsMap[member.id] || [];
      var mSector = getMemberSectorOn(member, isoDate);
      var mAbsentFactor = 0;
      if (mAbs.length) {
        var fFull = mAbs.some(function (x) { return x.period === 'full'; });
        var fMorning = mAbs.some(function (x) { return x.period === 'morning'; });
        var fAfternoon = mAbs.some(function (x) { return x.period === 'afternoon'; });
        mAbsentFactor = (fFull || (fMorning && fAfternoon)) ? 1 : 0.5;
      }
      // Nome e motivo só para quem o utilizador pode ver (pessoas anónimas ficam sem identificação).
      var mrPeriod = '';
      if (mAbsentFactor === 0.5) mrPeriod = mAbs.some(function (x) { return x.period === 'morning'; }) ? 'morning' : 'afternoon';
      memberRows.push({
        id: member.isAnonymous ? null : member.id,
        name: member.isAnonymous ? null : App.formatMemberName(member),
        reason: mAbs.length && !member.isAnonymous ? (mAbs[0].isAnonymous ? '' : mAbs[0].reason) : '',
        period: mrPeriod,
        sector: mSector, category: member.category, present: 1 - mAbsentFactor, absent: mAbsentFactor
      });
      var catBucket = categoryTotals[member.category] || (categoryTotals[member.category] = { total: 0, presentFull: 0, partial: 0, absentFull: 0, presentFTE: 0, absentFTE: 0 });
      catBucket.total += 1;

      if (sectorMatrix[mSector]) {
        sectorMatrix[mSector].total += 1;
        if (sectorMatrix[mSector].byCategory[member.category]) {
          sectorMatrix[mSector].byCategory[member.category].total += 1;
        }
      }

      if (mAbs.length === 0) {
        if (!member.isAnonymous) {
          presentByCategory[member.category].push({ member: member, absence: null, presentTurno: 'Dia completo' });
        }
        catBucket.presentFull += 1;
        catBucket.presentFTE += 1;
        totalPresentFull += 1;
        totalPresentFTE += 1;
        if (sectorMatrix[mSector]) {
          sectorMatrix[mSector].presentFTE += 1;
          sectorMatrix[mSector].byCategory[member.category].presentFTE += 1;
        }
      } else {
        var hasFull = mAbs.some(function (x) { return x.period === 'full'; });
        var hasMorning = mAbs.some(function (x) { return x.period === 'morning'; });
        var hasAfternoon = mAbs.some(function (x) { return x.period === 'afternoon'; });

        if (hasFull || (hasMorning && hasAfternoon)) {
          if (!member.isAnonymous) {
            absentByCategory[member.category].push({ member: member, absences: mAbs, isPartial: false });
          }
          catBucket.absentFull += 1;
          catBucket.absentFTE += 1;
          totalAbsentFull += 1;
        } else {
          var availableShift = hasMorning ? 'Presente de Tarde' : 'Presente de Manhã';
          if (!member.isAnonymous) {
            partialByCategory[member.category].push({ member: member, absences: mAbs, presentTurno: availableShift });
            presentByCategory[member.category].push({ member: member, absence: mAbs[0], presentTurno: availableShift });
            absentByCategory[member.category].push({ member: member, absences: mAbs, isPartial: true });
          }
          catBucket.partial += 1;
          catBucket.presentFTE += 0.5;
          catBucket.absentFTE += 0.5;
          totalPartial += 1;
          totalPresentFTE += 0.5;
          if (sectorMatrix[mSector]) {
            sectorMatrix[mSector].presentFTE += 0.5;
            sectorMatrix[mSector].byCategory[member.category].presentFTE += 0.5;
          }
        }
      }
    }

    var allAlerts = evaluateCoverageAlertsForDay(isoDate, globalMemberAbsMap, customHolidays);
    var visibleAlerts = allAlerts;
    if (options.filters && Array.isArray(options.filters.sectors)) {
      visibleAlerts = allAlerts.filter(function (al) {
        return options.filters.sectors.indexOf(al.sector) >= 0;
      });
    } else if (options.filters && !App.Flt.isAll(options.filters.sector)) {
      visibleAlerts = allAlerts.filter(function (al) {
        return App.Flt.match(options.filters.sector, al.sector);
      });
    }

    var totalAbsentFTE = totalAbsentFull + totalPartial * 0.5;

    return {
      date: isoDate,
      isWeekend: weekend,
      holiday: holiday,
      isWorkingDay: !weekend && !holiday,
      membersCount: members.length,
      memberRows: memberRows,
      presentByCategory: presentByCategory,
      absentByCategory: absentByCategory,
      partialByCategory: partialByCategory,
      categoryTotals: categoryTotals,
      sectorMatrix: sectorMatrix,
      coverageAlerts: visibleAlerts,
      allCoverageAlerts: allAlerts,
      totals: {
        total: members.length,
        presentFull: totalPresentFull,
        partial: totalPartial,
        absentFull: totalAbsentFull,
        presentFTE: totalPresentFTE,
        absentFTE: totalAbsentFTE,
        presenceRate: members.length > 0 ? Math.round((totalPresentFTE / members.length) * 1000) / 10 : 100
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Férias por ano (v2.22.0)
  // ---------------------------------------------------------------------------
  // Dias de um ano = dias desse ano (validados, ou os habituais da ficha) + dias por gozar de anos anteriores.
  // Os dias gozados gastam primeiro os de anos anteriores, enquanto o prazo (se houver) o permitir.
  function getVacationSettings() {
    var s = state.settings || {};
    return { startYear: Number(s.vacationStartYear) || 2027, limit: s.vacationCarryLimit || null };
  }

  function vacationCarryText() {
    var v = getVacationSettings();
    return v.limit
      ? 'Os dias de anos anteriores podem ser gozados até ' + Number(v.limit.slice(3)) + ' de ' + D.MONTH_NAMES[Number(v.limit.slice(0, 2)) - 1].toLowerCase() + '.'
      : 'Os dias por gozar passam para os anos seguintes, sem limite de tempo.';
  }

  function getVacationEntitlement(memberId, year) {
    return (state.vacationEntitlements || []).find(function (v) { return v.memberId === memberId && v.year === year; }) || null;
  }

  // Dias úteis de férias de uma pessoa, por ano: { 2027: [{ iso, days, approved }] }, primeiro os aprovados.
  // «extra» é uma ausência ainda não gravada (ou a versão em edição de uma já gravada).
  function vacationDaysByYear(memberId, extra) {
    var customHolidays = state.settings.customHolidays || [];
    var list = absencesForViewer().filter(function (a) {
      return a.memberId === memberId && a.reason === 'Férias' && a.status !== 'rejeitada' && !(extra && a.id === extra.id);
    });
    if (extra) list.push(extra);
    // Aprovadas primeiro: um dia já aprovado não volta a contar por constar também de um pedido pendente.
    list.sort(function (a, b) {
      return (a.status === 'aprovada' ? 0 : 1) - (b.status === 'aprovada' ? 0 : 1) || a.startDate.localeCompare(b.startDate);
    });
    var taken = {};
    var byYear = {};
    list.forEach(function (a) {
      D.eachDayBetween(a.startDate, a.endDate).forEach(function (iso) {
        var days = D.isWorkingDay(iso, customHolidays) ? takeDay(taken, iso, a.period) : 0;
        var y = Number(iso.slice(0, 4));
        if (days) (byYear[y] = byYear[y] || []).push({ iso: iso, days: days, approved: a.status === 'aprovada' });
      });
    });
    return byYear;
  }

  // Primeiro ano cujos dias por gozar transitam: o das Definições ou, se for posterior, o da chegada da pessoa.
  function firstCarryYear(member) {
    var first = member.stayStartDate || null;
    (state.assignments || []).forEach(function (a) {
      if (a.memberId === member.id && !member.stayStartDate && (!first || a.startDate < first)) first = a.startDate;
    });
    return Math.max(getVacationSettings().startYear, first ? Number(first.slice(0, 4)) : 0);
  }

  function computeVacationYear(member, year, byYear) {
    var ent = getVacationEntitlement(member.id, year);
    var isDefault = !ent || ent.days === null || ent.days === undefined;
    var base = isDefault ? Number(member.vacationQuota != null ? member.vacationQuota : 22) : ent.days;
    var auto = 0;
    if (year > firstCarryYear(member)) auto = computeVacationYear(member, year - 1, byYear).leftover;
    var carried = ent && ent.carried !== null && ent.carried !== undefined ? ent.carried : auto;
    var limit = getVacationSettings().limit;
    var limitIso = limit ? year + '-' + limit : null;
    var carryLeft = carried;
    var baseLeft = base;
    var r = { auto: auto, base: base, isDefault: isDefault, carried: carried, used: 0, pending: 0, excess: 0, excessUsed: 0, excessDays: {}, entitlement: ent };
    var usedCarry = 0;
    var usedBase = 0;
    (byYear[year] || []).forEach(function (d) {
      var fromCarry = !limitIso || d.iso <= limitIso ? Math.min(carryLeft, d.days) : 0;
      var fromBase = Math.min(baseLeft, d.days - fromCarry);
      var over = d.days - fromCarry - fromBase;
      carryLeft -= fromCarry;
      baseLeft -= fromBase;
      if (d.approved) {
        r.used += d.days;
        usedCarry += fromCarry;
        usedBase += d.days - fromCarry;
      } else r.pending += d.days;
      if (over > 0) {
        r.excess += over;
        if (d.approved) r.excessUsed += over;
        r.excessDays[d.iso] = true;
      }
    });
    // Depois do prazo, os dias de anos anteriores que não foram gozados deixam de contar.
    r.expired = limitIso && todayISO() > limitIso ? carried - usedCarry : 0;
    r.leftover = Math.max(0, base - usedBase) + (limitIso ? 0 : Math.max(0, carried - usedCarry));
    return r;
  }

  function getMemberVacationBalance(memberId, year, extra) {
    var member = getMemberById(memberId) || { id: memberId };
    var byYear = vacationDaysByYear(memberId, extra);
    var r = computeVacationYear(member, year, byYear);
    var total = r.base + r.carried - r.expired;
    var ent = r.entitlement;
    return {
      year: year,
      quota: total,
      baseDays: r.base,
      isDefault: r.isDefault,
      carriedDays: r.carried,
      expiredDays: r.expired,
      usedDays: r.used,
      pendingDays: r.pending,
      remainingDays: Math.max(0, total - r.used),
      projectedRemaining: total - r.used - r.pending,
      excessDays: r.excess,
      // Dias gozados a mais no ano anterior: não se descontam neste, mas ficam à vista (v2.23.0).
      previousExcess: computeVacationYear(member, year - 1, byYear).excessUsed,
      proposal: ent && ent.proposedDays !== null && ent.proposedDays !== undefined
        ? { days: ent.proposedDays, carried: ent.proposedCarried !== undefined ? ent.proposedCarried : null, note: ent.proposedNote || '' } : null
    };
  }

  function getAutomaticCarry(memberId, year) {
    var member = getMemberById(memberId);
    return member ? computeVacationYear(member, year, vacationDaysByYear(memberId)).auto : 0;
  }

  // Dias de férias em excesso, por pessoa. Guardados até à alteração seguinte: os calendários consultam-nos em cada célula.
  var excessCache = null;
  // A ausência excede o saldo de férias? Com «iso», só nesse dia; com «from» e «to», só nesse intervalo.
  function isOverBalance(absence, iso, from, to) {
    if (!absence || absence.reason !== 'Férias' || absence.status === 'rejeitada' || absence.isAnonymous) return false;
    var user = getCurrentUser();
    if (!user || (App.isMemberRole(user.role) && absence.memberId !== user.id)) return false;
    if (!excessCache || excessCache.user !== user.id) excessCache = { user: user.id, days: {} };
    var days = excessCache.days[absence.memberId];
    if (!days) {
      days = {};
      var member = getMemberById(absence.memberId);
      if (!member) return false;
      var byYear = vacationDaysByYear(member.id);
      Object.keys(byYear).forEach(function (y) { Object.assign(days, computeVacationYear(member, Number(y), byYear).excessDays); });
      excessCache.days[absence.memberId] = days;
    }
    if (iso) return !!days[iso];
    var start = from && from > absence.startDate ? from : absence.startDate;
    var end = to && to < absence.endDate ? to : absence.endDate;
    return Object.keys(days).some(function (d) { return d >= start && d <= end; });
  }

  // ---------------------------------------------------------------------------
  // Escalas de urgência (v2.23.0)
  // ---------------------------------------------------------------------------
  function dutyLabel(x) {
    return App.Duty.serviceLabel(x) + ', ' + D.formatDatePT(x.date) + ' (' + x.shift + ')';
  }

  // Tipos de registo: turnos (da escala interna e extra na externa), trocas e equipas. Em modo Cloud, a base de dados aplica as mesmas regras.
  var DUTY_KINDS = {
    shift: {
      key: 'dutyShifts', entity: 'escala',
      can: function () { return Permissions.canManageDuty(); },
      check: function (x) {
        if (!x.memberId && !(x.service === 'interna' && x.personName)) throw new Error(x.service === 'interna' ? 'Escolha a pessoa ou escreva o nome.' : 'Escolha a pessoa.');
        if (!x.date) throw new Error('Indique a data.');
        if (x.service === 'interna') {
          if (!x.unit) throw new Error('Indique a UI.');
          var same = state.dutyShifts.filter(function (e) { return e.id !== x.id && e.service === 'interna' && e.unit === x.unit && e.date === x.date && e.shift === x.shift; });
          if (same.some(function (e) { return e.slot === x.slot; })) throw new Error('Esse lugar já está ocupado: atualize a página.');
          if (same.some(function (e) { return x.memberId ? e.memberId === x.memberId : !e.memberId && App.Duty.normalizeName(e.personName) === App.Duty.normalizeName(x.personName); })) {
            throw new Error('Esta pessoa já está escalada nesse turno.');
          }
          return;
        }
        if (x.shift === 'dia' && App.Duty.isWorkday(x.date)) throw new Error('Nos dias úteis, a Urgência Externa só tem turno da noite.');
        if (App.Duty.list(x.date, x.date).some(function (e) { return e.service === 'externa' && e.shift === x.shift && e.memberId === x.memberId && e.shiftId !== x.id; })) {
          throw new Error('Esta pessoa já está escalada nesse turno.');
        }
      },
      text: function (x) { return (x.service === 'interna' ? 'Turno: ' : 'Turno extra: ') + dutyLabel(x) + (x.memberId ? '' : ' · ' + x.personName); }
    },
    swap: {
      key: 'dutySwaps', entity: 'troca',
      can: function () { return Permissions.canManageDuty(); },
      check: function (x) {
        if (!x.date) throw new Error('Indique a data.');
        if (x.service === 'interna' && !x.unit) throw new Error('Indique a UI.');
        if (!x.outMemberId && !x.outName) throw new Error('Indique quem sai.');
        if (x.inMemberId && x.inMemberId === x.outMemberId) throw new Error('Quem entra tem de ser diferente de quem sai.');
        if (state.dutySwaps.some(function (w) {
          return w.id !== x.id && w.service === x.service && (w.unit || null) === (x.unit || null) && w.date === x.date && w.shift === x.shift && (w.outMemberId || w.outName) === (x.outMemberId || x.outName);
        })) throw new Error('Já há uma troca desta pessoa nesse turno: altere a existente.');
      },
      text: function (x) { return 'Troca: ' + dutyLabel(x); }
    },
    team: {
      key: 'dutyTeams', entity: 'equipa_urgencia',
      can: function (x) { return Permissions.canManageDutyTeams(x.memberId, x.startDate, x.endDate); },
      check: function (x) {
        if (!x.memberId) throw new Error('Escolha a pessoa.');
        if (!(x.team >= 1 && x.team <= 99 && Math.round(x.team) === x.team)) throw new Error('Indique o número da equipa.');
        if (!x.startDate) throw new Error('Indique a data de início.');
        if (x.endDate && x.endDate < x.startDate) throw new Error('O fim não pode ser anterior ao início.');
        if (state.dutyTeams.some(function (t) {
          return t.id !== x.id && t.memberId === x.memberId && t.team === x.team && (!t.endDate || t.endDate >= x.startDate) && (!x.endDate || x.endDate >= t.startDate);
        })) throw new Error('Já está nessa equipa nessas datas.');
      },
      text: function (x) { return 'Equipa ' + x.team + ' da Urgência Externa'; }
    }
  };

  async function saveDuty(kind, payload) {
    var k = DUTY_KINDS[kind];
    var existing = state[k.key].find(function (x) { return x.id === payload.id; });
    var record = Object.assign({ createdAt: new Date().toISOString() }, existing, payload);
    record.id = record.id || App.uuid();
    record.revision = revisionOf(payload, existing);
    if (kind === 'shift') record.unconfirmed = false;
    if (!k.can(record) || (existing && !k.can(existing))) throw new Error('Sem permissão para alterar as escalas.');
    k.check(record);
    if (state.mode === 'cloud') record = await App.Cloud.upsertDuty(kind, record);
    state[k.key] = state[k.key].filter(function (x) { return x.id !== record.id; }).concat([record]);
    return afterDuty(existing ? 'editar' : 'criar', k, record);
  }

  async function deleteDuty(kind, id) {
    var k = DUTY_KINDS[kind];
    var existing = state[k.key].find(function (x) { return x.id === id; });
    if (!existing) return null;
    if (!k.can(existing)) throw new Error('Sem permissão para alterar as escalas.');
    if (state.mode === 'cloud') await App.Cloud.deleteDuty(kind, id);
    state[k.key] = state[k.key].filter(function (x) { return x.id !== id; });
    return afterDuty('eliminar', k, existing);
  }

  function afterDuty(action, k, record) {
    var m = getMemberById(record.memberId || record.outMemberId);
    recordAudit(action, k.entity, record.id, m ? m.sector : '', k.text(record) + (m ? ' · ' + App.formatMemberName(m) : ''));
    saveLocal();
    notify();
    return record;
  }

  // Relê as folhas do Google ligadas às escalas (v2.28.0). O servidor lê-as e aplica só o que mudou.
  async function refreshDutySheets(force) {
    if (state.mode !== 'cloud' || !Permissions.canViewDuty()) return null;
    lastSheetCheck = Date.now();
    var res = await App.Cloud.refreshDutySheets(force);
    if (res.changed || (res.checked && Permissions.canManageDuty())) await refreshFromCloud(['duty_shifts']);
    return res;
  }

  // Ao abrir a app, ao voltar a ela e ao abrir o separador «Escalas», no máximo de 5 em 5 minutos. Uma falha nunca incomoda quem usa a app.
  var lastSheetCheck = 0;
  function autoRefreshDutySheets() {
    if (state.mode !== 'cloud' || Date.now() - lastSheetCheck < 5 * 60000) return Promise.resolve(null);
    return refreshDutySheets(false).catch(function (e) {
      console.warn('Folhas das escalas não atualizadas:', e && e.message ? e.message : e);
      return null;
    });
  }
  if (global.document && global.document.addEventListener) {
    global.document.addEventListener('visibilitychange', function () {
      if (!global.document.hidden && state.cloudProfileLinked) autoRefreshDutySheets();
    });
  }

  // Confirma quem é um nome novo vindo de uma folha; sem «memberId», é alguém de fora do Serviço.
  async function confirmDutyName(name, memberId) {
    if (!Permissions.canManageDuty()) throw new Error('Sem permissão para alterar as escalas.');
    await App.Cloud.confirmDutyName(name, memberId);
    await refreshFromCloud(['duty_shifts', 'audit_logs']);
  }

  // Substitui a escala de uma UI num mês («AAAA-MM») pela importada; sem linhas, apaga-a. As trocas mantêm-se.
  // Com «link», em modo Cloud, a escala passa a acompanhar essa folha do Google (v2.28.0).
  async function importDutyMonth(month, rows, unit, link) {
    if (!Permissions.canManageDuty()) throw new Error('Sem permissão para importar escalas.');
    if (!App.Duty.UNITS.some(function (u) { return u.id === unit; })) throw new Error('Indique a UI a que pertence a escala.');
    if (state.mode === 'cloud') {
      await App.Cloud.importDutyMonth(month, rows, unit, link);
      await refreshFromCloud(['duty_shifts', 'audit_logs']);
      return;
    }
    state.dutyShifts = state.dutyShifts.filter(function (x) { return x.service !== 'interna' || x.unit !== unit || x.date.slice(0, 7) !== month; })
      .concat(rows.map(function (x) { return Object.assign({ id: App.uuid(), revision: 0, service: 'interna', memberId: null, notes: '' }, x, { unit: unit }); }));
    recordAudit(rows.length ? 'importar' : 'eliminar', 'escala', unit + ' ' + month, '', 'Escala da Urgência Interna ' + unit + ' de ' + month.slice(5) + '/' + month.slice(0, 4) + ': ' + rows.length + ' turnos');
    saveLocal();
    notify();
  }

  function parseDays(value, max, label) {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    var n = Number(String(value).replace(',', '.'));
    if (!isFinite(n) || n < 0 || n > max || Math.round(n * 2) !== n * 2) throw new Error(label + ': indique um número entre 0 e ' + max + ' (pode usar meios dias).');
    return n;
  }

  function putVacationEntitlement(record, action, text) {
    var list = state.vacationEntitlements = state.vacationEntitlements || [];
    var idx = list.findIndex(function (v) { return v.id === record.id || (v.memberId === record.memberId && v.year === record.year); });
    if (idx >= 0) list[idx] = record;
    else list.push(record);
    var m = getMemberById(record.memberId);
    recordAudit(action, 'ferias', record.id, m ? m.sector : '', text + ' de ' + (m ? App.formatMemberName(m) : record.memberId) + ' em ' + record.year);
    saveLocal();
    notify();
    return record;
  }

  // Define (e valida) os dias de férias de uma pessoa num ano. Só Administradores e o Coordenador da área.
  async function saveVacationDays(payload) {
    if (!Permissions.canManageVacationDays(payload.memberId, payload.year)) throw new Error('Sem permissão para definir os dias de férias desta pessoa.');
    var existing = getVacationEntitlement(payload.memberId, payload.year);
    var days = parseDays(payload.days, 200, 'Dias do ano');
    if (days === null) throw new Error('Indique os dias de férias do ano.');
    var record = {
      id: existing ? existing.id : App.uuid(),
      revision: revisionOf(payload, existing),
      memberId: payload.memberId,
      year: payload.year,
      days: days,
      carried: parseDays(payload.carried, 400, 'Dias de anos anteriores'),
      proposedDays: null,
      proposedCarried: null,
      proposedNote: '',
      proposedAt: null,
      decisionNote: (payload.decisionNote || '').trim(),
      decidedAt: new Date().toISOString()
    };
    if (state.mode === 'cloud') record = await App.Cloud.upsertVacationDays(record);
    record = putVacationEntitlement(record, existing ? 'editar' : 'criar', 'Dias de férias');
    if (existing && existing.proposedDays !== null && existing.proposedDays !== undefined) maybeNotifyAbsence(record.id, 'decisao_dias');
    return record;
  }

  // A própria pessoa preenche os seus dias (ou, sem «days», retira o que preencheu). Ficam a aguardar validação.
  async function proposeVacationDays(payload) {
    var user = getCurrentUser();
    var existing = getVacationEntitlement(user.id, payload.year);
    var days = parseDays(payload.days, 200, 'Dias do ano');
    var carried = days === null ? null : parseDays(payload.carried, 400, 'Dias de anos anteriores');
    if (days === null && !(existing && existing.proposedDays !== null)) throw new Error('Indique os dias de férias do ano.');
    var record = Object.assign({ id: App.uuid(), revision: 0, memberId: user.id, year: payload.year, days: null, carried: null, decisionNote: '', decidedAt: null }, existing, {
      proposedDays: days,
      proposedCarried: carried,
      proposedNote: (payload.note || '').trim(),
      proposedAt: days === null ? null : new Date().toISOString()
    });
    if (days !== null) record.decisionNote = '';
    if (state.mode === 'cloud') record = await App.Cloud.proposeVacationDays({ year: payload.year, days: days, carried: carried, note: payload.note });
    record = putVacationEntitlement(record, 'editar', 'Dias de férias preenchidos pelo próprio:');
    if (days !== null) maybeNotifyAbsence(record.id, 'dias');
    return record;
  }

  async function decideVacationDays(id, accept, note) {
    var ent = (state.vacationEntitlements || []).find(function (v) { return v.id === id; });
    if (!ent || ent.proposedDays === null) throw new Error('Este pedido já foi decidido ou retirado.');
    if (!Permissions.canManageVacationDays(ent.memberId, ent.year)) throw new Error('Sem permissão para validar os dias de férias desta pessoa.');
    var record = Object.assign({}, ent, {
      days: accept ? ent.proposedDays : ent.days,
      carried: accept ? ent.proposedCarried : ent.carried,
      proposedDays: null, proposedCarried: null, proposedNote: '', proposedAt: null,
      decisionNote: (note || '').trim() || (accept ? '' : 'Não validado.'),
      decidedAt: new Date().toISOString()
    });
    if (state.mode === 'cloud') record = await App.Cloud.upsertVacationDays(record);
    record = putVacationEntitlement(record, accept ? 'aprovar' : 'rejeitar', 'Dias de férias');
    maybeNotifyAbsence(record.id, 'decisao_dias');
    return record;
  }

  // Pedir para cancelar ou alterar uma ausência própria já aprovada; sem «change», retira o pedido.
  async function requestAbsenceChange(id, change) {
    var a = state.absences.find(function (x) { return x.id === id; });
    if (!a || !Permissions.canRequestChange(a)) throw new Error('Só pode pedir alterações às suas ausências já aprovadas.');
    if (change && change.type === 'alterar') {
      if (!change.start || !change.end || change.start > change.end) throw new Error('O intervalo de datas é inválido.');
      if (change.start === a.startDate && change.end === a.endDate && (change.period || 'full') === (a.period || 'full')) throw new Error('As datas pedidas são iguais às atuais.');
      assertNoOverlap(Object.assign({}, a, { startDate: change.start, endDate: change.end, period: change.period || 'full' }), a);
    }
    var updated;
    if (state.mode === 'cloud') updated = await App.Cloud.requestAbsenceChange(id, change);
    else {
      updated = Object.assign({}, a, { changeResult: null, change: change ? Object.assign({}, change, { note: (change.note || '').trim(), at: new Date().toISOString() }) : null });
      if (updated.change && change.type === 'cancelar') Object.assign(updated.change, { start: null, end: null, period: null });
    }
    updated = putAbsence(updated, 'editar', change ? (change.type === 'cancelar' ? 'Pedido de cancelamento' : 'Pedido de alteração') : 'Retirado o pedido');
    if (change) maybeNotifyAbsence(id, 'pedido');
    return updated;
  }

  async function decideAbsenceChange(id, accept, note) {
    var a = state.absences.find(function (x) { return x.id === id; });
    if (!a || !a.change) throw new Error('Este pedido já foi decidido ou retirado.');
    if (!Permissions.canDecideChange(a)) throw new Error('Sem permissão para decidir este pedido.');
    var c = a.change;
    var updated = Object.assign({}, a, { change: null, changeResult: c.type + (accept ? '_aceite' : '_recusado'), decisionNote: (note || '').trim() || a.decisionNote, decidedAt: new Date().toISOString() });
    if (accept && c.type === 'cancelar') Object.assign(updated, { status: 'rejeitada', cancelledAt: updated.decidedAt });
    if (accept && c.type === 'alterar') {
      Object.assign(updated, { startDate: c.start, endDate: c.end, period: c.period || 'full' });
      assertNoOverlap(updated, a);
    }
    if (state.mode === 'cloud') updated = await App.Cloud.upsertAbsence(updated);
    updated = putAbsence(updated, accept && c.type === 'cancelar' ? 'cancelar' : 'editar',
      (accept ? 'Aceite o pedido de ' : 'Recusado o pedido de ') + (c.type === 'cancelar' ? 'cancelamento' : 'alteração'));
    maybeNotifyAbsence(id, 'decisao_pedido');
    return updated;
  }

  function putAbsence(record, action, text) {
    var idx = state.absences.findIndex(function (x) { return x.id === record.id; });
    if (idx >= 0) state.absences[idx] = record;
    var m = getMemberById(record.memberId);
    recordAudit(action, 'ausencia', record.id, m ? m.sector : '', text + ': ' + (m ? App.formatMemberName(m) : record.memberId) + ' · ' + record.reason + ' (' + D.formatDatePT(record.startDate) + ' a ' + D.formatDatePT(record.endDate) + ')');
    saveLocal();
    notify();
    return record;
  }

  // Pedidos sobre ausências aprovadas e dias de férias por validar, no âmbito de quem está a usar a app.
  function getPendingVacationWork() {
    return {
      changes: state.absences.filter(Permissions.canDecideChange),
      proposals: (state.vacationEntitlements || []).filter(function (v) {
        return v.proposedDays !== null && v.proposedDays !== undefined && !!getMemberById(v.memberId) && Permissions.canManageVacationDays(v.memberId, v.year);
      })
    };
  }

  // Alertas de cobertura nos dias de uma ausência, só dos grupos a que a pessoa pertence (v3.0.2): os outros não dependem dela.
  function simulateAbsenceAlerts(candidateAbsence) {
    var customHolidays = state.settings.customHolidays || [];
    var person = getMemberById(candidateAbsence.memberId);
    var days = D.eachDayBetween(candidateAbsence.startDate, candidateAbsence.endDate);
    var alerts = [];
    for (var i = 0; i < days.length; i++) {
      var day = days[i];
      var dayAbsences = getAbsencesOnDay(day, { includePending: false, includeAnonymous: true }).filter(function (a) {
        return a.id !== candidateAbsence.id;
      });
      dayAbsences.push(candidateAbsence);
      var map = {};
      for (var j = 0; j < dayAbsences.length; j++) {
        var ab = dayAbsences[j];
        if (!map[ab.memberId]) map[ab.memberId] = [];
        map[ab.memberId].push(ab);
      }
      var dayAlerts = evaluateCoverageAlertsForDay(day, map, customHolidays);
      var sector = person ? getMemberSectorOn(person, day) : null;
      for (var k = 0; k < dayAlerts.length; k++) {
        var al = dayAlerts[k];
        var affected = !person || ((al.sector === DIR_RULE_SECTOR ? App.isDirSector(sector) : al.sector === sector) &&
          (al.category === 'TOTAL' || al.category === person.category));
        if (affected) alerts.push(al);
      }
    }
    return alerts;
  }

  function computeAnalytics(startIso, endIso, options) {
    options = options || {};
    var includePending = !!options.includePending;
    var filters = options.filters || {};
    var customHolidays = state.settings.customHolidays || [];
    var members = filterMembers(filters, { start: startIso, end: endIso }, { includeAnonymous: true });
    var memberMap = {};
    members.forEach(function (m) { memberMap[m.id] = m; });

    var days = D.eachDayBetween(startIso, endIso);
    var workingDaysList = days.filter(function (d) { return D.isWorkingDay(d, customHolidays); });
    var workingDaysCount = workingDaysList.length;

    // Inicializar acumuladores
    var byReason = {};
    App.CONFIG.ABSENCE_REASONS.forEach(function (r) {
      byReason[r.id] = { reason: r.id, workingDays: 0, calendarDays: 0, count: 0 };
    });

    var bySector = {};
    App.CONFIG.SECTORS.forEach(function (s) {
      bySector[s.id] = {
        sector: s.id,
        membersCount: 0,
        capacityDays: 0,
        workingDays: 0,
        calendarDays: 0,
        alertDays: 0,
        reasons: {}
      };
      App.CONFIG.ABSENCE_REASONS.forEach(function (r) { bySector[s.id].reasons[r.id] = 0; });
    });

    var byCategory = {};
    App.CONFIG.CATEGORIES.forEach(function (c) {
      byCategory[c.id] = {
        category: c.id,
        membersCount: 0,
        capacityDays: 0,
        workingDays: 0,
        calendarDays: 0,
        reasons: {}
      };
      App.CONFIG.ABSENCE_REASONS.forEach(function (r) { byCategory[c.id].reasons[r.id] = 0; });
    });

    var byPerson = {};
    var monthCapacity = {};
    var episodes = [];
    var byWeekday = [0, 0, 0, 0, 0, 0, 0];
    var refYear = Number(endIso.slice(0, 4));
    var theoreticalCapacity = 0;
    var sectorFiltered = hasSectorFilter(filters);
    members.forEach(function (m) {
      // Capacidade dia a dia, na enfermaria em que a pessoa estava colocada nesse dia (histórico de colocações).
      var mWorkingDays = 0;
      var secSeen = {};
      for (var wIdx = 0; wIdx < workingDaysList.length; wIdx++) {
        var wd = workingDaysList[wIdx];
        if (!isMemberActiveOnDate(m, wd)) continue;
        var wSec = getMemberSectorOn(m, wd);
        if (sectorFiltered && !sectorPassesFilter(filters, wSec)) continue;
        mWorkingDays += 1;
        monthCapacity[wd.slice(0, 7)] = (monthCapacity[wd.slice(0, 7)] || 0) + 1;
        if (bySector[wSec]) {
          bySector[wSec].capacityDays += 1;
          if (!secSeen[wSec]) { secSeen[wSec] = true; bySector[wSec].membersCount += 1; }
        }
      }
      if (!Object.keys(secSeen).length && bySector[m.sector] && !sectorFiltered) {
        bySector[m.sector].membersCount += 1;
      }
      theoreticalCapacity += mWorkingDays;
      if (byCategory[m.category]) {
        byCategory[m.category].membersCount += 1;
        byCategory[m.category].capacityDays += mWorkingDays;
      }
      if (!m.isAnonymous) {
        byPerson[m.id] = {
          member: m,
          capacityDays: mWorkingDays,
          workingDays: 0,
          calendarDays: 0,
          reasons: {},
          vacation: getMemberVacationBalance(m.id, refYear)
        };
        App.CONFIG.ABSENCE_REASONS.forEach(function (r) { byPerson[m.id].reasons[r.id] = 0; });
      }
    });

    // Série mensal dentro do intervalo
    var monthBuckets = {};
    var totalWorkingAbsences = 0;
    var totalCalendarAbsences = 0;
    var matchingRecordsCount = 0;
    var pendingCount = 0;

    // Cada dia de cada pessoa conta uma só vez (v2.20.0). Quando há sobreposição, prevalece o registo aprovado e,
    // entre um estágio e outro motivo (férias durante um estágio externo), prevalece o outro motivo.
    // Entre uma baixa e as férias ainda por corrigir, prevalece a baixa (v3.1.0).
    var overlapRank = function (a) { return (a.status === 'aprovada' ? 0 : 10) + (a.reason === 'Estágio' ? 2 : a.reason === 'Férias' ? 1 : 0); };
    var takenDays = {};
    var allAnalyticsAbsences = getAggregateAbsencePool().slice().sort(function (a, b) { return overlapRank(a) - overlapRank(b); });
    for (var i = 0; i < allAnalyticsAbsences.length; i++) {
      var a = allAnalyticsAbsences[i];
      if (!a.isAnonymous && !Permissions.canViewAbsence(a)) continue;
      if (!memberMap[a.memberId]) continue;
      if (!App.Flt.match(filters.reason, a.reason)) continue;
      if (a.status === 'rejeitada') continue;
      if (a.endDate < startIso || a.startDate > endIso) continue;
      if (a.status === 'pendente') {
        pendingCount += 1;
        if (!includePending) continue;
      }

      matchingRecordsCount += 1;
      var member = memberMap[a.memberId];
      var clampedStart = a.startDate < startIso ? startIso : a.startDate;
      var clampedEnd = a.endDate > endIso ? endIso : a.endDate;
      var spanDays = D.eachDayBetween(clampedStart, clampedEnd);

      var absWork = 0;
      var absCal = 0;
      var secWork = {};

      for (var dIdx = 0; dIdx < spanDays.length; dIdx++) {
        var dayIso = spanDays[dIdx];
        var daySec = getMemberSectorOn(member, dayIso);
        if (sectorFiltered && !sectorPassesFilter(filters, daySec)) continue;
        var factor = takeDay(takenDays, a.memberId + '|' + dayIso, a.period);
        if (!factor) continue;
        absCal += factor;
        var mKey = dayIso.slice(0, 7);
        if (!monthBuckets[mKey]) {
          monthBuckets[mKey] = { month: mKey, workingDays: 0, reasons: {} };
          App.CONFIG.ABSENCE_REASONS.forEach(function (r) { monthBuckets[mKey].reasons[r.id] = 0; });
        }
        if (D.isWorkingDay(dayIso, customHolidays)) {
          absWork += factor;
          byWeekday[D.weekdayMon0(dayIso)] += factor;
          secWork[daySec] = (secWork[daySec] || 0) + factor;
          monthBuckets[mKey].workingDays += factor;
          monthBuckets[mKey].reasons[a.reason] = (monthBuckets[mKey].reasons[a.reason] || 0) + factor;
        }
      }

      totalWorkingAbsences += absWork;
      totalCalendarAbsences += absCal;
      if (absWork > 0) {
        episodes.push({
          memberId: member.id,
          isAnonymous: !!member.isAnonymous,
          category: member.category,
          reason: a.reason,
          startDate: a.startDate,
          endDate: a.endDate,
          workingDays: absWork,
          sectors: Object.keys(secWork)
        });
      }

      if (byReason[a.reason]) {
        byReason[a.reason].workingDays += absWork;
        byReason[a.reason].calendarDays += absCal;
        byReason[a.reason].count += 1;
      }
      Object.keys(secWork).forEach(function (secId) {
        if (!bySector[secId]) return;
        bySector[secId].workingDays += secWork[secId];
        bySector[secId].calendarDays += absCal * (absWork > 0 ? secWork[secId] / absWork : 0);
        bySector[secId].reasons[a.reason] = (bySector[secId].reasons[a.reason] || 0) + secWork[secId];
      });
      if (byCategory[member.category]) {
        byCategory[member.category].workingDays += absWork;
        byCategory[member.category].calendarDays += absCal;
        byCategory[member.category].reasons[a.reason] = (byCategory[member.category].reasons[a.reason] || 0) + absWork;
      }
      if (byPerson[member.id]) {
        byPerson[member.id].workingDays += absWork;
        byPerson[member.id].calendarDays += absCal;
        byPerson[member.id].reasons[a.reason] = (byPerson[member.id].reasons[a.reason] || 0) + absWork;
      }
    }

    // Garantir todos os meses do intervalo na série
    days.forEach(function (dayIso) {
      var mKey = dayIso.slice(0, 7);
      if (!monthBuckets[mKey]) {
        monthBuckets[mKey] = { month: mKey, workingDays: 0, reasons: {} };
        App.CONFIG.ABSENCE_REASONS.forEach(function (r) { monthBuckets[mKey].reasons[r.id] = 0; });
      }
    });

    // Avaliar alertas de cobertura por dia útil
    var alertDaysList = [];
    for (var w = 0; w < workingDaysList.length; w++) {
      var wDay = workingDaysList[w];
      var snap = getDaySnapshot(wDay, { includePending: includePending, filters: filters });
      if (snap.coverageAlerts.length > 0) {
        alertDaysList.push({ date: wDay, alerts: snap.coverageAlerts });
        var alertedSectors = {};
        snap.coverageAlerts.forEach(function (al) {
          alertedSectors[al.sector] = true;
        });
        Object.keys(alertedSectors).forEach(function (sec) {
          if (bySector[sec]) bySector[sec].alertDays += 1;
        });
      }
    }

    var avgPresenceRate = theoreticalCapacity > 0
      ? Math.max(0, Math.round(((theoreticalCapacity - totalWorkingAbsences) / theoreticalCapacity) * 1000) / 10)
      : 100;

    // Taxas por sector, categoria e pessoa (respeitando dias de permanência)
    Object.keys(bySector).forEach(function (secId) {
      var s = bySector[secId];
      var cap = s.capacityDays;
      s.presenceRate = cap > 0 ? Math.max(0, Math.round(((cap - s.workingDays) / cap) * 1000) / 10) : 100;
      s.avgPerPerson = s.membersCount > 0 ? Math.round((s.workingDays / s.membersCount) * 10) / 10 : 0;
    });

    Object.keys(byCategory).forEach(function (catId) {
      var c = byCategory[catId];
      var cap = c.capacityDays;
      c.presenceRate = cap > 0 ? Math.max(0, Math.round(((cap - c.workingDays) / cap) * 1000) / 10) : 100;
      c.avgPerPerson = c.membersCount > 0 ? Math.round((c.workingDays / c.membersCount) * 10) / 10 : 0;
    });

    Object.keys(byPerson).forEach(function (mId) {
      var p = byPerson[mId];
      p.presenceRate = p.capacityDays > 0
        ? Math.max(0, Math.round(((p.capacityDays - p.workingDays) / p.capacityDays) * 1000) / 10)
        : 100;
    });

    Object.keys(monthCapacity).forEach(function (k) {
      if (!monthBuckets[k]) {
        monthBuckets[k] = { month: k, workingDays: 0, reasons: {} };
        App.CONFIG.ABSENCE_REASONS.forEach(function (r) { monthBuckets[k].reasons[r.id] = 0; });
      }
    });
    var monthlySeries = Object.keys(monthBuckets).sort().map(function (k) {
      var mb = monthBuckets[k];
      mb.capacityDays = monthCapacity[k] || 0;
      mb.presenceRate = mb.capacityDays > 0 ? Math.max(0, Math.round(((mb.capacityDays - mb.workingDays) / mb.capacityDays) * 1000) / 10) : 100;
      return mb;
    });

    // Indicadores complementares (v2.8.0): absentismo por doença, episódios, áreas.
    var sickness = App.CONFIG.SICKNESS_REASONS || [];
    var sicknessDays = 0;
    episodes.forEach(function (ep) { if (sickness.indexOf(ep.reason) >= 0) sicknessDays += ep.workingDays; });
    var bands = [
      { id: '1', label: '1 dia ou menos', min: 0, max: 1 },
      { id: '2-3', label: '2 a 3 dias', min: 1, max: 3 },
      { id: '4-7', label: '4 a 7 dias', min: 3, max: 7 },
      { id: '8-30', label: '8 a 30 dias', min: 7, max: 30 },
      { id: '30+', label: 'Mais de 30 dias', min: 30, max: Infinity }
    ].map(function (b) { return Object.assign(b, { count: 0, workingDays: 0 }); });
    episodes.forEach(function (ep) {
      var band = bands.find(function (b) { return ep.workingDays > b.min && ep.workingDays <= b.max; }) || bands[0];
      band.count += 1;
      band.workingDays += ep.workingDays;
    });
    Object.keys(byReason).forEach(function (rk) {
      var r = byReason[rk];
      r.avgDuration = r.count > 0 ? Math.round((r.workingDays / r.count) * 10) / 10 : 0;
    });

    var visibleSecs = Permissions.getVisibleSectors();
    var areaMap = {};
    var areaList = [];
    visibleSecs.forEach(function (sx) {
      var key = App.getSectorGroupKey(sx.id);
      if (!areaMap[key]) {
        var meta = key === 'DIR' ? { name: 'Direção e Coordenações', color: '#475569' } : App.getAreaMeta(key);
        areaMap[key] = { area: key, name: meta.name || key, color: meta.color || '#475569', sectors: [], membersCount: 0, capacityDays: 0, workingDays: 0, sicknessDays: 0, alertDays: 0, reasons: {} };
        App.CONFIG.ABSENCE_REASONS.forEach(function (r) { areaMap[key].reasons[r.id] = 0; });
        areaList.push(areaMap[key]);
      }
      var a = areaMap[key];
      var bs = bySector[sx.id];
      a.sectors.push(sx.id);
      a.membersCount += bs.membersCount;
      a.capacityDays += bs.capacityDays;
      a.workingDays += bs.workingDays;
      App.CONFIG.ABSENCE_REASONS.forEach(function (r) {
        a.reasons[r.id] += bs.reasons[r.id] || 0;
        if (sickness.indexOf(r.id) >= 0) a.sicknessDays += bs.reasons[r.id] || 0;
      });
    });
    alertDaysList.forEach(function (item) {
      var seen = {};
      item.alerts.forEach(function (al) { seen[App.getSectorGroupKey(al.sector)] = true; });
      Object.keys(seen).forEach(function (k) { if (areaMap[k]) areaMap[k].alertDays += 1; });
    });
    areaList.forEach(function (a) {
      a.presenceRate = a.capacityDays > 0 ? Math.max(0, Math.round(((a.capacityDays - a.workingDays) / a.capacityDays) * 1000) / 10) : 100;
      a.absenteeismRate = a.capacityDays > 0 ? Math.round((a.sicknessDays / a.capacityDays) * 1000) / 10 : 0;
      a.avgPerPerson = a.membersCount > 0 ? Math.round((a.workingDays / a.membersCount) * 10) / 10 : 0;
    });
    areaList.sort(function (x, y) {
      var ox = x.area === 'DIR' ? -1 : (App.CONFIG.AREAS || []).findIndex(function (aa) { return aa.id === x.area; });
      var oy = y.area === 'DIR' ? -1 : (App.CONFIG.AREAS || []).findIndex(function (aa) { return aa.id === y.area; });
      return ox - oy;
    });

    return {
      startDate: startIso,
      endDate: endIso,
      workingDaysCount: workingDaysCount,
      calendarDaysCount: days.length,
      membersCount: members.length,
      matchingRecordsCount: matchingRecordsCount,
      pendingCount: pendingCount,
      totalWorkingAbsences: totalWorkingAbsences,
      totalCalendarAbsences: totalCalendarAbsences,
      avgPresenceRate: avgPresenceRate,
      alertDaysList: alertDaysList,
      byReason: Object.keys(byReason).map(function (k) { return byReason[k]; }),
      bySector: Permissions.getVisibleSectors().map(function (s) { return bySector[s.id]; }),
      byCategory: App.CONFIG.CATEGORIES.map(function (c) { return byCategory[c.id]; }),
      byPerson: Object.keys(byPerson).map(function (k) { return byPerson[k]; }).sort(function (a, b) {
        return b.workingDays - a.workingDays;
      }),
      monthlySeries: monthlySeries,
      capacityDays: theoreticalCapacity,
      sicknessDays: sicknessDays,
      absenteeismRate: theoreticalCapacity > 0 ? Math.round((sicknessDays / theoreticalCapacity) * 1000) / 10 : 0,
      episodes: episodes,
      episodesCount: episodes.length,
      avgEpisodeDays: episodes.length ? Math.round((totalWorkingAbsences / episodes.length) * 10) / 10 : 0,
      durationBands: bands,
      byWeekday: byWeekday.slice(0, 5),
      byArea: areaList
    };
  }

  function getVisibleAuditLogs() {
    var user = getCurrentUser();
    if (!user) return [];
    var logs = (state.mode === 'cloud' && state.auditFull) || state.auditLogs || [];
    // v2.13.0: os coordenadores consultam o registo de todas as áreas, como os administradores.
    if (user.role === 'administrador' || user.role === 'coordenador') {
      return logs.slice();
    }
    if (user.role === 'gestor_sector') {
      return logs.filter(function (entry) {
        return entry && userHasSector(user, entry.sector) && !App.isLeadershipRole(entry.actorRole);
      });
    }
    return [];
  }

  function getUpcomingAlerts(opts) {
    opts = opts || {};
    var today = D.todayISO();
    var evalDaysAhead = Number(opts.evalDaysAhead) > 0 ? Number(opts.evalDaysAhead) : 30;
    var covDaysAhead = Number(opts.covDaysAhead) > 0 ? Number(opts.covDaysAhead) : 14;
    var evalLimit = D.addDaysISO(today, evalDaysAhead);

    var pendingApprovals = state.absences.filter(function (a) {
      return Permissions.canApproveAbsence(a);
    }).sort(function (a, b) {
      return a.startDate.localeCompare(b.startDate);
    });

    var upcomingEvaluations = [];
    if (Permissions.canViewInternsTab()) {
      (state.internEvaluations || []).forEach(function (ev) {
        if (!ev || !ev.evaluationDate) return;
        if (ev.evaluationDate < today || ev.evaluationDate > evalLimit) return;
        var m = getMemberById(ev.memberId);
        if (m && Permissions.canViewMember(m)) {
          upcomingEvaluations.push(Object.assign({}, ev, { evaluationKind: 'intern' }));
        }
      });
    }
    if (Permissions.canViewStudentsTab()) {
      (state.studentEvaluations || []).forEach(function (ev) {
        if (!ev || !ev.evaluationDate) return;
        if (ev.evaluationDate < today || ev.evaluationDate > evalLimit) return;
        var m = getMemberById(ev.memberId);
        if (m && Permissions.canViewMember(m)) {
          upcomingEvaluations.push(Object.assign({}, ev, { evaluationKind: 'student' }));
        }
      });
    }
    upcomingEvaluations.sort(function (a, b) {
      return a.evaluationDate.localeCompare(b.evaluationDate);
    });

    var upcomingCoverageAlerts = [];
    var seenCov = {};
    for (var i = 0; i < covDaysAhead; i++) {
      var iso = D.addDaysISO(today, i);
      var snap = getDaySnapshot(iso, { includePending: true });
      if (!snap.isWorkingDay) continue;
      (snap.coverageAlerts || []).forEach(function (al) {
        var key = iso + '|' + al.sector + '|' + al.category;
        if (seenCov[key]) return;
        seenCov[key] = true;
        upcomingCoverageAlerts.push({
          date: iso,
          sector: al.sector,
          category: al.category,
          actualPresent: al.actualPresent,
          minPresent: al.minPresent
        });
      });
    }

    return {
      pendingApprovals: pendingApprovals,
      upcomingEvaluations: upcomingEvaluations,
      upcomingCoverageAlerts: upcomingCoverageAlerts
    };
  }

  function exportCSV(filename, headers, rows) {
    function csvEscape(v) {
      var s = v === null || v === undefined ? '' : String(v);
      // (v3.0.2) Um texto começado por = + - @ seria executado pelo Excel como fórmula; números e telefones ficam como estão.
      if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s.,]+%?$/.test(s)) s = "'" + s;
      if (s.indexOf(';') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    }
    var lines = [headers.map(csvEscape).join(';')];
    for (var i = 0; i < rows.length; i++) {
      lines.push(rows[i].map(csvEscape).join(';'));
    }
    var csvContent = '\uFEFF' + lines.join('\r\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (l) { return l !== fn; });
    };
  }

  // Vista do Serviço (todas as áreas): quem está ausente. Coordenadores e administradores.
  // Em modo Cloud usa a função get_service_overview (sem dados pessoais); em modo local usa os dados locais.
  async function getServiceOverview(fromISO, toISO) {
    if (!Permissions.canViewServiceOverview()) return { members: [], assignments: [], absences: [] };
    if (state.mode === 'cloud') {
      return App.Cloud.getServiceOverview(fromISO, toISO);
    }
    // Administradores e coordenadores vêem o motivo real em todas as áreas (v3.1.0).
    var user = getCurrentUser();
    var admin = isAdmin(user);
    return {
      members: state.members.filter(function (m) { return m.active !== false && m.role !== 'sem_acesso' && m.teamMember !== false; }).map(function (m) {
        return { id: m.id, title: m.title, name: m.name, category: m.category, sector: m.sector, area: App.getSectorArea(m.sector), role: m.role,
          stayStartDate: m.stayStartDate || null, stayEndDate: m.stayEndDate || null };
      }),
      assignments: (state.assignments || []).filter(function (a) {
        return a.startDate <= toISO && (!a.endDate || a.endDate >= fromISO);
      }).map(function (a) { return { memberId: a.memberId, sectorId: a.sectorId, startDate: a.startDate, endDate: a.endDate }; }),
      absences: state.absences.filter(function (a) {
        return a.status === 'aprovada' && a.startDate <= toISO && a.endDate >= fromISO;
      }).map(function (a) {
        var own = admin || user.role === 'coordenador';
        return { memberId: a.memberId, startDate: a.startDate, endDate: a.endDate, period: a.period,
          reason: own ? a.reason : 'Ausência' };
      }),
      rules: (state.coverageRules || []).filter(function (r) {
        return r.minPresent > 0 && !App.isStudentCategory(r.category) &&
          (!App.isDirSector(r.sector) || (r.sector === DIR_RULE_SECTOR && r.category === 'TOTAL'));
      })
        .map(function (r) { return { sector: r.sector, category: r.category, minPresent: r.minPresent }; })
    };
  }

  App.Store = {
    init: init,
    getAbsenceRotation: getAbsenceRotation,
    getSickVacations: getSickVacations,
    getSickVacationsToFix: getSickVacationsToFix,
    vacationWithoutSick: vacationWithoutSick,
    correctSickVacation: correctSickVacation,
    getNightRestOnDay: getNightRestOnDay,
    loadFullAudit: loadFullAudit,
    onSync: function (fn) { syncListeners.push(fn); },
    reconnect: reconnect,
    subscribe: subscribe,
    getState: getViewState,
    getRawState: function () { return state; },
    getCurrentUser: getCurrentUser,
    isCloudProfileLinked: isCloudProfileLinked,
    setDemoUser: setDemoUser,
    getMemberById: function (id) { return viewMember(getMemberById(id)); },
    getActiveMembers: function () { return getActiveMembers().map(viewMember); },
    getAggregateActiveMembers: getAggregateActiveMembers,
    Permissions: Permissions,
    saveAbsence: saveAbsence,
    decideAbsence: decideAbsence,
    requestAbsenceChange: requestAbsenceChange,
    decideAbsenceChange: decideAbsenceChange,
    getVacationSettings: getVacationSettings,
    vacationCarryText: vacationCarryText,
    getVacationEntitlement: getVacationEntitlement,
    getAutomaticCarry: getAutomaticCarry,
    saveVacationDays: saveVacationDays,
    proposeVacationDays: proposeVacationDays,
    decideVacationDays: decideVacationDays,
    getPendingVacationWork: getPendingVacationWork,
    getDutyAreas: getDutyAreas,
    saveDuty: saveDuty,
    deleteDuty: deleteDuty,
    importDutyMonth: importDutyMonth,
    refreshDutySheets: refreshDutySheets,
    autoRefreshDutySheets: autoRefreshDutySheets,
    confirmDutyName: confirmDutyName,
    isOverBalance: isOverBalance,
    deleteAbsence: deleteAbsence,
    saveMember: saveMember,
    inviteMember: inviteMember,
    getAccountStatus: getAccountStatus,
    deleteMember: deleteMember,
    saveAssignment: saveAssignment,
    deleteAssignment: deleteAssignment,
    getMemberAssignments: getMemberAssignments,
    getMemberSectorOn: getMemberSectorOn,
    getMemberMainSector: getMemberMainSector,
    memberInArea: memberInArea,
    getServiceOverview: getServiceOverview,
    getOrganization: getOrganization,
    notifyChange: notify,
    saveArea: saveArea,
    removeArea: removeArea,
    restoreArea: restoreArea,
    saveSector: saveSector,
    saveInternRotation: saveInternRotation,
    deleteInternRotation: deleteInternRotation,
    saveInternEvaluation: saveInternEvaluation,
    deleteInternEvaluation: deleteInternEvaluation,
    getEvaluationConflicts: getEvaluationConflicts,
    formatEvaluationConflictAlert: formatEvaluationConflictAlert,
    getInterns: getInterns,
    getStudents: getStudents,
    saveStudentEvaluation: saveStudentEvaluation,
    deleteStudentEvaluation: deleteStudentEvaluation,
    importTeamMembers: importTeamMembers,
    canImportUnassigned: canImportUnassigned,
    saveCoverageRule: saveCoverageRule,
    updateSettings: updateSettings,
    purgeAuditLogs: purgeAuditLogs,
    clearLocalData: clearLocalData,
    resetDemoData: clearLocalData,
    exportBackupJSON: exportBackupJSON,
    importBackupJSON: importBackupJSON,
    activateCloudSession: activateCloudSession,
    deactivateCloud: deactivateCloud,
    refreshFromCloud: refreshFromCloud,
    queueRefresh: queueRefresh,
    inspectBackup: inspectBackup,
    restoreBackup: restoreBackup,
    isMemberActiveOnDate: isMemberActiveOnDate,
    isMemberActiveInRange: isMemberActiveInRange,
    filterMembers: filterMembers,
    getAbsencesOnDay: getAbsencesOnDay,
    getDaySnapshot: getDaySnapshot,
    getMemberVacationBalance: getMemberVacationBalance,
    findOverlappingAbsence: findOverlappingAbsence,
    overlapMessage: overlapMessage,
    simulateAbsenceAlerts: simulateAbsenceAlerts,
    computeAnalytics: computeAnalytics,
    getVisibleAuditLogs: getVisibleAuditLogs,
    getUpcomingAlerts: getUpcomingAlerts,
    exportCSV: exportCSV
  };
})(window);
