(function (global) {
  'use strict';

  var App = global.App = global.App || {};
  var D = App.Dates;

  var holidaysYear = D.parseISO(D.todayISO()).getFullYear();
  var aboutSubTab = 'resumo'; // 'resumo' | 'manual'

  var teamAreaFilter = App.AreaFilter.create('equipa');
  var teamSort = { by: 'name', dir: 'asc' };
  var teamFilters = {
    areaFilter: teamAreaFilter,
    search: '',
    sector: 'ALL',
    category: 'ALL',
    role: 'ALL',
    specialty: 'ALL',
    status: 'ALL', // 'ALL' | 'active' | 'inactive'
    kind: 'team' // 'team' (membros da equipa) | 'users' (utilizadores fora da equipa; v2.9.0)
  };

  function normalizeSearch(txt) {
    return String(txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  function teamSortValue(m, key, year) {
    switch (key) {
      case 'sector': return App.getSectorMeta(m.sector).label || '';
      case 'category': return m.category || '';
      case 'ident': return m.mecanografico || m.studentNumber || m.omNumber || '';
      case 'specialty': return m.specialty || App.CONFIG.DEFAULT_SPECIALTY || '';
      case 'stay': return m.stayStartDate || m.stayEndDate || '';
      case 'role': {
        var order = Object.keys(App.CONFIG.ROLES);
        return order.indexOf(m.role);
      }
      case 'vacation': return App.Store.getMemberVacationBalance(m.id, year).usedDays;
      case 'status': return m.active === false ? 1 : 0;
      default: return App.formatMemberName(m);
    }
  }

  function teamTh(key, label, tip, isNum) {
    var arrow = teamSort.by === key ? (teamSort.dir === 'asc' ? ' ▲' : ' ▼') : '';
    var inner = tip
      ? '<span class="tip-label" data-tooltip="' + App.escapeHtml(tip) + '">' + App.escapeHtml(label) + '</span>' + arrow
      : App.escapeHtml(label) + arrow;
    return '<th class="sortable' + (teamSort.by === key ? ' sorted' : '') + (isNum ? ' num' : '') + '" data-team-sort="' + key + '" title="Ordenar por ' + App.escapeHtml(label) + '">' + inner + '</th>';
  }

  function sortTeamMembers(list) {
    var year = D.parseISO(D.todayISO()).getFullYear();
    var dir = teamSort.dir === 'desc' ? -1 : 1;
    return list.slice().sort(function (a, b) {
      var va = teamSortValue(a, teamSort.by, year);
      var vb = teamSortValue(b, teamSort.by, year);
      var cmp = (typeof va === 'number' && typeof vb === 'number') ? va - vb : String(va).localeCompare(String(vb), 'pt', { sensitivity: 'base' });
      if (cmp === 0) cmp = App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt', { sensitivity: 'base' });
      return cmp * dir;
    });
  }

  // Âmbitos de acesso em texto (v2.9.0)
  function scopesText(m) {
    return (m.accessScopes || []).map(function (sc) {
      if (sc === 'dir') return 'Direção e Coord.';
      if (sc.indexOf('area:') === 0) return (App.getAreaMeta(sc.slice(5)).name || sc.slice(5));
      if (sc.indexOf('sector:') === 0) return App.getSectorMeta(sc.slice(7)).label;
      return sc;
    }).join(', ');
  }

  function scopesLabel(m) {
    if (m.role === 'administrador') return '<small>Todo o Serviço</small>';
    var t = scopesText(m);
    return t ? '<small>' + App.escapeHtml(t) + '</small>' : '<small style="color:var(--danger);">Sem âmbito</small>';
  }

  // Estado da conta (só para Administradores com Cloud)
  function accountBadge(m) {
    if (!App.Store.Permissions.isAdmin() || App.Store.getState().mode !== 'cloud' || !App.Store.getAccountStatus) return '';
    var st = App.Store.getAccountStatus(m);
    if (st === 'linked') return ' <span class="acc-dot acc-linked" data-tooltip="Conta ativa">●</span>';
    if (st === 'invited') return ' <span class="acc-dot acc-invited" data-tooltip="Convite enviado, por aceitar">●</span>';
    return ' <span class="acc-dot acc-none" data-tooltip="Sem conta">○</span>';
  }

  function getFilteredTeamMembers(flt) {
    flt = flt || teamFilters;
    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var effSec = visibleSectors.length === 1 ? visibleSectors[0].id : (flt.sector || 'ALL');
    var wantUsers = flt.kind === 'users';
    return App.Store.getState().members.filter(function (m) {
      if (!App.Store.Permissions.canViewMember(m)) return false;
      if ((m.teamMember === false) !== wantUsers) return false;
      if (!App.Flt.match(effSec, m.sector)) return false;
      if (flt.areaFilter && !App.AreaFilter.allows(flt.areaFilter, m.sector)) return false;
      if (flt.search) {
        var q = normalizeSearch(flt.search);
        var hay = normalizeSearch(App.formatMemberName(m) + ' ' + (m.email || '') + ' ' + (m.mecanografico || ''));
        if (hay.indexOf(q) < 0) return false;
      }
      if (!App.Flt.match(flt.category, m.category)) return false;
      if (!App.Flt.match(flt.role, m.role)) return false;
      var spec = m.specialty || App.CONFIG.DEFAULT_SPECIALTY;
      if (!App.Flt.match(flt.specialty, spec)) return false;
      if (!App.Flt.matchActive(flt.status, m)) return false;
      return true;
    });
  }

  function formatTeamFiltersSummary(flt) {
    flt = flt || teamFilters;
    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var effSec = visibleSectors.length === 1 ? visibleSectors[0].id : (flt.sector || 'ALL');
    var parts = [
      'Área: ' + (flt.areaFilter ? App.AreaFilter.summary(flt.areaFilter) : 'Todas as áreas'),
      'Sector: ' + App.Flt.label(effSec, 'Todos'),
      'Categoria: ' + App.Flt.label(flt.category, 'Todas'),
      'Função: ' + App.Flt.label(flt.role, 'Todas', function (r) { return (App.CONFIG.ROLES[r] && App.CONFIG.ROLES[r].label) || r; }),
      'Especialidade: ' + App.Flt.label(flt.specialty, 'Todas'),
      'Estado: ' + App.statusFilterLabel(flt.status)
    ];
    return parts.join('  |  ');
  }

  var approvalsAreaFilter = App.AreaFilter.create('aprovacoes');

  function approvalMemberAllowed(memberId) {
    var m = App.Store.getMemberById(memberId);
    return !m || App.AreaFilter.allows(approvalsAreaFilter, m.sector);
  }

  // Hora local da alteração (antes mostrava-se a hora universal, com uma hora de diferença no Verão).
  function auditTime(entry) {
    var d = entry.createdAt ? new Date(entry.createdAt) : null;
    if (!d || isNaN(d.getTime())) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // Valor anterior e novo de cada campo alterado (v2.21.0).
  function auditChangesHtml(entry) {
    if (!(entry.changes || []).length) return '';
    return '<ul class="audit-changes">' + entry.changes.map(function (c) {
      return '<li><strong>' + App.escapeHtml(c.field) + ':</strong> ' + App.escapeHtml(c.old) +
        (entry.action === 'eliminar' ? '' : ' → ' + App.escapeHtml(c['new'])) + '</li>';
    }).join('') + '</ul>';
  }

  function renderApprovals() {
    var user = App.Store.getCurrentUser();
    var state = App.Store.getState();
    var customHolidays = state.settings.customHolidays || [];

    if (user.role === 'consulta') {
      return '<div class="banner banner-info"><div>O perfil <strong>Consulta</strong> tem acesso apenas de leitura e não submete nem aprova pedidos.</div></div>';
    }

    if (App.isMemberRole(user.role)) {
      var year = D.parseISO(D.todayISO()).getFullYear();
      var vac = App.Store.getMemberVacationBalance(user.id, year);
      var myAbsences = state.absences.filter(function (a) { return a.memberId === user.id; })
        .sort(function (a, b) { return b.startDate.localeCompare(a.startDate); });

      var rows = myAbsences.map(function (a) {
        var rMeta = App.getReasonMeta(a.reason);
        var pMeta = App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full;
        var sMeta = App.absenceStatus(a);
        var calc = D.calculateAbsenceDays(a, customHolidays);
        var canEdit = App.Store.Permissions.canEditAbsence(a);
        return (
          '<tr>' +
          '<td>' + D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate) + '</td>' +
          '<td><span class="badge" style="background:' + rMeta.bg + ';color:' + rMeta.text + ';">' + App.escapeHtml(rMeta.label) + '</span></td>' +
          '<td>' + App.escapeHtml(pMeta.label) + '</td>' +
          '<td class="num">' + D.formatNumberPT(calc.workingDays) + 'd</td>' +
          '<td><span class="badge badge-status-' + App.escapeHtml(a.status) + '">' + App.escapeHtml(sMeta.label) + '</span></td>' +
          '<td>' + App.escapeHtml(a.decisionNote || a.notes || '—') + '</td>' +
          '<td>' + (canEdit ? '<button type="button" class="btn btn-secondary btn-xs" data-open-absence="' + App.escapeHtml(a.id) + '">Editar / Cancelar</button>'
            : (App.Store.Permissions.canRequestChange(a) ? '<button type="button" class="btn btn-secondary btn-xs" data-request-change="' + App.escapeHtml(a.id) + '">' + (a.change ? 'Ver o meu pedido' : 'Pedir cancelamento ou alteração') + '</button>' : '—')) + '</td>' +
          '</tr>'
        );
      }).join('');

      return (
        '<div class="stack-md">' +
        '  <div class="grid-4">' +
        '    <div class="kpi-card"><div class="kpi-label">Dias de Férias (' + year + ')</div><div class="kpi-value">' + D.formatNumberPT(vac.quota) + 'd</div><button type="button" class="btn btn-secondary btn-xs" data-vacation-days="' + App.escapeHtml(user.id) + '">Preencher os meus dias</button></div>' +
        '    <div class="kpi-card"><div class="kpi-label">Férias Aprovadas</div><div class="kpi-value">' + D.formatNumberPT(vac.usedDays) + 'd</div></div>' +
        '    <div class="kpi-card"><div class="kpi-label">Férias Pendentes</div><div class="kpi-value">' + D.formatNumberPT(vac.pendingDays) + 'd</div></div>' +
        '    <div class="kpi-card"><div class="kpi-label">Disponível</div><div class="kpi-value" style="color:#0f766e;">' + D.formatNumberPT(vac.remainingDays) + 'd</div>' + App.Vacations.overBadge(vac) + '</div>' +
        '  </div>' +
        '  <div class="card">' +
        '    <div class="card-header"><h3 class="card-title">Os Meus Pedidos de Ausência</h3><button type="button" class="btn btn-primary btn-sm" id="btn-member-new-abs">Novo Pedido</button></div>' +
        '    <div class="table-wrap"><table class="data-table cards"><thead><tr><th>Datas</th><th>Razão</th><th>Período</th><th class="num">Dias Úteis</th><th>Estado</th><th>Notas / Decisão</th><th>Ação</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="7" class="empty-state">Ainda não submeteu pedidos de ausência.</td></tr>') +
        '    </tbody></table></div>' +
        '  </div>' +
        '</div>'
      );
    }

    // Coordenador ou Gestor de Sector
    var pending = state.absences.filter(function (a) {
      return App.Store.Permissions.canApproveAbsence(a) && approvalMemberAllowed(a.memberId);
    }).sort(function (a, b) { return a.startDate.localeCompare(b.startDate); });

    var pendingCards = pending.map(function (a) {
      var m = App.Store.getMemberById(a.memberId);
      if (!m) return '';
      var rMeta = App.getReasonMeta(a.reason);
      var pMeta = App.CONFIG.PERIODS[a.period] || App.CONFIG.PERIODS.full;
      var calc = D.calculateAbsenceDays(a, customHolidays);
      var vac = App.Store.getMemberVacationBalance(m.id, Number(a.startDate.slice(0, 4)));
      var simAlerts = App.Store.simulateAbsenceAlerts(Object.assign({}, a, { status: 'aprovada' }));

      var impactBanner = simAlerts.length > 0
        ? '<div class="banner banner-warning" style="margin-top:8px;"><div><strong>⚠ Impacto na cobertura mínima (' + simAlerts.length + ' alerta(s)):</strong> ' +
          simAlerts.slice(0, 3).map(function (al) {
            return D.formatDatePT(al.date) + ' · ' + al.sector + ' (' + (al.category === 'TOTAL' ? 'Total' : al.category) + ': ' + D.formatNumberPT(al.actualPresent) + '/' + al.minPresent + ')';
          }).join('; ') + (simAlerts.length > 3 ? '...' : '') + '</div></div>'
        : '<div style="margin-top:6px;font-size:12px;color:#16a34a;">✓ Sem quebra de cobertura mínima prevista.</div>';

      return (
        '<div class="card">' +
        '  <div class="card-header" style="margin-bottom:8px;">' +
        '    <div>' +
        App.renderMemberLink(m) +
        '      <span class="badge badge-sector" style="margin-left:6px;">' + App.escapeHtml(m.sector) + '</span>' +
        '      <span class="badge" style="background:' + rMeta.bg + ';color:' + rMeta.text + ';margin-left:6px;">' + App.escapeHtml(rMeta.label) + '</span>' +
        '    </div>' +
        '    <div style="display:flex;gap:8px;">' +
        '      <button type="button" class="btn btn-success btn-sm" data-approve-id="' + App.escapeHtml(a.id) + '">Aprovar</button>' +
        '      <button type="button" class="btn btn-danger btn-sm" data-reject-id="' + App.escapeHtml(a.id) + '">Rejeitar</button>' +
        '      <button type="button" class="btn btn-secondary btn-sm" data-open-absence="' + App.escapeHtml(a.id) + '">Detalhes</button>' +
        '    </div>' +
        '  </div>' +
        '  <div style="font-size:13px;color:var(--text-muted);">' +
        '    <strong>Período:</strong> ' + D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate) + ' (' + App.escapeHtml(pMeta.label) + ') · ' +
        '    <strong>' + D.formatNumberPT(calc.workingDays) + ' dias úteis</strong> · ' +
        '    Saldo Férias: ' + D.formatNumberPT(vac.remainingDays) + 'd disponíveis ' + (App.Store.isOverBalance(a) ? App.Vacations.overBadge(vac) : App.Vacations.previousBadge(vac)) +
        (a.notes ? '<br><strong>Nota:</strong> ' + App.escapeHtml(a.notes) : '') +
        '  </div>' +
        impactBanner +
        '</div>'
      );
    }).join('');

    var recentDecided = state.absences.filter(function (a) {
      if (a.status === 'pendente') return false;
      var m = App.Store.getMemberById(a.memberId);
      if (!m || !App.Store.Permissions.canViewAbsence(a)) return false;
      if (user.role === 'gestor_sector' && App.isLeadershipRole(m.role) && !App.isDirSector(user.sector)) return false;
      if (!App.AreaFilter.allows(approvalsAreaFilter, m.sector)) return false;
      return true;
    }).sort(function (a, b) {
      // (v3.0.2) As decisões mais recentes primeiro (sem data de decisão, conta a de registo).
      var x = Date.parse(a.decidedAt || a.createdAt || '') || 0;
      var y = Date.parse(b.decidedAt || b.createdAt || '') || 0;
      return y - x;
    }).slice(0, 12).map(function (a) {
      var m = App.Store.getMemberById(a.memberId);
      var sMeta = App.absenceStatus(a);
      return (
        '<tr>' +
        '<td>' + (m ? App.renderMemberLink(m) : '') + '</td>' +
        '<td>' + App.escapeHtml(m ? m.sector : '') + '</td>' +
        '<td>' + D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate) + '</td>' +
        '<td>' + App.escapeHtml(a.reason) + '</td>' +
        '<td><span class="badge badge-status-' + App.escapeHtml(a.status) + '">' + App.escapeHtml(sMeta.label) + '</span></td>' +
        '<td>' + App.escapeHtml(a.decisionNote || '—') + '</td>' +
        '</tr>'
      );
    }).join('');

    // (v3.1.0) O Coordenador vê também os pedidos das outras áreas; quem os decide são os respetivos responsáveis.
    var othersRows = user.role !== 'coordenador' ? '' : state.absences.filter(function (a) {
      return (a.status === 'pendente' || a.change) && App.Store.Permissions.canViewAbsence(a) && !App.Store.Permissions.canApproveAbsence(a) &&
        !App.Store.Permissions.canDecideChange(a) && approvalMemberAllowed(a.memberId);
    }).sort(function (a, b) { return a.startDate.localeCompare(b.startDate); }).map(function (a) {
      var m = App.Store.getMemberById(a.memberId);
      return m ? '<tr><td>' + App.renderMemberLink(m) + '</td><td>' + App.escapeHtml(m.sector) + '</td><td>' + D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate) + '</td><td>' + App.escapeHtml(a.reason) + '</td><td>' +
        App.escapeHtml(a.change ? App.Vacations.changeText(a) : 'Por aprovar') + '</td><td><button type="button" class="btn btn-secondary btn-xs" data-open-absence="' + App.escapeHtml(a.id) + '">Ver</button></td></tr>' : '';
    }).join('');
    var othersHtml = othersRows ? '<div class="card"><div class="card-header"><h3 class="card-title">Pedidos de Outras Áreas (só consulta)</h3></div><div class="table-wrap"><table class="data-table cards"><thead><tr><th>Pessoa</th><th>Sector</th><th>Datas</th><th>Razão</th><th>Pedido</th><th>Ação</th></tr></thead><tbody>' + othersRows + '</tbody></table></div></div>' : '';

    var auditSectionHtml = '';
    if (user.role === 'administrador' || user.role === 'coordenador' || user.role === 'gestor_sector') {
      var auditAll = App.Store.getVisibleAuditLogs().filter(function (entry) {
        return !App.AreaFilter.isActive(approvalsAreaFilter) || App.AreaFilter.allows(approvalsAreaFilter, entry.sector);
      });
      // Na Cloud começa-se pelas 200 entradas mais recentes; as restantes lêem-se a pedido (v3.1.0).
      var loaded = App.Store.getVisibleAuditLogs().length;
      var auditMissing = state.mode === 'cloud' && !state.auditFull && state.auditTotal > loaded;
      var auditPage = App.Pager.slice('auditoria', auditAll, JSON.stringify(approvalsAreaFilter), 30, auditMissing
        ? { total: auditAll.length + ' já lidas', button: '<button type="button" class="btn btn-secondary btn-sm" id="audit-load-all">Mostrar todas (' + state.auditTotal + ')</button>' } : null);
      var auditRows = auditPage.items.map(function (entry) {
        var dt = auditTime(entry);
        var actionLabels = { criar: 'Criar', editar: 'Editar', eliminar: 'Eliminar', aprovar: 'Aprovar', rejeitar: 'Rejeitar', repor: 'Repor cópia', cancelar: 'Cancelar', importar: 'Importar', 'delete': 'Limpar' };
        var actionCls = entry.action === 'aprovar'
          ? 'badge-status-aprovada'
          : (entry.action === 'rejeitar' || entry.action === 'eliminar' ? 'badge-status-rejeitada' : 'badge-sector');
        return (
          '<tr>' +
          '<td style="white-space:nowrap;font-size:12px;">' + App.escapeHtml(dt) + '</td>' +
          '<td>' + App.escapeHtml(entry.actorName || 'Sistema') + '</td>' +
          '<td><span class="badge ' + actionCls + '">' + App.escapeHtml(actionLabels[entry.action] || entry.action) + '</span></td>' +
          '<td>' + App.escapeHtml(entry.sector || '—') + '</td>' +
          '<td>' + App.escapeHtml(entry.summary || '') + auditChangesHtml(entry) + '</td>' +
          '</tr>'
        );
      }).join('');
      auditSectionHtml = (
        '  <div class="card">' +
        '    <div class="card-header">' +
        '      <h3 class="card-title">Registo de Auditoria (Últimas Alterações &amp; Decisões)</h3>' +
        '      <button type="button" class="btn btn-secondary btn-sm no-print" id="audit-export-csv">Exportar CSV</button>' +
        '    </div>' +
        '    <p class="help-text" style="margin:0 0 10px;">Da mais recente para a mais antiga. O CSV inclui todas as entradas que pode consultar.</p>' +
        '    <div class="table-wrap"><table class="data-table cards"><thead><tr><th>Data / Hora</th><th>Utilizador</th><th>Ação</th><th>Sector</th><th>Detalhe</th></tr></thead><tbody>' +
        (auditRows || '<tr><td colspan="5" class="empty-state">Sem alterações registadas até ao momento.</td></tr>') +
        '    </tbody></table></div>' + auditPage.html +
        '  </div>'
      );
    }

    var approvalsAreaHtml = App.AreaFilter.render(approvalsAreaFilter, 'apr');
    return (
      '<div class="stack-md">' +
      (approvalsAreaHtml ? '<div class="toolbar-card no-print">' + approvalsAreaHtml + '</div>' : '') +
      '  <div class="card-header" style="margin-bottom:0;"><h3 class="card-title">Pedidos Pendentes para Aprovação (' + pending.length + ')</h3></div>' +
      (pendingCards || '<div class="banner banner-success"><div>Não existem pedidos pendentes no seu âmbito de aprovação.</div></div>') +
      App.Vacations.renderPending(approvalMemberAllowed) +
      othersHtml +
      App.Vacations.renderYearTable(approvalMemberAllowed) +
      '  <div class="card"><div class="card-header"><h3 class="card-title">Decisões Recentes</h3></div>' +
      '    <div class="table-wrap"><table class="data-table cards"><thead><tr><th>Pessoa</th><th>Sector</th><th>Datas</th><th>Razão</th><th>Estado</th><th>Nota</th></tr></thead><tbody>' +
      (recentDecided || '<tr><td colspan="6" class="empty-state">Sem histórico recente.</td></tr>') +
      '    </tbody></table></div>' +
      '  </div>' +
      auditSectionHtml +
      '</div>'
    );
  }

  // (v2.14.0) Membro Plus: só os nomes das pessoas do seu sector (sem contactos, identificação, perfil nem férias).
  function renderLimitedTeam(user) {
    var members = sortTeamMembers(getFilteredTeamMembers(Object.assign({}, teamFilters, { kind: 'team', category: 'ALL', role: 'ALL', specialty: 'ALL' })));
    var page = App.Pager.slice('equipa', members, JSON.stringify([teamFilters, teamSort]));
    var rows = page.items.map(function (m) {
      var sMeta = App.getSectorMeta(m.sector);
      var cMeta = App.getCategoryMeta(m.category);
      var self = m.id === user.id;
      return '<tr style="' + (m.active === false ? 'opacity:0.55;' : '') + '">' +
        '<td>' + App.renderMemberLink(m) + (self ? ' <small style="color:var(--text-light);">(o próprio)</small>' : '') + '</td>' +
        '<td><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">' + App.escapeHtml(sMeta.label) + '</span></td>' +
        '<td><span class="badge" style="background:' + cMeta.bg + ';color:' + cMeta.color + ';">' + App.escapeHtml(cMeta.label) + '</span></td>' +
        '</tr>';
    }).join('');
    return (
      '<div class="stack-md">' +
      '<div class="banner banner-info"><div><strong>Perfil Membro Plus:</strong> visualiza apenas os nomes das pessoas do seu sector (<strong>' + App.escapeHtml(user.sector) + '</strong>), sem os respetivos detalhes.</div></div>' +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">Pessoas do Sector (' + members.length + ')</h3></div>' +
      '    <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '      <input type="search" class="input" id="team-search" placeholder="Pesquisar nome" aria-label="Pesquisar pessoa" value="' + App.escapeHtml(teamFilters.search || '') + '" style="min-width:260px;">' +
      '    </div>' +
      '    <div class="table-wrap"><table class="data-table cards"><thead><tr><th>Nome</th><th>Enfermaria</th><th>Categoria</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="empty-state">Sem pessoas para mostrar.</td></tr>') +
      '    </tbody></table></div>' + page.html +
      '  </div>' +
      '</div>'
    );
  }

  function renderTeam() {
    var user = App.Store.getCurrentUser();
    if (App.Store.Permissions.isLimitedViewer()) return renderLimitedTeam(user);
    var canManage = App.Store.Permissions.canManageTeam();
    var state = App.Store.getState();
    var year = D.parseISO(D.todayISO()).getFullYear();
    var showKindToggle = App.Store.Permissions.isAdmin() || state.members.some(function (m) {
      return m.teamMember === false && App.Store.Permissions.canViewMember(m);
    });
    if (!showKindToggle) teamFilters.kind = 'team';
    var members = sortTeamMembers(getFilteredTeamMembers(teamFilters));

    var scopeBanner = '';
    if (user.role === 'membro') {
      scopeBanner = '<div class="banner banner-info"><div><strong>Perfil Membro Clássico:</strong> visualiza apenas os seus próprios dados individuais e os totais agregados do seu sector (<strong>' + App.escapeHtml(user.sector) + '</strong>).</div></div>';
    } else if (user.role === 'membro_plus') {
      scopeBanner = '<div class="banner banner-info"><div><strong>Perfil Membro Plus:</strong> visualiza todos os elementos do seu sector (<strong>' + App.escapeHtml(user.sector) + '</strong>), excluindo coordenadores.</div></div>';
    } else if (user.role === 'gestor_sector') {
      scopeBanner = '<div class="banner banner-info"><div><strong>Perfil Gestor de Sector:</strong> acrescenta, altera e remove as pessoas do seu sector (<strong>' + App.escapeHtml(user.sector) + '</strong>), com perfil até Membro Plus. As transferências para outras enfermarias são feitas pelo Coordenador.</div></div>';
    } else if (user.role === 'coordenador') {
      var myAreasLbl = App.Store.Permissions.getMyAreas().map(function (x) { return (App.getAreaMeta(x) || {}).name || x; }).join(', ');
      scopeBanner = '<div class="banner banner-info"><div><strong>Perfil Coordenador de Área:</strong> gere a sua área' + (myAreasLbl ? ' (<strong>' + App.escapeHtml(myAreasLbl) + '</strong>)' : '') + ' e consulta, sem poder alterar, a informação das restantes áreas.</div></div>';
    } else if (user.role === 'consulta') {
      scopeBanner = '<div class="banner banner-info"><div><strong>Perfil Consulta:</strong> acesso apenas de leitura ao seu sector (<strong>' + App.escapeHtml(user.sector) + '</strong>), excluindo coordenadores.</div></div>';
    }
    // Utilizadores fora da equipa ou com âmbitos adicionais: o âmbito real são as áreas/enfermarias atribuídas.
    if (user.role !== 'administrador' && (user.teamMember === false || (user.accessScopes || []).length)) {
      var roleLbl = (App.CONFIG.ROLES[user.role] || {}).label || user.role;
      scopeBanner = '<div class="banner banner-info"><div><strong>Perfil ' + App.escapeHtml(roleLbl) + '</strong>' +
        (user.teamMember === false ? ' (' + App.escapeHtml(user.jobTitle || 'fora da equipa') + ')' : '') +
        ': âmbito de acesso — ' + App.escapeHtml((user.teamMember === false ? '' : user.sector + ', ') + (scopesText(user) || '—')) + '.</div></div>';
    }

    var visibleSectors = App.Store.Permissions.getVisibleSectors();
    var aggregateCardHtml = '';
    if (user.role === 'membro') {
      var aggPool = App.Store.getAggregateActiveMembers();
      var aggHeaders = App.CONFIG.CATEGORIES.map(function (c) {
        return '<th class="num">' + App.escapeHtml(c.short) + '</th>';
      }).join('');
      var aggRows = visibleSectors.map(function (s) {
        var secPool = aggPool.filter(function (pm) { return pm.sector === s.id; });
        var cols = App.CONFIG.CATEGORIES.map(function (c) {
          var cnt = secPool.filter(function (pm) { return pm.category === c.id; }).length;
          return '<td class="num">' + cnt + '</td>';
        }).join('');
        return '<tr><td><strong>' + App.escapeHtml(s.label) + '</strong></td>' + cols + '<td class="num"><strong>' + secPool.length + '</strong></td></tr>';
      }).join('');
      aggregateCardHtml = (
        '  <div class="card">' +
        '    <div class="card-header"><h3 class="card-title">Resumo Agregado do Sector (Sector × Categoria)</h3><span class="badge badge-sector">' + aggPool.length + ' elemento(s) ativo(s)</span></div>' +
        '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Sector</th>' + aggHeaders + '<th class="num">Total</th></tr></thead><tbody>' + aggRows + '</tbody></table></div>' +
        '  </div>'
      );
    }

    var teamAreaHtml = App.AreaFilter.render(teamAreaFilter, 'team');

    var catOpts = '<option value="ALL">Todas as Categorias</option>' + App.CONFIG.CATEGORIES.map(function (c) {
      return '<option value="' + App.escapeHtml(c.id) + '"' + App.msSel(teamFilters.category, c.id) + '>' + App.escapeHtml(c.label) + '</option>';
    }).join('');

    var roleOpts = '<option value="ALL">Todas as Funções</option>' + Object.keys(App.CONFIG.ROLES).map(function (k) {
      var r = App.CONFIG.ROLES[k];
      return '<option value="' + k + '"' + App.msSel(teamFilters.role, k) + '>' + App.escapeHtml(r.label) + '</option>';
    }).join('');

    var specsPresent = {};
    state.members.forEach(function (m) {
      if (App.Store.Permissions.canViewMember(m)) specsPresent[m.specialty || App.CONFIG.DEFAULT_SPECIALTY] = true;
    });
    App.CONFIG.MEDICAL_SPECIALTIES.forEach(function (sp) { specsPresent[sp] = true; });
    var specList = Object.keys(specsPresent).sort(function (a, b) { return a.localeCompare(b, 'pt'); });
    var specOpts = '<option value="ALL">Todas as Especialidades</option>' + specList.map(function (sp) {
      return '<option value="' + App.escapeHtml(sp) + '"' + App.msSel(teamFilters.specialty, sp) + '>' + App.escapeHtml(sp) + '</option>';
    }).join('');

    var statusOpts = '<option value="ALL"' + App.msSel(teamFilters.status, 'ALL') + '>Todos os Estados</option>' +
      '<option value="active"' + App.msSel(teamFilters.status, 'active') + '>Ativos</option>' +
      '<option value="inactive"' + App.msSel(teamFilters.status, 'inactive') + '>Inativos</option>';

    var page = App.Pager.slice('equipa', members, JSON.stringify([teamFilters, teamSort]));
    var rows = page.items.map(function (m) {
      var vac = App.Store.getMemberVacationBalance(m.id, year);
      var roleMeta = App.CONFIG.ROLES[m.role] || App.CONFIG.ROLES.membro;
      var roleCls = roleMeta.badgeClass || 'badge-role';
      var sMeta = App.getSectorMeta(m.sector);
      var cMeta = App.getCategoryMeta(m.category);
      var stayLabel = 'Permanente';
      if (m.stayStartDate || m.stayEndDate) {
        stayLabel = (m.stayStartDate ? D.formatDatePT(m.stayStartDate) : '…') + ' a ' + (m.stayEndDate ? D.formatDatePT(m.stayEndDate) : '…');
      }
      var idHtml = '<span style="color:var(--text-light);">—</span>';
      if (App.isMedicalCategory(m.category)) {
        var medLines = [];
        if (m.mecanografico) medLines.push('<small>Mec.: <strong>' + App.escapeHtml(m.mecanografico) + '</strong></small>');
        if (m.omNumber) medLines.push('<small>OM: <strong>' + App.escapeHtml(m.omNumber) + '</strong></small>');
        if (medLines.length) idHtml = medLines.join('<br>');
      } else if (App.isStudentCategory(m.category)) {
        var schoolTxt = (m.medicalSchool || '').trim() || App.CONFIG.DEFAULT_MEDICAL_SCHOOL;
        var yearTxt = (m.curricularYear || '').trim();
        var stuLines = ['<strong>' + App.escapeHtml(schoolTxt) + '</strong>' + (yearTxt ? ' <small style="color:var(--text-muted);">(' + App.escapeHtml(yearTxt) + ')</small>' : '')];
        if (m.studentNumber) stuLines.push('<small style="color:var(--text-light);">Nº ' + App.escapeHtml(m.studentNumber) + '</small>');
        idHtml = stuLines.join('<br>');
      }
      return (
        '<tr style="' + (m.active === false ? 'opacity:0.55;' : '') + '">' +
        '<td>' + App.renderMemberLink(m) + accountBadge(m) +
        '<br><small style="color:var(--text-light);">' + App.escapeHtml(m.email || 'Sem email') + '</small></td>' +
        (m.teamMember === false
          ? '<td>' + scopesLabel(m) + '</td><td><span class="badge badge-nonteam">' + App.escapeHtml(m.jobTitle || 'Fora da equipa') + '</span></td>'
          : '<td><span class="badge" style="background:' + sMeta.bg + ';color:' + sMeta.color + ';">' + App.escapeHtml(sMeta.label) + '</span>' + (m.accessScopes && m.accessScopes.length ? '<br><small style="color:var(--text-light);">+ ' + App.escapeHtml(scopesText(m)) + '</small>' : '') + '</td>' +
            '<td><span class="badge" style="background:' + cMeta.bg + ';color:' + cMeta.color + ';">' + App.escapeHtml(cMeta.label) + '</span></td>') +
        '<td>' + idHtml + '</td>' +
        '<td>' + (m.teamMember === false ? '—' : App.escapeHtml(m.specialty || App.CONFIG.DEFAULT_SPECIALTY)) + '</td>' +
        '<td>' + (m.teamMember === false ? '—' : App.escapeHtml(stayLabel)) + '</td>' +
        '<td><span class="badge ' + App.escapeHtml(roleCls) + '">' + App.escapeHtml(roleMeta.label) + '</span></td>' +
        (m.teamMember === false ? '<td class="num">—</td>' : '<td class="num">' + D.formatNumberPT(vac.usedDays) + ' / ' + D.formatNumberPT(vac.quota) + 'd<br><small style="color:var(--primary);">Disp.: ' + D.formatNumberPT(vac.remainingDays) + 'd</small>' + (vac.excessDays > 0 ? '<br>' + App.Vacations.overBadge(vac) : App.Vacations.previousBadge(vac)) + '</td>') +
        '<td>' + (m.active === false ? '<span class="badge badge-status-rejeitada">Inativo</span>' : '<span class="badge badge-status-aprovada">Ativo</span>') + '</td>' +
        (canManage ? (!App.Store.Permissions.canManageMember(m) && m.id !== user.id
          ? '<td style="white-space:nowrap;"><small style="color:var(--text-light);" data-tooltip="Pessoa de outra área ou com perfil de gestão: só para consulta.">Só consulta</small></td>'
          : (
          '<td style="white-space:nowrap;">' +
          '<button type="button" class="btn btn-secondary btn-xs" data-edit-member="' + App.escapeHtml(m.id) + '">Editar</button> ' +
          (m.id === user.id
            ? '<button type="button" class="btn btn-danger btn-xs" disabled data-tooltip="Não pode remover o seu próprio utilizador ativo.">Remover</button>'
            : '<button type="button" class="btn btn-danger btn-xs" data-delete-member="' + App.escapeHtml(m.id) + '">Remover</button>') +
          '</td>'
        )) : '') +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="stack-md">' +
      scopeBanner +
      aggregateCardHtml +
      '  <div class="card">' +
      '    <div class="card-header">' +
      (showKindToggle
        ? '      <div class="segmented view-tabs" id="team-kind" role="tablist" aria-label="Tipo de pessoas">' +
          '<button type="button" class="segmented-btn' + (teamFilters.kind !== 'users' ? ' active' : '') + '" data-team-kind="team">Membros da Equipa' + (teamFilters.kind !== 'users' ? ' (' + members.length + ')' : '') + '</button>' +
          '<button type="button" class="segmented-btn' + (teamFilters.kind === 'users' ? ' active' : '') + '" data-team-kind="users">Utilizadores fora da equipa' + (teamFilters.kind === 'users' ? ' (' + members.length + ')' : '') + '</button></div>'
        : '      <h3 class="card-title">Membros da Equipa (' + members.length + ')</h3>') +
      '      <div style="display:flex;gap:8px;flex-wrap:wrap;" class="no-print">' +
      '        <button type="button" class="btn btn-secondary btn-sm" id="team-export-csv">Exportar CSV</button>' +
      '        <button type="button" class="btn btn-secondary btn-sm" id="team-export-xlsx">Exportar XLSX</button>' +
      '        <button type="button" class="btn btn-secondary btn-sm" id="team-export-pdf">Exportar PDF</button>' +
      (canManage ? '<button type="button" class="btn btn-secondary btn-sm" id="team-download-template" data-tooltip="Descarregar ficheiro Excel modelo em branco (com listas suspensas e instruções) para preencher e importar a equipa.">Modelo XLSX</button>' : '') +
      (canManage ? '<label class="btn btn-secondary btn-sm" style="cursor:pointer;" data-tooltip="Importar membros a partir do Modelo XLSX. Elementos com email ou nome já existentes são atualizados sem duplicar.">Importar XLSX<input type="file" id="team-import-xlsx" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none;"></label>' : '') +
      (canManage ? '<button type="button" class="btn btn-secondary btn-sm" id="team-invite" data-tooltip="Preparar um email para as pessoas que ainda não criaram conta na app.">Convidar sem conta</button>' : '') +
      '      </div>' +
      '    </div>' +
      (teamAreaHtml ? '    <div style="margin-bottom:10px;">' + teamAreaHtml + '</div>' : '') +
      '    <div class="filters-row no-print" style="margin-bottom:12px;">' +
      '      <input type="search" class="input" id="team-search" placeholder="Pesquisar nome, e-mail ou n.º mecanográfico" aria-label="Pesquisar pessoa" value="' + App.escapeHtml(teamFilters.search || '') + '" style="min-width:260px;">' +
      '      <select class="input-select" multiple data-ms="" id="team-cat-flt" aria-label="Filtrar por categoria">' + catOpts + '</select>' +
      '      <select class="input-select" multiple data-ms="" id="team-role-flt" aria-label="Filtrar por função">' + roleOpts + '</select>' +
      '      <select class="input-select" multiple data-ms="" id="team-spec-flt" aria-label="Filtrar por especialidade">' + specOpts + '</select>' +
      '      <select class="input-select" multiple data-ms="" id="team-status-flt" aria-label="Filtrar por estado">' + statusOpts + '</select>' +
      '      <button type="button" class="btn btn-ghost btn-sm" id="team-flt-reset">Limpar</button>' +
      '    </div>' +
      '    <div class="table-wrap"><table class="data-table cards"><thead><tr>' +
      teamTh('name', 'Nome / Email', '') +
      teamTh('sector', 'Enfermaria', 'Enfermaria actual (e respectiva área). O histórico de colocações está na ficha de cada pessoa.') +
      teamTh('category', 'Categoria', 'Categoria profissional utilizada nos mapas de cobertura mínima.') +
      teamTh('ident', 'Identificação', 'Médicos: Nº Mecanográfico e Nº OM. Alunos: Faculdade de Origem (predefinição FMUL) e Nº de Aluno.') +
      teamTh('specialty', 'Especialidade', 'Especialidade clínica ou área funcional do elemento.') +
      teamTh('stay', 'Permanência', 'Datas de colocação na equipa. Elementos permanentes não têm limite de datas.') +
      teamTh('role', 'Perfil de Acesso', 'Nível de permissões: Administrador, Coordenador de Área, Gestor de Sector, Membro Plus, Membro Clássico, Consulta ou Sem Acesso.') +
      teamTh('vacation', 'Férias (' + year + ')', 'Dias úteis de férias aprovados vs. plafond anual configurado para o elemento.', true) +
      teamTh('status', 'Estado', '') +
      (canManage ? '<th>Ações</th>' : '') +
      '</tr></thead><tbody>' +
      (rows || '<tr><td colspan="' + (canManage ? 10 : 9) + '" class="empty-state">Sem membros para os filtros selecionados.</td></tr>') +
      '    </tbody></table></div>' + page.html +
      '  </div>' +
      '</div>'
    );
  }

  // (v3.1.0) Os Coordenadores consultam as definições do Serviço; só os Administradores as alteram.
  function readOnly(html) {
    return App.Store.Permissions.isAdmin() || !html ? html
      : '<div class="banner banner-info"><div>Só para consulta: estas definições são alteradas pelos Administradores.</div></div><fieldset disabled class="ro-fieldset">' + html + '</fieldset>';
  }

  // Cartão «Áreas e Enfermarias» (sessão na Cloud; Coordenadores só consultam)
  function orgCardHtml() {
    var state = App.Store.getState();
    if (!App.Store.Permissions.canViewServiceOverview()) return '';
    if (state.mode !== 'cloud') {
      return '  <div class="card"><div class="card-header"><h3 class="card-title">Áreas e Enfermarias</h3></div>' +
        '<p style="margin:0;color:var(--text-muted);font-size:13px;">Para criar ou alterar áreas e enfermarias, inicie sessão na Cloud com um perfil de Administrador.</p></div>';
    }
    var org = App.Store.getOrganization();
    var activeAreas = org.areas.filter(function (a) { return a.active !== false; });
    var removedAreas = org.areas.filter(function (a) { return a.active === false; });
    var areaOpts = function (sel) {
      var list = activeAreas.slice();
      var cur = org.areas.find(function (a) { return a.id === sel; });
      if (cur && cur.active === false) list.push(cur);
      return '<option value=""' + (!sel ? ' selected' : '') + '>Direção do Serviço</option>' + list.map(function (a) {
        return '<option value="' + App.escapeHtml(a.id) + '"' + (a.id === sel ? ' selected' : '') + '>' + App.escapeHtml(a.name) + (a.active === false ? ' (removida)' : '') + '</option>';
      }).join('');
    };
    var areaRows = activeAreas.map(function (a) {
      var n = org.sectors.filter(function (x) { return x.areaId === a.id && x.active !== false; }).length;
      return '<tr data-org-area="' + App.escapeHtml(a.id) + '">' +
        '<td><img src="' + App.escapeHtml(App.getAreaBadge(a.id, a.color)) + '" alt="" class="org-area-badge"> <strong>' + App.escapeHtml(a.id) + '</strong></td>' +
        '<td><input type="text" class="input org-area-name" value="' + App.escapeHtml(a.name) + '" aria-label="Nome da área ' + App.escapeHtml(a.id) + '"></td>' +
        '<td><input type="color" class="org-area-color" value="' + App.escapeHtml(a.color) + '" aria-label="Cor da área ' + App.escapeHtml(a.id) + '"></td>' +
        '<td style="color:var(--text-muted);font-size:13px;">' + n + (n === 1 ? ' enfermaria' : ' enfermarias') + '</td>' +
        '<td style="white-space:nowrap;"><button type="button" class="btn btn-secondary btn-xs" data-org-save-area="' + App.escapeHtml(a.id) + '">Guardar</button> ' +
        '<button type="button" class="btn btn-danger btn-xs" data-org-remove-area="' + App.escapeHtml(a.id) + '"' + (activeAreas.length <= 1 ? ' disabled' : '') + '>Remover</button></td>' +
        '</tr>';
    }).join('');
    var removedHtml = removedAreas.length ? (
      '<p class="rules-subtitle" style="margin-top:12px;">Áreas removidas</p>' +
      '<div class="table-wrap"><table class="data-table"><tbody>' + removedAreas.map(function (a) {
        return '<tr class="row-inactive"><td><strong>' + App.escapeHtml(a.id) + '</strong></td><td>' + App.escapeHtml(a.name) + '</td>' +
          '<td><button type="button" class="btn btn-secondary btn-xs" data-org-restore-area="' + App.escapeHtml(a.id) + '">Reativar</button></td></tr>';
      }).join('') + '</tbody></table></div>'
    ) : '';
    var nextCode = (function () {
      for (var c = 69; c <= 90; c++) {
        var L = String.fromCharCode(c);
        if (!org.areas.some(function (a) { return a.id === L; })) return L;
      }
      return '';
    })();
    var newAreaHtml =
      '<div class="org-new-area" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:12px;">' +
      '  <div class="form-field"><label for="org-new-area-id">Nova área: código</label><input type="text" id="org-new-area-id" class="input" maxlength="3" style="width:90px;" value="' + nextCode + '" placeholder="ex.: E"></div>' +
      '  <div class="form-field"><label for="org-new-area-name">Nome</label><input type="text" id="org-new-area-name" class="input" placeholder="ex.: Área ' + (nextCode || 'E') + '"></div>' +
      '  <div class="form-field"><label for="org-new-area-color">Cor</label><input type="color" id="org-new-area-color" value="#8b5cf6"></div>' +
      '  <label class="checkbox-label" style="margin-bottom:8px;"><input type="checkbox" id="org-new-area-coord" checked> Criar também a respetiva Coordenação</label>' +
      '  <button type="button" class="btn btn-primary btn-sm" id="btn-org-add-area">Criar área</button>' +
      '</div>';
    var sectors = org.sectors.slice().sort(function (x, y) { return (x.sortOrder || 0) - (y.sortOrder || 0); });
    var sectorRows = sectors.map(function (x) {
      return '<tr data-org-sector="' + App.escapeHtml(x.id) + '"' + (x.active === false ? ' class="row-inactive"' : '') + '>' +
        '<td><strong>' + App.escapeHtml(x.id) + '</strong>' + (x.isCoordination ? '<br><small style="color:var(--text-light);">Coordenação</small>' : '') + '</td>' +
        '<td><input type="text" class="input org-sector-label" value="' + App.escapeHtml(x.label) + '" aria-label="Nome de ' + App.escapeHtml(x.id) + '"></td>' +
        '<td><select class="input-select org-sector-area" aria-label="Área de ' + App.escapeHtml(x.id) + '">' + areaOpts(x.areaId) + '</select></td>' +
        '<td><input type="color" class="org-sector-color" value="' + App.escapeHtml(x.color || '#0f766e') + '" aria-label="Cor de ' + App.escapeHtml(x.id) + '"></td>' +
        '<td><input type="number" class="input org-sector-order" value="' + (x.sortOrder || 0) + '" style="width:70px;" aria-label="Ordem de ' + App.escapeHtml(x.id) + '"></td>' +
        '<td><label class="checkbox-label"><input type="checkbox" class="org-sector-active"' + (x.active !== false ? ' checked' : '') + '> Ativa</label></td>' +
        '<td><button type="button" class="btn btn-secondary btn-xs" data-org-save-sector="' + App.escapeHtml(x.id) + '">Guardar</button></td>' +
        '</tr>';
    }).join('');
    return (
      '  <div class="card" id="org-card">' +
      '    <div class="card-header"><h3 class="card-title"><span class="tip-label" data-tooltip="Só Administradores. As alterações aplicam-se de imediato a todos os utilizadores.">Áreas e Enfermarias</span></h3></div>' +
      '    <p style="margin:0 0 12px;color:var(--text-muted);font-size:13px;">Crie, renomeie ou remova áreas e altere a sua cor; crie, renomeie, mude de área ou desative enfermarias. Uma área só pode ser removida quando nenhuma das suas enfermarias tiver pessoas ativas; ao removê-la, as suas enfermarias ficam inativas e o histórico mantém-se (pode reativá-la mais tarde). O código de uma enfermaria não pode ser alterado depois de criada (é usado no histórico); para a retirar, desmarque «Ativa». Uma enfermaria só pode ser desativada quando já não tiver pessoas ativas colocadas.</p>' +
      '    <p class="rules-subtitle">Áreas</p>' +
      '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Área</th><th>Nome</th><th>Cor</th><th>Enfermarias</th><th></th></tr></thead><tbody>' + areaRows + '</tbody></table></div>' +
      newAreaHtml + removedHtml +
      '    <p class="rules-subtitle" style="margin-top:18px;">Enfermarias</p>' +
      '    <div class="table-wrap"><table class="data-table"><thead><tr><th>Código</th><th>Nome</th><th>Área</th><th>Cor</th><th>Ordem</th><th>Estado</th><th></th></tr></thead><tbody>' + sectorRows + '</tbody></table></div>' +
      '    <div class="org-new-sector" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:12px;">' +
      '      <div class="form-field"><label for="org-new-id">Nova enfermaria: código</label><input type="text" id="org-new-id" class="input" placeholder="ex.: Med. 2-G"></div>' +
      '      <div class="form-field"><label for="org-new-label">Nome</label><input type="text" id="org-new-label" class="input" placeholder="ex.: Med. 2-G"></div>' +
      '      <div class="form-field"><label for="org-new-area">Área</label><select id="org-new-area" class="input-select">' + areaOpts(activeAreas.length ? activeAreas[0].id : '') + '</select></div>' +
      '      <div class="form-field"><label for="org-new-color">Cor</label><input type="color" id="org-new-color" value="#0f766e"></div>' +
      '      <button type="button" class="btn btn-primary btn-sm" id="btn-org-add-sector">Criar enfermaria</button>' +
      '    </div>' +
      '  </div>'
    );
  }

  function lightBg(hex) {
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return '#e2e8f0';
    var mix = function (v) { var n = Math.round(parseInt(v, 16) * 0.15 + 255 * 0.85); return ('0' + n.toString(16)).slice(-2); };
    return '#' + mix(m[1]) + mix(m[2]) + mix(m[3]);
  }

  function bindOrgCard(container) {
    var card = container.querySelector('#org-card');
    if (!card) return;
    async function run(fn, okMsg) {
      try {
        await fn();
        App.UI.toast(okMsg, 'success');
      } catch (err) {
        App.UI.toast(err && err.message ? err.message : String(err), 'error', 8000);
      }
    }
    card.querySelectorAll('[data-org-save-area]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var row = btn.closest('tr');
        run(function () {
          return App.Store.saveArea({
            id: btn.getAttribute('data-org-save-area'),
            name: row.querySelector('.org-area-name').value,
            color: row.querySelector('.org-area-color').value
          });
        }, 'Área guardada.');
      });
    });
    card.querySelectorAll('[data-org-save-sector]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var row = btn.closest('tr');
        var color = row.querySelector('.org-sector-color').value;
        run(function () {
          return App.Store.saveSector({
            id: btn.getAttribute('data-org-save-sector'),
            label: row.querySelector('.org-sector-label').value,
            areaId: row.querySelector('.org-sector-area').value || null,
            color: color,
            bg: lightBg(color),
            sortOrder: row.querySelector('.org-sector-order').value,
            active: row.querySelector('.org-sector-active').checked
          });
        }, 'Enfermaria guardada.');
      });
    });
    card.querySelectorAll('[data-org-remove-area]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = btn.getAttribute('data-org-remove-area');
        var meta = App.getAreaMeta(id);
        var ok = await App.Modals.openConfirmModal({
          title: 'Remover área',
          message: 'Remover a ' + meta.name + '? As suas enfermarias (incluindo a Coordenação) ficam inativas. O histórico mantém-se e a área pode ser reativada mais tarde.',
          confirmLabel: 'Remover',
          danger: true
        });
        if (!ok) return;
        run(function () { return App.Store.removeArea(id); }, 'Área removida.');
      });
    });
    card.querySelectorAll('[data-org-restore-area]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-org-restore-area');
        run(function () { return App.Store.restoreArea(id); }, 'Área reativada. Reative também as enfermarias de que precisar.');
      });
    });
    var addAreaBtn = card.querySelector('#btn-org-add-area');
    if (addAreaBtn) {
      addAreaBtn.addEventListener('click', function () {
        var color = card.querySelector('#org-new-area-color').value;
        run(function () {
          return App.Store.saveArea({
            isNew: true,
            id: card.querySelector('#org-new-area-id').value,
            name: card.querySelector('#org-new-area-name').value,
            color: color,
            bg: lightBg(color),
            createCoordination: card.querySelector('#org-new-area-coord').checked
          });
        }, 'Área criada.');
      });
    }
    var addBtn = card.querySelector('#btn-org-add-sector');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        var color = card.querySelector('#org-new-color').value;
        var id = card.querySelector('#org-new-id').value;
        run(function () {
          return App.Store.saveSector({
            isNew: true,
            id: id,
            label: card.querySelector('#org-new-label').value || id,
            areaId: card.querySelector('#org-new-area').value || null,
            color: color,
            bg: lightBg(color)
          });
        }, 'Enfermaria criada.');
      });
    }
  }

  var SETTINGS_TAB_KEY = 'gpmi_settings_tab_v1';
  var settingsSubTab = (function () {
    try { return global.localStorage.getItem(SETTINGS_TAB_KEY) || 'aparencia'; } catch (e) { return 'aparencia'; }
  })();

  function renderSettings() {
    var state = App.Store.getState();
    var canEdit = App.Store.Permissions.canManageSettings();
    var year = D.parseISO(D.todayISO()).getFullYear();
    var cloudCfg = App.Cloud.loadSavedConfig() || { url: '', anonKey: '' };

    // Regras de cobertura mínima (exclui a categoria Aluno)
    var ruleColumns = App.CONFIG.CATEGORIES
      .filter(function (c) { return !App.isStudentCategory(c.id); })
      .map(function (c) { return c.id; })
      .concat(['TOTAL']);
    var ruleHeaders = ruleColumns.map(function (c) {
      var lbl = c === 'TOTAL' ? 'Mín. Total' : App.getCategoryMeta(c).short;
      var tip = c === 'TOTAL'
        ? 'Número mínimo total de elementos presentes no sector (todas as categorias somadas).'
        : 'Número mínimo de elementos presentes da categoria ' + App.getCategoryMeta(c).label + '.';
      return '<th class="num"><span class="tip-label" data-tooltip="' + App.escapeHtml(tip) + '">' + App.escapeHtml(lbl) + '</span></th>';
    }).join('');

    var dirRuleHtml = '';
    if (App.Store.Permissions.canViewSector('Direção')) {
      var dirRule = state.coverageRules.find(function (r) { return r.sector === 'Direção' && r.category === 'TOTAL'; });
      var dirNames = (App.CONFIG.SECTORS || []).filter(function (s) { return App.isDirSector(s.id); }).map(function (s) { return s.label; }).join(', ');
      dirRuleHtml =
        '<h4 class="rules-subtitle">Direção e Coordenações</h4>' +
        '<p style="margin:0 0 8px;color:var(--text-muted);font-size:12.5px;">Regra conjunta: contam-se em conjunto todas as pessoas da ' + App.escapeHtml(dirNames) + ', sem distinção de categoria. Só os Administradores a podem alterar.</p>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Grupo</th><th class="num">Mín. presentes</th></tr></thead><tbody>' +
        '<tr><td><strong>Direção/Coordenações</strong></td><td class="num"><input type="number" min="0" max="50" class="input rule-input" data-rule-sector="Direção" data-rule-cat="TOTAL" value="' + (dirRule ? dirRule.minPresent : 0) + '" style="width:68px;text-align:right;"' + (App.Store.Permissions.canManageCoverageRules('Direção') ? '' : ' disabled') + ' aria-label="Mínimo de presentes da Direção e Coordenações"></td></tr>' +
        '</tbody></table></div>';
    }

    var ruleRows = App.Store.Permissions.getVisibleSectors().filter(function (s) { return !App.isDirSector(s.id); }).map(function (s) {
      var cells = ruleColumns.map(function (c) {
        var found = state.coverageRules.find(function (r) { return r.sector === s.id && r.category === c; });
        var val = found ? found.minPresent : 0;
        return (
          '<td class="num">' +
          '<input type="number" min="0" max="50" class="input rule-input" data-rule-sector="' + App.escapeHtml(s.id) + '" data-rule-cat="' + App.escapeHtml(c) + '" value="' + val + '" style="width:68px;text-align:right;"' + (App.Store.Permissions.canManageCoverageRules(s.id) ? '' : ' disabled') + ' aria-label="' + App.escapeHtml('Mínimo de presentes — ' + s.label + ' — ' + (c === 'TOTAL' ? 'total' : c)) + '">' +
          '</td>'
        );
      }).join('');
      var areaName = s.areaId ? App.getAreaMeta(s.areaId).name + ' · ' : '';
      return '<tr><td><strong>' + App.escapeHtml(s.label) + '</strong><br><small style="color:var(--text-light);">' + App.escapeHtml(areaName.replace(/ · $/, '')) + '</small></td>' + cells + '</tr>';
    }).join('');

    // Feriados (multi-ano)
    var baseYear = year;
    var holidayYearsSet = {};
    for (var yOff = -2; yOff <= 5; yOff++) {
      holidayYearsSet[baseYear + yOff] = true;
    }
    holidayYearsSet[holidaysYear] = true;
    var otherCustomCounts = {};
    (state.settings.customHolidays || []).forEach(function (h) {
      if (h && h.date && /^\d{4}-\d{2}-\d{2}$/.test(h.date)) {
        var hy = Number(h.date.slice(0, 4));
        holidayYearsSet[hy] = true;
        if (hy !== holidaysYear) {
          otherCustomCounts[hy] = (otherCustomCounts[hy] || 0) + 1;
        }
      }
    });
    var holidayYears = Object.keys(holidayYearsSet).map(Number).sort(function (a, b) { return a - b; });
    var holidayYearOpts = holidayYears.map(function (hy) {
      return '<option value="' + hy + '"' + (hy === holidaysYear ? ' selected' : '') + '>' + hy + '</option>';
    }).join('');

    var holidayItems = [];
    D.getPortugueseNationalHolidays(holidaysYear).forEach(function (h) {
      holidayItems.push({
        date: h.date,
        name: h.name,
        badgeHtml: '<span class="badge" style="background:#fef3c7;color:#92400e;">Nacional PT</span>',
        delKey: null
      });
    });
    D.getDefaultMunicipalHolidays(holidaysYear).forEach(function (h) {
      holidayItems.push({
        date: h.date,
        name: h.name,
        badgeHtml: '<span class="badge" style="background:#e0f2fe;color:#075985;">Municipal (Lisboa)</span>',
        delKey: null
      });
    });
    (state.settings.customHolidays || []).forEach(function (h) {
      if (!h) return;
      if (h.monthDay) {
        holidayItems.push({
          date: holidaysYear + '-' + h.monthDay,
          name: h.name || 'Feriado Local',
          badgeHtml: '<span class="badge" style="background:#dcfce7;color:#166534;">Personalizado (Anual)</span>',
          delKey: 'md:' + h.monthDay
        });
      } else if (h.date && h.date.slice(0, 4) === String(holidaysYear)) {
        holidayItems.push({
          date: h.date,
          name: h.name || 'Feriado Local',
          badgeHtml: '<span class="badge" style="background:#e0f2fe;color:#075985;">Personalizado</span>',
          delKey: 'dt:' + h.date
        });
      }
    });
    holidayItems.sort(function (a, b) { return a.date.localeCompare(b.date); });

    var holidayRowsHtml = holidayItems.map(function (item) {
      return (
        '<tr>' +
        '<td>' + D.formatDatePT(item.date) + '</td>' +
        '<td>' + App.escapeHtml(item.name) + '</td>' +
        '<td>' + item.badgeHtml + '</td>' +
        '<td>' + (canEdit && item.delKey
          ? '<button type="button" class="btn btn-danger btn-xs" data-del-holiday-key="' + App.escapeHtml(item.delKey) + '">Remover</button>'
          : '—') + '</td>' +
        '</tr>'
      );
    }).join('');

    var otherYearsKeys = Object.keys(otherCustomCounts).map(Number).sort(function (a, b) { return a - b; });
    var otherYearsHtml = otherYearsKeys.length > 0
      ? '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px;font-size:12px;color:var(--text-muted);"><span>Outros anos com feriados personalizados:</span>' +
        otherYearsKeys.map(function (hy) {
          return '<button type="button" class="btn btn-secondary btn-xs" data-jump-hol-year="' + hy + '">' + hy + ' (' + otherCustomCounts[hy] + ')</button>';
        }).join('') +
        '</div>'
      : '';

    var defaultHolDate = holidaysYear + '-' + D.todayISO().slice(5, 10);

    var isCloud = state.mode === 'cloud';
    var activeThemeMode = App.UI.getTheme ? App.UI.getTheme() : 'light';
    var activePalette = App.UI.getPalette ? App.UI.getPalette() : 'teal';
    var activeFont = App.UI.getFont ? App.UI.getFont() : 'system';

    var paletteButtons = (App.CONFIG.COLOR_THEMES || []).map(function (t) {
      var isAct = t.id === activePalette;
      return (
        '<button type="button" class="theme-swatch-btn' + (isAct ? ' active' : '') + '" data-select-palette="' + App.escapeHtml(t.id) + '" data-tooltip="' + App.escapeHtml(t.description) + '">' +
        '  <span class="theme-swatch-dots">' +
        '    <span class="theme-swatch-dot" style="background:' + App.escapeHtml(t.swatchSidebar) + '"></span>' +
        '    <span class="theme-swatch-dot" style="background:' + App.escapeHtml(t.swatchPrimary) + '"></span>' +
        '    <span class="theme-swatch-dot" style="background:' + App.escapeHtml(t.swatchAccent) + '"></span>' +
        '  </span>' +
        '  <span class="theme-swatch-meta">' +
        '    <strong>' + App.escapeHtml(t.label) + '</strong>' +
        '    <small>' + App.escapeHtml(t.description) + '</small>' +
        '  </span>' +
        '</button>'
      );
    }).join('');

    var fontButtons = (App.CONFIG.FONT_THEMES || []).map(function (f) {
      var isAct = f.id === activeFont;
      return (
        '<button type="button" class="font-choice-btn' + (isAct ? ' active' : '') + '" data-select-font="' + App.escapeHtml(f.id) + '" style="font-family:' + App.escapeHtml(f.stack) + ';">' +
        '  <span class="font-choice-sample">' + App.escapeHtml(f.sample) + '</span>' +
        '  <span class="font-choice-label">' + App.escapeHtml(f.label) + '</span>' +
        '</button>'
      );
    }).join('');

    var orgHtml = readOnly(orgCardHtml());
    var checkHtml = placementCheckHtml();
    var tabs = [
      { id: 'aparencia', label: 'Aparência' },
      { id: 'cobertura', label: 'Regras de Cobertura' },
      orgHtml ? { id: 'organizacao', label: 'Áreas e Enfermarias' } : null,
      { id: 'feriados', label: 'Feriados e Férias' },
      { id: 'dados', label: 'Cloud e Cópias de Segurança' },
      checkHtml ? { id: 'verificacao', label: 'Verificação de Colocações' + (lastCheckCount ? ' (' + lastCheckCount + ')' : '') } : null
    ].filter(Boolean);
    if (!tabs.some(function (t) { return t.id === settingsSubTab; })) settingsSubTab = 'aparencia';
    function pane(id) {
      return '<section class="settings-pane" data-settings-pane="' + id + '"' + (settingsSubTab === id ? '' : ' hidden') + '>';
    }
    var tabsHtml = '<div class="toolbar-card no-print"><div class="segmented view-tabs settings-tabs" role="tablist" aria-label="Secções da configuração">' +
      tabs.map(function (t) {
        return '<button type="button" role="tab" class="segmented-btn' + (settingsSubTab === t.id ? ' active' : '') + '" aria-selected="' + (settingsSubTab === t.id ? 'true' : 'false') + '" data-settings-tab="' + t.id + '">' + App.escapeHtml(t.label) + '</button>';
      }).join('') + '</div></div>';

    return (
      '<div class="stack-md">' +
      tabsHtml +
      pane('aparencia') +
      '  <div class="card">' +
      '    <div class="card-header">' +
      '      <h3 class="card-title"><span class="tip-label" data-tooltip="Personalize o tema de cores, claro, intermédio ou escuro, e tipo de letra. As preferências são guardadas neste dispositivo.">Aparência &amp; Interface (Cores &amp; Fontes)</span></h3>' +
      '      <div class="segmented">' +
      '        <button type="button" class="segmented-btn' + (activeThemeMode === 'light' ? ' active' : '') + '" data-select-mode="light">Claro</button>' +
      '        <button type="button" class="segmented-btn' + (activeThemeMode === 'mid' ? ' active' : '') + '" data-select-mode="mid" data-tooltip="O tema Escuro, com as caixas e as tabelas claras.">Intermédio</button>' +
      '        <button type="button" class="segmented-btn' + (activeThemeMode === 'dark' ? ' active' : '') + '" data-select-mode="dark">Escuro</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="stack-md">' +
      '      <div>' +
      '        <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:8px;">Tema de Cores &amp; Grafismo</div>' +
      '        <div class="theme-swatch-grid">' + paletteButtons + '</div>' +
      '      </div>' +
      '      <div>' +
      '        <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:8px;">Tipo de Letra (Fonte da Interface)</div>' +
      '        <div class="font-choice-grid">' + fontButtons + '</div>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +

      '</section>' +
      pane('cobertura') +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title"><span class="tip-label" data-tooltip="Define os limites mínimos de elementos presentes (em FTE) em dias úteis. Valores abaixo do mínimo geram alertas visuais.">Regras de Cobertura Mínima (Presentes em dias úteis)</span></h3></div>' +
      '    <p style="margin:0 0 12px;color:var(--text-muted);font-size:13px;">Defina o mínimo de elementos presentes por sector/categoria (0 = sem mínimo exigido). Os alertas aparecem nos calendários, nas análises e nas aprovações.</p>' +
      (ruleRows ? '<h4 class="rules-subtitle">Enfermarias</h4><div class="table-wrap"><table class="data-table"><thead><tr><th>Enfermaria</th>' + ruleHeaders + '</tr></thead><tbody>' + ruleRows + '</tbody></table></div>' : '') +
      dirRuleHtml +
      '  </div>' +
      '</section>' +
      (orgHtml ? pane('organizacao') + orgHtml + readOnly(dutySettingsHtml()) + '</section>' : '') +
      (checkHtml ? pane('verificacao') + checkHtml + '</section>' : '') +

      pane('dados') +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">Partilha na Cloud &amp; Acessos Diferenciados (Supabase)</h3><span class="badge ' + (isCloud ? 'badge-status-aprovada' : 'badge-status-pendente') + '">' + (isCloud ? 'Ligado à Cloud' : 'Modo Local') + '</span></div>' +
      '    <p style="margin:0 0 12px;color:var(--text-muted);font-size:13px;">Para partilhar a aplicação por link com logins reais e permissões protegidas na base de dados (RLS), crie um projeto gratuito no Supabase, execute o ficheiro <code>supabase/schema.sql</code> e cole aqui as credenciais públicas.</p>' +
      '    <div class="form-grid">' +
      '      <div class="form-field"><label for="sb-url"><span class="tip-label" data-tooltip="Endereço HTTPS único do projeto Supabase (encontrado em Project Settings → API).">Project URL</span></label><input type="url" id="sb-url" class="input" placeholder="https://xxxxx.supabase.co" value="' + App.escapeHtml(cloudCfg.url) + '"></div>' +
      '      <div class="form-field"><label for="sb-key"><span class="tip-label" data-tooltip="Chave pública (publishable / anon key) segura para utilização no cliente; os acessos são protegidos por RLS na base de dados.">Anon Public Key</span></label><input type="text" id="sb-key" class="input" placeholder="eyJ..." value="' + App.escapeHtml(cloudCfg.anonKey) + '"></div>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">' +
      '      <button type="button" class="btn btn-primary btn-sm" id="btn-save-cloud">Guardar Configuração Supabase</button>' +
      (App.Cloud.isConfigured() && !isCloud ? '<button type="button" class="btn btn-secondary btn-sm" id="btn-open-login">Entrar / Criar Conta</button>' : '') +
      (isCloud && App.Store.Permissions.isAdmin() ? '<button type="button" class="btn btn-secondary btn-sm" id="btn-push-local" data-tooltip="Copia membros, ausências e regras guardados localmente neste dispositivo para a base de dados Cloud.">Enviar Dados Locais para Cloud</button>' : '') +
      (isCloud ? '<button type="button" class="btn btn-danger btn-sm" id="btn-cloud-logout">Terminar Sessão Cloud</button>' : '') +
      '    </div>' +
      '  </div>' +
      '</section>' +

      pane('feriados') +
      '    <div class="card">' +
      '      <div class="card-header">' +
      '        <h3 class="card-title"><span class="tip-label" data-tooltip="Feriados nacionais de Portugal (incluindo móveis), Feriado Municipal de Lisboa (13 de Junho) e feriados personalizados por ano ou recorrentes.">Feriados de Portugal (' + holidaysYear + ') &amp; Municipais</span></h3>' +
      '        <div style="display:flex;align-items:center;gap:4px;">' +
      '          <button type="button" class="btn btn-secondary btn-xs" id="hol-year-prev" title="Ano anterior" aria-label="Ano anterior">◀</button>' +
      '          <select id="hol-year-select" class="input-select" aria-label="Selecionar ano dos feriados" style="padding:4px 8px;">' + holidayYearOpts + '</select>' +
      '          <button type="button" class="btn btn-secondary btn-xs" id="hol-year-next" title="Ano seguinte" aria-label="Ano seguinte">▶</button>' +
      '        </div>' +
      '      </div>' +
      (canEdit ? '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;"><input type="date" id="hol-date" class="input" value="' + App.escapeHtml(defaultHolDate) + '" aria-label="Data do feriado"><input type="text" id="hol-name" class="input" aria-label="Nome do feriado" placeholder="Nome (ex.: Carnaval, Tolerância de Ponto)" style="flex:1;min-width:160px;"><label class="checkbox-label" data-tooltip="Se marcado, este feriado aplica-se automaticamente a todos os anos futuros e passados."><input type="checkbox" id="hol-recurring"> Repetir todos os anos</label><button type="button" class="btn btn-secondary btn-sm" id="btn-add-holiday">Adicionar</button></div>' : '') +
      otherYearsHtml +
      '      <div class="table-wrap" style="max-height:280px;overflow-y:auto;"><table class="data-table"><thead><tr><th>Data</th><th>Feriado</th><th>Tipo</th><th>Ação</th></tr></thead><tbody>' + holidayRowsHtml + '</tbody></table></div>' +
      '    </div>' +
      readOnly(vacationSettingsHtml()) +
      '</section>' +
      pane('dados') +
      '    <div class="card">' +
      '      <div class="card-header"><h3 class="card-title"><span class="tip-label" data-tooltip="Exporte um ficheiro JSON completo como cópia de segurança ou para transferir dados entre dispositivos em Modo Local.">Backup &amp; Dados Locais</span></h3></div>' +
      '      <p style="margin:0 0 12px;color:var(--text-muted);font-size:13px;">Exporte os dados da equipa para segurança ou transfira o ficheiro JSON para outro computador.</p>' +
      autoBackupInfoHtml() +
      '      <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '        <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json">Exportar Backup JSON</button>' +
      (!isCloud ? '<label class="btn btn-secondary btn-sm" style="cursor:pointer;">Importar JSON<input type="file" id="inp-import-json" accept="application/json" style="display:none;"></label>' : '') +
      (isCloud && canEdit ? '<label class="btn btn-secondary btn-sm" style="cursor:pointer;" data-tooltip="Substitui os dados do Serviço pelos de uma cópia de segurança. Antes, mostra o que vai mudar e guarda uma cópia do estado atual.">Repor cópia de segurança…<input type="file" id="inp-restore-json" accept="application/json,.json" style="display:none;"></label>' : '') +
      (!isCloud ? '<button type="button" class="btn btn-danger btn-sm" id="btn-clear-local" data-tooltip="Apaga todos os dados locais guardados neste dispositivo, reiniciando a aplicação vazia.">Limpar Dados Locais</button>' : '') +
      '      </div>' +
      '    </div>' +
      readOnly(securitySettingsHtml(canEdit)) +
      '</section>' +
      '</div>'
    );
  }

  // Repor uma cópia na Cloud (v2.21.0): mostra o que muda, pede confirmação escrita e guarda antes o estado actual.
  async function restoreBackupFlow(json) {
    var info = App.Store.inspectBackup(json);
    var when = info.exportedAt ? new Date(info.exportedAt).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : 'data desconhecida';
    var message = 'Os dados atuais do Serviço, de todas as áreas, vão ser substituídos pelos da cópia de ' + when + '.\n\n' +
      info.rows.map(function (r) { return r[0] + ': ' + r[1] + ' agora, ' + r[2] + ' na cópia'; }).join('\n') +
      (info.hasAssignments ? '' : '\n\nEsta cópia não tem o histórico de colocações: mantém-se o atual.') +
      (info.removed.length ? '\n\nPessoas a apagar, por não constarem da cópia (' + info.removed.length + '): ' +
        info.removed.slice(0, 8).join(', ') + (info.removed.length > 8 ? ' e outras' : '') + '.' : '') +
      '\n\nAntes de continuar, a app guarda uma cópia do estado atual.';
    var ok = await App.Modals.openConfirmModal({ title: 'Repor cópia de segurança', message: message, confirmLabel: 'Continuar', danger: true });
    if (!ok) return;
    var word = await App.Modals.openPromptModal({ title: 'Confirmar a reposição', message: 'Para confirmar, escreva REPOR.', confirmLabel: 'Repor cópia', danger: true });
    if (word === null || word === undefined || word === false) return;
    if (String(word).trim().toUpperCase() !== 'REPOR') {
      App.UI.toast('A palavra não corresponde. A cópia não foi reposta.', 'warning');
      return;
    }
    if (!await App.Backup.maybeRunWeekly({ force: true })) throw new Error('não foi possível guardar primeiro uma cópia do estado atual.');
    var res = await App.Store.restoreBackup(info.backup);
    App.UI.toast('Cópia reposta: ' + res.members + ' pessoas e ' + res.absences + ' ausências.', 'success', 9000);
  }

  // Verificação de colocações (Administradores; os Coordenadores vêem todas e corrigem as da sua área): incoerências entre o histórico e a enfermaria actual.
  var lastCheckCount = 0;
  function placementCheckHtml() {
    lastCheckCount = 0;
    if (!App.PlacementCheck || !App.Store.Permissions.canViewServiceOverview()) return '';
    var issues = App.PlacementCheck.run();
    lastCheckCount = issues.length;
    var T = App.PlacementCheck.TYPES;
    var intro = '<p style="margin:0 0 12px;color:var(--text-muted);font-size:13px;">Compara o histórico de colocações de cada pessoa activa com a enfermaria indicada na ficha. ' +
      'Estas incoerências mudam a área ou a enfermaria em que a pessoa é contada nas matrizes e nos totais de cada dia.</p>';
    if (!issues.length) {
      return '<div class="card"><div class="card-header"><h3 class="card-title">Verificação de Colocações</h3><span class="badge badge-status-aprovada">Sem incoerências</span></div>' +
        intro + '<p style="margin:0;">Todas as colocações estão coerentes.</p></div>';
    }
    var groups = {};
    issues.forEach(function (it) { (groups[it.type] = groups[it.type] || []).push(it); });
    var body = Object.keys(groups).sort(function (a, b) { return T[a].order - T[b].order; }).map(function (type) {
      var meta = T[type];
      var rows = groups[type].map(function (it) {
        var m = it.member;
        var ids = 'data-pc-a="' + App.escapeHtml(it.assignmentId || '') + '" data-pc-p="' + App.escapeHtml(it.prevId || '') + '"';
        var actions = '';
        if (!App.Store.Permissions.canManageAssignments(m)) actions = '';
        else if (it.fix === 'confirmar') {
          actions += '<button type="button" class="btn btn-secondary btn-xs" data-pc-fix="confirmar" ' + ids + ' data-tooltip="Foi uma mudança real: fica registada como confirmada.">Foi mudança</button>' +
            '<button type="button" class="btn btn-secondary btn-xs" data-pc-fix="corrigir" ' + ids + ' data-tooltip="A pessoa esteve sempre na nova enfermaria: o período anterior passa para a nova enfermaria.">Foi correção</button>';
        } else if (it.fix === 'fechar-intervalo') {
          actions += '<button type="button" class="btn btn-secondary btn-xs" data-pc-fix="fechar" ' + ids + ' data-tooltip="Prolonga a colocação anterior até à véspera da seguinte.">Fechar intervalo</button>';
        } else if (it.fix === 'acertar-actual') {
          actions += '<button type="button" class="btn btn-secondary btn-xs" data-pc-fix="acertar" ' + ids + ' data-tooltip="A ficha passa a indicar a enfermaria da colocação em vigor hoje.">Acertar ficha</button>';
        }
        actions += '<button type="button" class="btn btn-ghost btn-xs" data-pc-open="' + App.escapeHtml(m.id) + '">Abrir ficha</button>';
        return '<tr><td>' + App.escapeHtml(App.formatMemberName(m)) + '<div style="font-size:11.5px;color:var(--text-muted);">' + App.escapeHtml(App.getCategoryMeta(m.category).label || m.category || '') + '</div></td>' +
          '<td>' + App.escapeHtml(it.text) + '</td><td class="pc-actions" style="white-space:nowrap;">' + actions + '</td></tr>';
      }).join('');
      return '<h4 class="rules-subtitle"><span class="badge ' + (meta.level === 'error' ? 'badge-status-rejeitada' : 'badge-status-pendente') + '">' + groups[type].length + '</span> ' +
        App.escapeHtml(meta.label) + '</h4><p style="margin:0 0 6px;color:var(--text-muted);font-size:12.5px;">' + App.escapeHtml(meta.help) + '</p>' +
        '<div class="table-wrap"><table class="data-table cards"><thead><tr><th>Pessoa</th><th>Situação</th><th>Ação</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }).join('');
    return '<div class="card" id="placement-check"><div class="card-header"><h3 class="card-title">Verificação de Colocações</h3><span class="badge badge-status-pendente">' +
      issues.length + ' a rever</span></div>' + intro + body + '</div>';
  }

  function bindPlacementCheck(container, rerender) {
    container.querySelectorAll('[data-pc-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = App.Store.getMemberById(btn.getAttribute('data-pc-open'));
        if (!m) return;
        if (App.isInternMember && App.isInternMember(m)) App.Modals.openInternModal(m.id);
        else if (App.isStudentCategory(m.category)) App.Modals.openStudentModal(m.id);
        else App.Modals.openMemberModal(m.id);
      });
    });
    container.querySelectorAll('[data-pc-fix]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var kind = btn.getAttribute('data-pc-fix');
        var a = btn.getAttribute('data-pc-a');
        var p = btn.getAttribute('data-pc-p');
        if (kind === 'corrigir') {
          var ok = await App.Modals.openConfirmModal({ title: 'Tratar como correção',
            message: 'A pessoa passa a contar na nova enfermaria também no período anterior a esta mudança. Continuar?', confirmLabel: 'Corrigir' });
          if (!ok) return;
        }
        btn.disabled = true;
        try {
          if (kind === 'confirmar') await App.PlacementCheck.confirmMove(a);
          else if (kind === 'corrigir') await App.PlacementCheck.treatAsCorrection(a, p);
          else if (kind === 'fechar') await App.PlacementCheck.closeGap(a, p);
          else if (kind === 'acertar') await App.PlacementCheck.syncCurrent(a);
          App.UI.toast('Colocação actualizada.', 'success');
          if (rerender) rerender();
        } catch (err) {
          btn.disabled = false;
          App.UI.toast(err.message, 'error');
        }
      });
    });
  }

  function formatBackupDate(iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return 'ainda não realizada neste dispositivo';
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' às ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // Férias que passam de um ano para o seguinte (só Administradores; v2.22.0).
  function vacationSettingsHtml() {
    if (!App.Store.Permissions.canViewServiceOverview()) return '';
    var v = App.Store.getVacationSettings();
    var limit = v.limit ? v.limit.split('-') : ['04', '30'];
    return '<div class="card" id="vacation-settings"><div class="card-header"><h3 class="card-title">Férias que Transitam de Ano</h3></div>' +
      '<div class="form-grid">' +
      '  <div class="form-field"><label for="set-vac-mode">Prazo para gozar os dias de anos anteriores</label><select id="set-vac-mode" class="input-select"><option value="">Sem limite de tempo</option><option value="date"' + (v.limit ? ' selected' : '') + '>Até uma data de cada ano</option></select></div>' +
      '  <div class="form-field" id="set-vac-date-wrap"' + (v.limit ? '' : ' style="display:none;"') + '><label for="set-vac-day">Dia e mês</label><div style="display:flex;gap:8px;"><input type="number" id="set-vac-day" class="input" min="1" max="31" value="' + Number(limit[1]) + '" style="width:80px;">' +
      '    <select id="set-vac-month" class="input-select" aria-label="Mês">' + D.MONTH_NAMES.map(function (n, i) { return '<option value="' + D.pad2(i + 1) + '"' + (Number(limit[0]) === i + 1 ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div></div>' +
      '  <div class="form-field"><label for="set-vac-start"><span class="tip-label" data-tooltip="Os dias por gozar deste ano e dos seguintes passam automaticamente para o ano seguinte. Escolha o primeiro ano com todas as férias registadas na app. Os dias de anos anteriores a este preenchem-se à mão, em cada pessoa.">Primeiro ano com contagem automática</span></label><input type="number" id="set-vac-start" class="input" min="2020" max="2100" value="' + v.startYear + '" style="width:110px;"></div>' +
      '</div><div style="margin-top:10px;"><button type="button" class="btn btn-primary btn-sm" id="btn-save-vacation">Guardar</button></div></div>';
  }

  // Áreas com o separador «Escalas» (só Administradores; v2.23.0).
  function dutySettingsHtml() {
    if (!App.Store.Permissions.canViewServiceOverview()) return '';
    var on = App.Store.getDutyAreas();
    return '<div class="card" id="duty-settings"><div class="card-header"><h3 class="card-title">Áreas com Escalas de Urgência</h3></div>' +
      '<p style="margin:0 0 8px;font-size:13px;color:var(--text-muted);">O separador «Escalas» aparece às pessoas destas áreas, a todos os Coordenadores e aos Administradores.</p><div style="display:flex;gap:16px;flex-wrap:wrap;">' +
      (App.CONFIG.AREAS || []).map(function (a) {
        return '<label class="checkbox-label"><input type="checkbox" data-duty-area="' + App.escapeHtml(a.id) + '"' + (on.indexOf(a.id) >= 0 ? ' checked' : '') + '> ' + App.escapeHtml(a.name) + '</label>';
      }).join('') + '</div></div>';
  }

  // Segurança, notificações e registo de auditoria (só Administradores; v2.18.0).
  function securitySettingsHtml(canEdit) {
    if (!App.Store.Permissions.canViewServiceOverview()) return '';
    var st = App.Store.getState();
    var mins = App.idleLogoutMinutes(st.settings);
    var notif = !!(st.settings && st.settings.emailNotifications);
    var nLogs = st.mode === 'cloud' ? st.auditTotal || 0 : (st.auditLogs || []).length;
    return '<div class="card" id="security-settings">' +
      '  <div class="card-header"><h3 class="card-title">Segurança, Notificações e Auditoria</h3></div>' +
      '  <div class="form-grid">' +
      '    <div class="form-field"><label for="set-idle-minutes"><span class="tip-label" data-tooltip="Em Modo Cloud, a sessão termina sozinha ao fim destes minutos sem usar a app; um minuto antes aparece um aviso. 0 = nunca termina. Protege os computadores partilhados.">Terminar sessão após inatividade (minutos)</span></label>' +
      '      <input type="number" id="set-idle-minutes" class="input" min="0" max="480" step="5" value="' + mins + '" style="width:110px;"></div>' +
      '    <div class="form-field"><label class="checkbox-label" style="margin-top:22px;"><input type="checkbox" id="set-email-notif"' + (notif ? ' checked' : '') + '> ' +
      '      <span class="tip-label" data-tooltip="Envia um e-mail a quem aprova quando há um novo pedido de ausência, um pedido para cancelar ou alterar uma ausência aprovada ou dias de férias por validar, e a quem pediu quando há decisão. Requer a função «notificar» instalada no Supabase.">Notificações por e-mail de pedidos de ausência</span></label></div>' +
      '  </div>' +
      '  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">' +
      '    <button type="button" class="btn btn-primary btn-sm" id="btn-save-security">Guardar</button>' +
      '    <button type="button" class="btn btn-secondary btn-sm" id="btn-purge-audit" data-tooltip="Apaga do registo de auditoria as entradas com mais de 24 meses. Faça antes uma cópia de segurança.">Limpar auditoria com mais de 24 meses</button>' +
      '  </div>' +
      '  <p style="margin:10px 0 0;color:var(--text-muted);font-size:12px;">Registo de auditoria: ' + nLogs + ' entradas. Os dados são conservados sem limite de tempo; a limpeza é sempre manual.</p>' +
      '</div>';
  }

  function autoBackupInfoHtml() {
    if (!App.Backup) return '';
    var state = App.Store.getState();
    var isDesktop = !!(window.desktopBridge && typeof window.desktopBridge.saveBackup === 'function');
    var where = isDesktop
      ? 'na pasta Documentos\\Gestão de Pessoas\\Backups deste computador (são mantidas as 12 cópias mais recentes)'
      : null;
    var who = state.mode === 'cloud'
      ? 'Em Modo Cloud, é criada para os perfis Administrador e Coordenador de Área.'
      : 'Em Modo Local, é criada sempre que existam dados neste dispositivo.';
    return '<div class="banner banner-info" style="margin:0 0 12px;font-size:12.5px;">' +
      (where
        ? '<div><strong>Cópia de segurança automática semanal:</strong> de 7 em 7 dias, ao abrir a aplicação, é guardada automaticamente uma cópia JSON ' + App.escapeHtml(where) + '. ' + App.escapeHtml(who)
        : '<div><strong>Cópia de segurança semanal:</strong> de 7 em 7 dias, ao abrir a aplicação, a versão Web pergunta se quer descarregar uma cópia JSON (não descarrega sem confirmação; «Agora não» volta a perguntar no dia seguinte). ' + App.escapeHtml(who)) +
      ' Última cópia automática neste dispositivo: <strong>' + App.escapeHtml(formatBackupDate(App.Backup.getLastBackup(state.mode))) + '</strong>. ' +
      (state.mode === 'cloud' && App.Backup.getServiceLastBackup ? 'Última cópia completa do Serviço (feita por um Administrador): <strong>' + App.escapeHtml(formatBackupDate(state.settings && state.settings.lastBackupAt)) + '</strong>' + (state.settings && state.settings.lastBackupBy ? ', por ' + App.escapeHtml(state.settings.lastBackupBy) : '') + '. Se passarem mais de 7 dias, os Administradores recebem um aviso. ' : '') +
      'Os ficheiros contêm dados pessoais: guarde-os em local seguro e não os partilhe.</div>' +
      '</div>';
  }

  function privacyNoticeHtml() {
    return (
      '  <div class="card" id="about-privacy">' +
      '    <div class="card-header"><h3 class="card-title">Privacidade e Proteção de Dados Pessoais (RGPD)</h3></div>' +
      '    <ul class="about-list">' +
      '      <li><strong>Finalidade:</strong> os dados são tratados exclusivamente para a gestão interna de pessoas do Serviço de Medicina Interna da ULS Santa Maria (Áreas A, B, C e D, Direção e Coordenações): planeamento de presenças e ausências, colocação nas enfermarias por período, cobertura mínima por enfermaria, acompanhamento formativo de Internos e Alunos e respetivas avaliações.</li>' +
      '      <li><strong>Dados tratados:</strong> identificação e contacto profissional (nome, título, email, n.º mecanográfico, n.º da Ordem dos Médicos, n.º de aluno e faculdade), enquadramento profissional (área, enfermaria e histórico de colocações, categoria, especialidade, perfil de acesso e período de permanência), ausências e férias, estágios, avaliações formativas, escalas de urgência (turnos, trocas e equipas) e registo de auditoria das alterações efetuadas. Não são tratados dados clínicos de doentes.</li>' +
      '      <li><strong>Onde ficam guardados:</strong> em Modo Cloud, numa base de dados Supabase (PostgreSQL) com acesso cifrado (HTTPS) e reservado a utilizadores autenticados do Serviço; em Modo Local, apenas no próprio dispositivo. As cópias de segurança semanais são guardadas no computador dos Administradores e Coordenadores de Área.</li>' +
      '      <li><strong>Serviços da Google:</strong> os e-mails da app (convites, confirmação de conta e, se estiverem ligados, os avisos de pedidos e decisões) são enviados por uma conta Gmail; levam o nome e as datas, nunca o motivo da ausência nem as notas. As escalas da Urgência Interna podem ser lidas de folhas do Google partilhadas por ligação, com os nomes de quem está escalado: quem tiver a ligação pode abrir a folha.</li>' +
      '      <li><strong>Quem acede:</strong> cada pessoa acede apenas ao que o seu perfil permite (ver Perfis de Acesso), regra aplicada na própria base de dados. Os Administradores acedem a todo o Serviço. Os Gestores de Sector vêem e gerem as pessoas da sua enfermaria. O perfil Consulta vê, sem poder alterar, as pessoas e as ausências da sua enfermaria, com o motivo mas sem as notas. O Membro Clássico vê os seus dados e, da enfermaria, apenas totais sem nomes. A informação da Direção e das Coordenações só é visível a quem pertence à Direção ou a uma Coordenação e aos Coordenadores de Área (só para consulta, salvo Administradores). Só é possível criar conta com um email previamente registado por um Administrador ou Coordenador.</li>' +
      '      <li><strong>Vista do Serviço:</strong> para planear a cobertura entre áreas, os Administradores e os Coordenadores de Área vêem, de todo o Serviço, o nome, a categoria, a enfermaria e as ausências aprovadas de cada pessoa. O motivo está sempre indicado, incluindo baixas e licenças. Quem fez uma noite de urgência surge em descanso no dia útil seguinte.</li>' +
      '      <li><strong>Membros Plus:</strong> vêem as ausências das pessoas da sua enfermaria, com o motivo (incluindo baixas e licenças) mas sem as observações, exceto as dos Coordenadores e Administradores, e apenas dos períodos em que cada pessoa esteve na enfermaria.</li>' +
      '      <li><strong>Coordenadores de Área:</strong> gerem a sua área e consultam, sem poder alterar, a informação integral das outras áreas (fichas, ausências com o motivo e as notas, pedidos, estágios, avaliações, escalas de urgência, definições e registo de auditoria), para a coordenação conjunta do Serviço.</li>' +
      '      <li><strong>Conservação:</strong> os dados são conservados sem limite de tempo, para manter o histórico do Serviço; nada é apagado automaticamente. Os Administradores ou o Coordenador da respetiva área podem eliminar ou corrigir registos, a pedido do titular ou quando deixarem de ser necessários.</li>' +
      '      <li><strong>Direitos dos titulares:</strong> qualquer pessoa pode pedir ao Coordenador da sua área ou à Direção do Serviço o acesso, a retificação ou a eliminação dos seus dados. Para questões sobre proteção de dados pode também contactar o Encarregado de Proteção de Dados (EPD/DPO) da ULS Santa Maria.</li>' +
      '    </ul>' +
      '  </div>'
    );
  }

  function renderAbout() {
    var state = App.Store.getState();
    var isCloud = state.mode === 'cloud';
    var rolesHtml = Object.keys(App.CONFIG.ROLES).map(function (k) {
      var r = App.CONFIG.ROLES[k];
      return (
        '<div class="about-role-item">' +
        '  <span class="badge ' + App.escapeHtml(r.badgeClass || 'badge-role') + '">' + App.escapeHtml(r.label) + '</span>' +
        '  <p>' + App.escapeHtml(r.description) + '</p>' +
        '</div>'
      );
    }).join('');

    var sectorNames = (App.CONFIG.SECTORS || []).filter(function (s) { return !s.isCoordination; }).map(function (s) { return s.label; }).join(', ');
    var areaNames = (App.CONFIG.AREAS || []).map(function (a) {
      var ws = (App.CONFIG.SECTORS || []).filter(function (s) { return s.areaId === a.id && !s.isCoordination; }).map(function (s) { return s.label; });
      return a.name + ' (' + ws.join(', ') + ')';
    }).join('; ');

    var topToolbar = (
      '<div class="toolbar-card no-print">' +
      '  <div class="toolbar-row">' +
      '    <div class="segmented view-tabs">' +
      '      <button type="button" class="segmented-btn' + (aboutSubTab === 'resumo' ? ' active' : '') + '" data-about-tab="resumo">Resumo &amp; Sobre</button>' +
      '      <button type="button" class="segmented-btn' + (aboutSubTab === 'manual' ? ' active' : '') + '" data-about-tab="manual">Manual de Utilização</button>' +
      '    </div>' +
      (aboutSubTab === 'resumo' ? '    <div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-primary btn-sm" id="btn-open-manual">Abrir Manual</button></div>' : '') +
      '  </div>' +
      '</div>'
    );

    if (aboutSubTab === 'manual' && App.Manual && App.Manual.renderHtml) {
      return '<div class="stack-md">' + topToolbar + App.Manual.renderHtml() + '</div>';
    }

    var repo = App.CONFIG.GITHUB_REPO || 'lspinhia/Gestao-Pessoas-MI';
    var ver = App.CONFIG.APP_VERSION || '1.2.1';
    var releasesLatestUrl = 'https://github.com/' + repo + '/releases/latest';
    var installerUrl = 'https://github.com/' + repo + '/releases/download/v' + ver + '/Gestao-de-Pessoas-MI-Setup-' + ver + '.exe';
    var portableUrl = 'https://github.com/' + repo + '/releases/latest/download/Gestao-de-Pessoas-MI-Portable.exe';

    return (
      '<div class="stack-md">' +
      topToolbar +
      '  <div class="card">' +
      '    <button type="button" class="logo-btn about-logo-btn" data-about-box aria-haspopup="dialog" title="Sobre a app: versão e autoria">' +
      '    <img src="assets/logotipo-claro.png" alt="Gestão de Pessoas — Serviço de Medicina Interna" class="about-logo about-logo-light">' +
      '    <img src="assets/logotipo.png" alt="Gestão de Pessoas — Serviço de Medicina Interna" class="about-logo about-logo-dark"></button>' +
      '    <div class="about-hero">' +
      '      <div style="flex:1;min-width:220px;">' +
      '        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '          <h2 style="margin:0;font-size:20px;">Gestão de Pessoas MI</h2>' +
      '          <span class="badge badge-sector">v' + App.escapeHtml(App.CONFIG.APP_VERSION) + '</span>' +
      '          <span class="badge ' + (isCloud ? 'badge-status-aprovada' : 'badge-status-pendente') + '">' + (isCloud ? 'Cloud Sincronizada' : 'Modo Local') + '</span>' +
      '        </div>' +
      '        <p style="margin:6px 0 0;color:var(--text-muted);font-size:13.5px;line-height:1.5;">' +
      '          Aplicação de gestão de pessoas do Serviço de Medicina Interna da ULS Santa Maria: presenças, ausências, aprovações, colocações por período, cobertura mínima, internos (IFE/IFG), alunos e análises. Organização: ' + App.escapeHtml(areaNames) + ', além da Direção e das Coordenações.' +
      '        </p>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +

      '  <div class="card no-print">' +
      '    <div class="card-header" style="margin-bottom:8px;">' +
      '      <h3 class="card-title">Descarregar App Desktop (Windows)</h3>' +
      '      <span class="badge badge-sector">Release v' + App.escapeHtml(ver) + '</span>' +
      '    </div>' +
      '    <p style="margin:0 0 12px;color:var(--text-muted);font-size:13px;line-height:1.5;">' +
      '      Transfira diretamente a versão mais recente para Windows a partir do GitHub Releases: escolha o <strong>Instalador clássico</strong> (cria atalhos no computador) ou a versão <strong>Portátil</strong> (executável único sem instalação).' +
      '    </p>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
      '      <a class="btn btn-primary btn-sm" id="btn-download-win-installer" href="' + App.escapeHtml(installerUrl) + '" target="_blank" rel="noopener noreferrer">Descarregar App Windows (Instalador v' + App.escapeHtml(ver) + ')</a>' +
      '      <a class="btn btn-secondary btn-sm" id="btn-download-win-portable" href="' + App.escapeHtml(portableUrl) + '" target="_blank" rel="noopener noreferrer">Descarregar App Windows (Portátil)</a>' +
      '      <a class="btn btn-ghost btn-sm" id="btn-view-releases" href="' + App.escapeHtml(releasesLatestUrl) + '" target="_blank" rel="noopener noreferrer">Ver página de Releases</a>' +
      '      <button type="button" class="btn btn-secondary btn-sm" id="btn-check-updates">Verificar atualizações</button>' +
      '      <span id="update-check-status" style="font-size:12px;color:var(--text-muted);"></span>' +
      '    </div>' +
      '    <p style="margin:10px 0 0;color:var(--text-light);font-size:11.5px;">' +
      '      Nota: na primeira execução após download da Internet, o Windows SmartScreen pode apresentar um aviso de editor desconhecido — clique em <em>Mais informações → Executar mesmo assim</em>.' +
      '    </p>' +
      '  </div>' +

      '  <div class="grid-2">' +
      '    <div class="card">' +
      '      <div class="card-header"><h3 class="card-title">Funcionalidades Principais</h3></div>' +
      '      <ul class="about-list">' +
      '        <li><strong>Serviço por Áreas:</strong> quatro áreas (A a D), cada uma com Coordenador de Área; Administradores com acesso a todo o Serviço; histórico de colocações por período; botões de área (com desdobramento por enfermaria) em todas as vistas; vista Serviço com ausências e cobertura por área.</li>' +
      '        <li><strong>5 Vistas de Calendário:</strong> Anual, Mensal, Mensal (Resumo com alertas por categoria e total), Semanal e Diário (Manhã/Tarde).</li>' +
      '        <li><strong>Listas de Ausências:</strong> Todas as Ausências, Ausências Gerais e Estágios, com filtros e exportações.</li>' +
      '        <li><strong>Aprovações com Impacto:</strong> Fluxo de pedidos pendentes com simulação automática de alertas de cobertura mínima antes de aprovar.</li>' +
      '        <li><strong>Gestão de Internos (IFE/IFG):</strong> Estágios externos sincronizados nos Calendários, Avaliações com agendamento e alertas de conflito de data/júri, e Mapa Temporal (Gantt) filtrável por área e enfermaria.</li>' +
      '        <li><strong>Análises &amp; Plafond de Férias:</strong> Indicadores por Período, Área, Enfermaria, Categoria e Pessoa com cálculo automático de dias úteis disponíveis.</li>' +
      '        <li><strong>Equipa &amp; Importação XLSX:</strong> Gestão por área e enfermaria (' + App.escapeHtml(sectorNames) + '), categoria, especialidade e permanência temporária; descarregue o Modelo XLSX, preencha e importe em lote sem duplicados.</li>' +
      '        <li><strong>Feriados Automáticos &amp; Exportações:</strong> Feriados nacionais PT, Municipal de Lisboa (13/06) e multi-ano configuráveis; relatórios em CSV, Excel (XLSX) e PDF desenhados para impressão.</li>' +
      '      </ul>' +
      '    </div>' +

      '    <div class="card">' +
      '      <div class="card-header"><h3 class="card-title">Cloud, Privacidade &amp; Plataformas</h3></div>' +
      '      <ul class="about-list">' +
      '        <li><strong>Sincronização Cloud (Supabase):</strong> Autenticação por email e palavra-passe com atualização em tempo real entre computadores e dispositivos.</li>' +
      '        <li><strong>Segurança na Base de Dados (RLS):</strong> Políticas Row-Level Security garantem que apenas utilizadores autenticados da equipa acedem aos registos e que cada perfil apenas executa ações autorizadas. Só é possível criar conta com um email previamente registado na app, e o autor de cada registo de auditoria é preenchido pela própria base de dados.</li>' +
      '        <li><strong>Cópias de Segurança Semanais:</strong> cópia JSON automática de 7 em 7 dias (Administradores e Coordenadores em Modo Cloud, ou Modo Local).</li>' +
      '        <li><strong>Separação Código vs Dados:</strong> O código-fonte não contém dados da equipa; todos os elementos, ausências e regras ficam exclusivamente na instância Supabase do Serviço ou em backups locais exportados por si.</li>' +
      '        <li><strong>Multi-Plataforma:</strong> Funciona como aplicação Web/PWA instalável no browser e como aplicação Desktop Windows autónoma (instalador ou executável portátil).</li>' +
      '      </ul>' +
      '    </div>' +
      '  </div>' +

      privacyNoticeHtml() +
      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">Perfis de Acesso</h3></div>' +
      '    <div class="about-roles-grid">' + rolesHtml + '</div>' +
      '  </div>' +

      '  <div class="card">' +
      '    <div class="card-header"><h3 class="card-title">Créditos &amp; Copyright</h3></div>' +
      '    <p style="margin:0;font-size:13.5px;color:var(--text-muted);line-height:1.6;">' +
      '      <strong>Autor:</strong> ' + App.escapeHtml(App.CONFIG.AUTHOR) + '<br>' +
      '      <strong>Tecnologia:</strong> HTML5, CSS3, JavaScript, ExcelJS, jsPDF, Supabase (PostgreSQL + Auth + RLS + Realtime) e Electron (Desktop Windows)<br>' +
      '      <strong>Copyright:</strong> ' + App.escapeHtml(App.getCopyrightText()) +
      '    </p>' +
      '  </div>' +
      '</div>'
    );
  }

  function bindAbout(container, rerender) {
    container.querySelectorAll('[data-about-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        aboutSubTab = btn.getAttribute('data-about-tab') || 'resumo';
        rerender();
      });
    });

    var openManualBtn = container.querySelector('#btn-open-manual');
    if (openManualBtn) {
      openManualBtn.addEventListener('click', function () {
        aboutSubTab = 'manual';
        rerender();
      });
    }

    if (aboutSubTab === 'manual' && App.Manual && App.Manual.bind) {
      App.Manual.bind(container, rerender);
    }

    var checkUpdBtn = container.querySelector('#btn-check-updates');
    if (checkUpdBtn && App.UI && typeof App.UI.checkForUpdates === 'function') {
      checkUpdBtn.addEventListener('click', async function () {
        var statusEl = container.querySelector('#update-check-status');
        checkUpdBtn.disabled = true;
        checkUpdBtn.textContent = 'A verificar...';
        if (statusEl) statusEl.textContent = '';
        try {
          var res = await App.UI.checkForUpdates();
          if (res && res.status === 'update') {
            if (statusEl) statusEl.textContent = 'Nova versão v' + res.remoteVersion + ' disponível!';
            App.UI.toast('Nova versão v' + res.remoteVersion + ' disponível!', 'info');
          } else if (res && res.status === 'up_to_date') {
            if (statusEl) statusEl.textContent = 'Versão atualizada (v' + res.localVersion + ').';
            App.UI.toast('Já está a utilizar a versão mais recente (v' + res.localVersion + ').', 'success');
          } else {
            if (statusEl) statusEl.textContent = 'Não foi possível verificar (sem ligação).';
            App.UI.toast('Não foi possível verificar atualizações. Verifique a ligação à Internet.', 'warning');
          }
        } catch (err) {
          if (statusEl) statusEl.textContent = 'Erro ao verificar atualizações.';
          App.UI.toast('Erro ao verificar atualizações.', 'error');
        } finally {
          checkUpdBtn.disabled = false;
          checkUpdBtn.textContent = 'Verificar atualizações';
        }
      });
    }
  }

  function bindApprovals(container, rerender) {
    App.Vacations.bind(container, rerender);
    App.AreaFilter.bind(container, approvalsAreaFilter, 'apr', function () {
      if (typeof rerender === 'function') rerender();
    });
    var newBtn = container.querySelector('#btn-member-new-abs');
    if (newBtn) newBtn.addEventListener('click', function () { App.Modals.openAbsenceModal({}); });

    container.querySelectorAll('[data-open-absence]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openAbsenceModal({ absenceId: btn.getAttribute('data-open-absence') });
      });
    });

    container.querySelectorAll('[data-approve-id]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        try {
          await App.Store.decideAbsence(btn.getAttribute('data-approve-id'), 'aprovada', '');
          App.UI.toast('Pedido aprovado com sucesso.', 'success');
          App.Modals.offerSickFix(btn.getAttribute('data-approve-id'));
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-reject-id]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var note = await App.Modals.openPromptModal({
          title: 'Rejeitar pedido',
          message: 'Indique o motivo da rejeição (opcional):',
          placeholder: 'Motivo da rejeição...',
          confirmLabel: 'Rejeitar pedido',
          danger: true
        });
        if (note === null) return;
        try {
          await App.Store.decideAbsence(btn.getAttribute('data-reject-id'), 'rejeitada', note);
          App.UI.toast('Pedido rejeitado.', 'warning');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var auditAllBtn = container.querySelector('#audit-load-all');
    if (auditAllBtn) App.Modals.onSave(auditAllBtn, async function () {
      try { await App.Store.loadFullAudit(); } catch (err) { App.UI.toast('Não foi possível ler todo o registo: ' + err.message, 'error'); }
    });
    var auditCsvBtn = container.querySelector('#audit-export-csv');
    if (auditCsvBtn) {
      auditCsvBtn.addEventListener('click', async function () {
        try {
          await App.Store.loadFullAudit();
        } catch (err) {
          App.UI.toast('Não foi possível ler todo o registo: ' + err.message, 'error');
          return;
        }
        var logs = App.Store.getVisibleAuditLogs ? App.Store.getVisibleAuditLogs() : [];
        var headers = ['Data/Hora', 'Utilizador', 'Perfil', 'Ação', 'Entidade', 'Sector', 'Detalhe', 'Alterações'];
        var rows = logs.map(function (entry) {
          return [
            auditTime(entry),
            entry.actorName || '',
            entry.actorRole || '',
            entry.action || '',
            entry.entityType || '',
            entry.sector || '',
            entry.summary || '',
            (entry.changes || []).map(function (c) { return c.field + ': ' + c.old + ' → ' + c['new']; }).join('; ')
          ];
        });
        App.Store.exportCSV('auditoria_' + D.todayISO() + '.csv', headers, rows);
        App.UI.toast('Registo de auditoria exportado para CSV.', 'success');
      });
    }
  }

  function bindTeam(container, rerender) {
    var fltSec = container.querySelector('#team-sector-flt');
    var fltCat = container.querySelector('#team-cat-flt');
    var fltRole = container.querySelector('#team-role-flt');
    var fltSpec = container.querySelector('#team-spec-flt');
    var fltStatus = container.querySelector('#team-status-flt');
    var fltReset = container.querySelector('#team-flt-reset');

    App.AreaFilter.bind(container, teamAreaFilter, 'team', rerender);
    container.querySelectorAll('[data-team-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        var col = th.getAttribute('data-team-sort');
        if (teamSort.by === col) teamSort.dir = teamSort.dir === 'asc' ? 'desc' : 'asc';
        else { teamSort.by = col; teamSort.dir = 'asc'; }
        rerender();
      });
    });
    var teamSearch = container.querySelector('#team-search');
    if (teamSearch) {
      var searchTimer = null;
      teamSearch.addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          teamFilters.search = teamSearch.value;
          rerender();
          var again = document.getElementById('team-search');
          if (again) { again.focus(); var n = again.value.length; try { again.setSelectionRange(n, n); } catch (e) {} }
        }, 250);
      });
    }
    if (fltSec) fltSec.addEventListener('change', function () { teamFilters.sector = App.readFilter(fltSec); rerender(); });
    if (fltCat) fltCat.addEventListener('change', function () { teamFilters.category = App.readFilter(fltCat); rerender(); });
    if (fltRole) fltRole.addEventListener('change', function () { teamFilters.role = App.readFilter(fltRole); rerender(); });
    if (fltSpec) fltSpec.addEventListener('change', function () { teamFilters.specialty = App.readFilter(fltSpec); rerender(); });
    if (fltStatus) fltStatus.addEventListener('change', function () { teamFilters.status = App.readFilter(fltStatus); rerender(); });
    if (fltReset) fltReset.addEventListener('click', function () {
      App.AreaFilter.reset(teamAreaFilter);
      teamFilters = { areaFilter: teamAreaFilter, search: '', sector: 'ALL', category: 'ALL', role: 'ALL', specialty: 'ALL', status: 'ALL', kind: teamFilters.kind || 'team' };
      rerender();
    });

    var expCsv = container.querySelector('#team-export-csv');
    if (expCsv) {
      expCsv.addEventListener('click', function () {
        var year = D.parseISO(D.todayISO()).getFullYear();
        var members = getFilteredTeamMembers(teamFilters);
        var headers = ['Título', 'Nome', 'Email', 'Sector', 'Categoria', 'Nº Mecanográfico', 'Nº OM', 'Faculdade Origem', 'Ano Curricular', 'Nº Aluno', 'Especialidade', 'Função', 'Permanência Início', 'Permanência Fim', 'Dias de Férias', 'Gozadas', 'Disponíveis', 'Excesso', 'Estado'];
        var rows = members.map(function (m) {
          var roleMeta = App.CONFIG.ROLES[m.role] || App.CONFIG.ROLES.membro;
          var vac = App.Store.getMemberVacationBalance(m.id, year);
          var isMed = App.isMedicalCategory(m.category);
          var isStu = App.isStudentCategory(m.category);
          return [
            m.title || '',
            App.formatMemberName(m),
            m.email || '',
            m.sector,
            m.category,
            isMed ? (m.mecanografico || '') : '',
            isMed ? (m.omNumber || '') : '',
            isStu ? (m.medicalSchool || App.CONFIG.DEFAULT_MEDICAL_SCHOOL) : '',
            isStu ? (m.curricularYear || App.CONFIG.DEFAULT_STUDENT_YEAR) : '',
            isStu ? (m.studentNumber || '') : '',
            m.specialty || App.CONFIG.DEFAULT_SPECIALTY,
            roleMeta.label,
            m.stayStartDate ? D.formatDatePT(m.stayStartDate) : 'Permanente',
            m.stayEndDate ? D.formatDatePT(m.stayEndDate) : 'Permanente',
            vac.quota,
            D.formatNumberPT(vac.usedDays),
            D.formatNumberPT(vac.remainingDays),
            D.formatNumberPT(vac.excessDays),
            m.active === false ? 'Inativo' : 'Ativo'
          ];
        });
        App.Store.exportCSV('equipa_' + D.todayISO() + '.csv', headers, rows);
        App.UI.toast('Lista da equipa exportada para CSV.', 'success');
      });
    }

    var expXlsx = container.querySelector('#team-export-xlsx');
    if (expXlsx) {
      expXlsx.addEventListener('click', async function () {
        try {
          var year = D.parseISO(D.todayISO()).getFullYear();
          await App.XlsxExport.exportTeamXLSX(getFilteredTeamMembers(teamFilters), formatTeamFiltersSummary(teamFilters), year);
          App.UI.toast('Lista da equipa exportada para XLSX.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao exportar XLSX: ' + err.message, 'error');
        }
      });
    }

    var expPdf = container.querySelector('#team-export-pdf');
    if (expPdf) {
      expPdf.addEventListener('click', function () {
        App.Modals.openTeamExportModal(teamFilters);
      });
    }

    var dlTpl = container.querySelector('#team-download-template');
    if (dlTpl) {
      dlTpl.addEventListener('click', async function () {
        try {
          await App.XlsxExport.downloadTeamTemplateXLSX();
          App.UI.toast('Modelo XLSX descarregado com sucesso.', 'success');
        } catch (err) {
          App.UI.toast('Erro ao gerar modelo XLSX: ' + err.message, 'error');
        }
      });
    }

    var impXlsx = container.querySelector('#team-import-xlsx');
    if (impXlsx) {
      impXlsx.addEventListener('change', async function () {
        var file = impXlsx.files && impXlsx.files[0];
        if (!file) return;
        try {
          var buf = await file.arrayBuffer();
          var parsed = await App.XlsxExport.parseTeamXLSX(buf);
          App.Modals.openTeamImportModal(parsed);
        } catch (err) {
          App.UI.toast('Erro ao ler XLSX: ' + err.message, 'error');
        } finally {
          impXlsx.value = '';
        }
      });
    }

    container.querySelectorAll('[data-team-kind]').forEach(function (b) {
      b.addEventListener('click', function () {
        teamFilters.kind = b.getAttribute('data-team-kind');
        App.Router.refresh();
      });
    });

    var inviteBtn = container.querySelector('#team-invite');
    if (inviteBtn) {
      inviteBtn.addEventListener('click', function () {
        var pending = App.Store.getState().members.filter(function (m) {
          var me = App.Store.getCurrentUser();
          return m.active !== false && App.Store.Permissions.canViewMember(m) && m.email && !m.userId && m.role !== 'sem_acesso' && (!me || m.id !== me.id) &&
            App.Store.Permissions.canManageMember(m) && App.AreaFilter.allows(teamAreaFilter, m.sector);
        }).sort(function (a, b) { return App.formatMemberName(a).localeCompare(App.formatMemberName(b), 'pt'); });
        App.Modals.openInviteModal(pending);
      });
    }

    container.querySelectorAll('[data-edit-member]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Modals.openMemberModal(btn.getAttribute('data-edit-member'));
      });
    });

    container.querySelectorAll('[data-delete-member]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var member = App.Store.getMemberById(btn.getAttribute('data-delete-member'));
        if (member) await App.Modals.removeMember(member);
      });
    });
  }

  function bindSettings(container, rerender) {
    bindOrgCard(container);
    bindPlacementCheck(container, rerender);
    container.querySelectorAll('[data-settings-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        settingsSubTab = btn.getAttribute('data-settings-tab');
        try { global.localStorage.setItem(SETTINGS_TAB_KEY, settingsSubTab); } catch (e) { /* ignorar */ }
        container.querySelectorAll('[data-settings-tab]').forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        container.querySelectorAll('[data-settings-pane]').forEach(function (p) {
          p.hidden = p.getAttribute('data-settings-pane') !== settingsSubTab;
        });
      });
    });
    container.querySelectorAll('[data-select-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-select-mode');
        if (App.UI.setTheme) App.UI.setTheme(mode);
        container.querySelectorAll('[data-select-mode]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    container.querySelectorAll('[data-select-palette]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pal = btn.getAttribute('data-select-palette');
        if (App.UI.setPalette) App.UI.setPalette(pal);
        container.querySelectorAll('[data-select-palette]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    container.querySelectorAll('[data-select-font]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var fontId = btn.getAttribute('data-select-font');
        if (App.UI.setFont) App.UI.setFont(fontId);
        container.querySelectorAll('[data-select-font]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    container.querySelectorAll('.rule-input').forEach(function (inp) {
      inp.addEventListener('change', async function () {
        try {
          await App.Store.saveCoverageRule(
            inp.getAttribute('data-rule-sector'),
            inp.getAttribute('data-rule-cat'),
            Number(inp.value)
          );
          App.UI.toast('Regra de cobertura atualizada.', 'success');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var holPrev = container.querySelector('#hol-year-prev');
    var holNext = container.querySelector('#hol-year-next');
    var holSel = container.querySelector('#hol-year-select');
    if (holPrev) holPrev.addEventListener('click', function () { holidaysYear -= 1; rerender(); });
    if (holNext) holNext.addEventListener('click', function () { holidaysYear += 1; rerender(); });
    if (holSel) holSel.addEventListener('change', function () { holidaysYear = Number(holSel.value); rerender(); });

    container.querySelectorAll('[data-jump-hol-year]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        holidaysYear = Number(btn.getAttribute('data-jump-hol-year'));
        rerender();
      });
    });

    var addHol = container.querySelector('#btn-add-holiday');
    if (addHol) {
      addHol.addEventListener('click', async function () {
        var dateEl = container.querySelector('#hol-date');
        var nameEl = container.querySelector('#hol-name');
        var recEl = container.querySelector('#hol-recurring');
        var iso = dateEl ? dateEl.value : '';
        if (!iso && dateEl && dateEl.parentNode) {
          var txtEl = dateEl.parentNode.querySelector('.pt-date-text');
          if (txtEl && txtEl.value) {
            iso = D.parseDatePT(txtEl.value) || '';
          }
        }
        var holName = nameEl ? nameEl.value.trim() : '';
        if (!iso || !holName) {
          App.UI.toast('Indique a data e o nome do feriado.', 'warning');
          return;
        }
        var isRecurring = !!(recEl && recEl.checked);
        var current = (App.Store.getState().settings.customHolidays || []).slice();
        if (isRecurring) {
          var md = iso.slice(5, 10);
          current = current.filter(function (h) { return !(h && h.monthDay === md); });
          current.push({ monthDay: md, name: holName });
        } else {
          current = current.filter(function (h) { return !(h && h.date === iso); });
          current.push({ date: iso, name: holName });
          holidaysYear = Number(iso.slice(0, 4));
        }
        try {
          await App.Store.updateSettings({ customHolidays: current });
          App.UI.toast(isRecurring ? 'Feriado recorrente adicionado.' : 'Feriado adicionado para ' + holidaysYear + '.', 'success');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    }

    container.querySelectorAll('[data-del-holiday-key]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var key = btn.getAttribute('data-del-holiday-key');
        var next = (App.Store.getState().settings.customHolidays || []).filter(function (h) {
          if (!h) return false;
          if (key.indexOf('md:') === 0) return h.monthDay !== key.slice(3);
          if (key.indexOf('dt:') === 0) return h.date !== key.slice(3);
          return true;
        });
        try {
          await App.Store.updateSettings({ customHolidays: next });
          App.UI.toast('Feriado removido.', 'success');
        } catch (err) {
          App.UI.toast(err.message, 'error');
        }
      });
    });

    var saveCloud = container.querySelector('#btn-save-cloud');
    if (saveCloud) {
      saveCloud.addEventListener('click', function () {
        var url = container.querySelector('#sb-url').value;
        var key = container.querySelector('#sb-key').value;
        App.Cloud.saveConfig(url, key);
        if (url.trim() && key.trim()) {
          App.UI.toast('Configuração Supabase guardada. Pode iniciar sessão.', 'success');
          App.Modals.openAuthModal();
        } else {
          App.UI.toast('Configuração Supabase removida.', 'info');
        }
        App.Router.refresh();
      });
    }

    var openLogin = container.querySelector('#btn-open-login');
    if (openLogin) openLogin.addEventListener('click', function () { App.Modals.openAuthModal(); });

    var pushLocal = container.querySelector('#btn-push-local');
    if (pushLocal) {
      pushLocal.addEventListener('click', async function () {
        var confirmed = await App.Modals.openConfirmModal({
          title: 'Enviar dados locais para a Cloud',
          message: 'Enviar os dados locais atuais para a Cloud? Use apenas se quiser migrar dados guardados localmente neste dispositivo para o Supabase.',
          confirmLabel: 'Enviar para Cloud'
        });
        if (!confirmed) {
          return;
        }
        try {
          var localRaw = global.localStorage.getItem(App.CONFIG.STORAGE_KEY);
          var source = localRaw ? JSON.parse(localRaw) : null;
          var hasData = source && ((source.members && source.members.length > 0) || (source.coverageRules && source.coverageRules.length > 0));
          if (!hasData) {
            App.UI.toast('Não existem dados locais para enviar para a Cloud.', 'warning');
            return;
          }
          // A Cloud recusa ausências sobrepostas (v2.20.0): avisar antes de enviar seja o que for.
          var clashes = (source.absences || []).filter(function (a) { return App.Store.findOverlappingAbsence(a, source.absences); });
          if (clashes.length) {
            var names = clashes.map(function (a) {
              var m = (source.members || []).find(function (x) { return x.id === a.memberId; });
              return (m ? m.name : '?') + ' (' + D.formatDatePT(a.startDate) + ' a ' + D.formatDatePT(a.endDate) + ')';
            });
            throw new Error('há ausências sobrepostas, que têm de ser corrigidas primeiro: ' + names.slice(0, 6).join('; ') + (names.length > 6 ? '…' : ''));
          }
          await App.Cloud.pushLocalDataToCloud(source);
          await App.Store.refreshFromCloud();
          App.UI.toast('Dados enviados para a Cloud com sucesso!', 'success');
        } catch (err) {
          App.UI.toast('Erro ao enviar dados: ' + err.message, 'error');
        }
      });
    }

    var logoutBtn = container.querySelector('#btn-cloud-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        await App.Cloud.signOut();
        App.Store.deactivateCloud();
        App.UI.toast('Sessão terminada. Voltou ao Modo Local.', 'info');
      });
    }

    container.querySelectorAll('[data-duty-area]').forEach(function (el) {
      el.addEventListener('change', async function () {
        var on = Array.prototype.filter.call(container.querySelectorAll('[data-duty-area]'), function (x) { return x.checked; }).map(function (x) { return x.getAttribute('data-duty-area'); });
        try {
          await App.Store.updateSettings({ dutyAreas: on });
          App.UI.toast('Áreas com escalas atualizadas.', 'success');
        } catch (err) { App.UI.toast(err.message, 'error'); }
      });
    });
    var saveVac = container.querySelector('#btn-save-vacation');
    if (saveVac) {
      var vacMode = container.querySelector('#set-vac-mode');
      vacMode.addEventListener('change', function () { container.querySelector('#set-vac-date-wrap').style.display = vacMode.value ? '' : 'none'; });
      saveVac.addEventListener('click', async function () {
        var day = Number(container.querySelector('#set-vac-day').value);
        var month = container.querySelector('#set-vac-month').value;
        var start = Number(container.querySelector('#set-vac-start').value);
        if (!(start >= 2020 && start <= 2100) || (vacMode.value && !(day >= 1 && day <= D.daysInMonth(2027, Number(month) - 1)))) {
          App.UI.toast('Confirme o dia, o mês e o ano.', 'warning');
          return;
        }
        try {
          await App.Store.updateSettings({ vacationCarryLimit: vacMode.value ? month + '-' + D.pad2(day) : null, vacationStartYear: start });
          App.UI.toast('Definições de férias guardadas.', 'success');
        } catch (err) {
          App.UI.toast('Não foi possível guardar: ' + (err && err.message ? err.message : err), 'error', 8000);
        }
      });
    }

    var saveSec = container.querySelector('#btn-save-security');
    if (saveSec) {
      saveSec.addEventListener('click', async function () {
        var inp = container.querySelector('#set-idle-minutes');
        var v = Math.round(Number(inp && inp.value));
        if (!isFinite(v) || v < 0 || v > 480) {
          App.UI.toast('Indique um número de minutos entre 0 e 480 (0 = nunca).', 'warning');
          return;
        }
        var chk = container.querySelector('#set-email-notif');
        try {
          await App.Store.updateSettings({ idleLogoutMinutes: v, emailNotifications: !!(chk && chk.checked) });
          App.UI.toast('Definições de segurança guardadas.', 'success');
        } catch (err) {
          App.UI.toast('Não foi possível guardar: ' + (err && err.message ? err.message : err), 'error', 8000);
        }
      });
    }
    var purgeBtn = container.querySelector('#btn-purge-audit');
    if (purgeBtn) {
      purgeBtn.addEventListener('click', async function () {
        var ok = await App.Modals.openConfirmModal({
          title: 'Limpar registo de auditoria',
          message: 'Vão ser apagadas definitivamente as entradas do registo de auditoria com mais de 24 meses.\n\nRecomenda-se fazer antes uma cópia de segurança (Exportar Backup JSON). Continuar?',
          confirmLabel: 'Apagar entradas antigas',
          danger: true
        });
        if (!ok) return;
        try {
          var n = await App.Store.purgeAuditLogs(24);
          App.UI.toast(n === 1 ? 'Foi apagada 1 entrada antiga.' : 'Foram apagadas ' + n + ' entradas antigas.', 'success');
        } catch (err) {
          App.UI.toast('Não foi possível limpar: ' + (err && err.message ? err.message : err), 'error', 8000);
        }
      });
    }

    var expJson = container.querySelector('#btn-export-json');
    if (expJson) {
      expJson.addEventListener('click', function () {
        var json = App.Store.exportBackupJSON();
        var blob = new Blob([json], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'backup_equipa_' + D.todayISO() + '.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      });
    }

    var impJson = container.querySelector('#inp-import-json');
    if (impJson) {
      impJson.addEventListener('change', function () {
        var file = impJson.files && impJson.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            App.Store.importBackupJSON(String(reader.result));
            App.UI.toast('Backup importado com sucesso.', 'success');
          } catch (err) {
            App.UI.toast(err.message, 'error');
          }
        };
        reader.readAsText(file);
      });
    }

    var restoreInp = container.querySelector('#inp-restore-json');
    if (restoreInp) {
      restoreInp.addEventListener('change', async function () {
        var file = restoreInp.files && restoreInp.files[0];
        restoreInp.value = '';
        if (!file) return;
        try {
          await restoreBackupFlow(await file.text());
        } catch (err) {
          App.UI.toast('A cópia não foi reposta e nada mudou: ' + (err && err.message ? err.message : err), 'error', 12000);
        }
      });
    }

    var clearBtn = container.querySelector('#btn-clear-local');
    if (clearBtn) {
      clearBtn.addEventListener('click', async function () {
        var confirmed = await App.Modals.openConfirmModal({
          title: 'Limpar dados locais',
          message: 'Limpar todos os dados locais guardados neste dispositivo?',
          confirmLabel: 'Limpar dados',
          danger: true
        });
        if (confirmed) {
          App.Store.clearLocalData();
          App.UI.toast('Dados locais limpos.', 'success');
        }
      });
    }
  }

  App.Views = App.Views || {};
  App.Views.Approvals = { render: renderApprovals, bind: bindApprovals };
  App.Views.Team = {
    render: renderTeam,
    bind: bindTeam,
    getFilteredTeamMembers: getFilteredTeamMembers,
    formatTeamFiltersSummary: formatTeamFiltersSummary,
    // Pessoas da equipa que o utilizador pode consultar, sem os filtros do momento.
    visibleMembers: function () {
      return App.Store.getState().members.filter(function (m) { return m.teamMember !== false && App.Store.Permissions.canViewMember(m); });
    },
    showsUsers: function () { return teamFilters.kind === 'users' && App.Store.Permissions.isAdmin(); }
  };
  App.Views.Settings = { render: renderSettings, bind: bindSettings };
  App.Views.About = {
    render: renderAbout,
    bind: bindAbout,
    open: function (tab) {
      aboutSubTab = tab;
      App.Router.navigate('acerca');
    }
  };
})(window);
