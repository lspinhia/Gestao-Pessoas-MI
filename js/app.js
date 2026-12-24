(function (global) {
  'use strict';

  var App = global.App = global.App || {};

  var currentRoute = 'inicio';

  // Texto por baixo do título. O título é sempre o nome da secção no menu (ver routeLabel).
  var ROUTE_SUBTITLES = {
    inicio: 'O essencial de hoje e dos próximos dias',
    calendarios: 'Anual, Mensal, Mensal (Resumo), Semanal e Diário',
    'grupo-ausencias': 'Listas de ausências, com filtros e exportações',
    'ausencias': 'Todos os registos, estágios incluídos',
    'ausencias-gerais': 'Todos os registos, exceto os estágios',
    'ausencias-estagios': 'Estágios externos, que contam como ausência',
    servico: 'Ausências aprovadas em cada área do Serviço de Medicina Interna',
    escalas: 'Urgência Interna e Externa',
    aprovacoes: 'Gestão de pedidos pendentes e impacto na cobertura',
    analises: 'Indicadores por Período, Sector, Categoria e Pessoa',
    'grupo-pessoas': 'Equipa, internos e alunos do Serviço',
    internos: 'Gestão de internos (IFE/IFG), orientadores, estágios e mapa temporal',
    alunos: 'Gestão de alunos, tutores, avaliações e mapa temporal',
    equipa: 'Pessoas, áreas, enfermarias, colocações e plafonds de férias',
    definicoes: 'Aparência, cobertura mínima, feriados, Cloud e cópias de segurança',
    acerca: 'Informação da aplicação, funcionalidades, segurança e créditos'
  };

  // Temas (v3.2.0). «mid» (Intermédio) é o Escuro com as caixas do Claro: data-theme="dark" e data-boxes="light".
  // O botão do topo percorre-os por esta ordem e mostra o ícone do tema seguinte.
  var THEMES = [
    { id: 'light', label: 'Claro', icon: '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>' },
    { id: 'mid', label: 'Intermédio', icon: '<circle cx="12" cy="12" r="9"></circle><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"></path>' },
    { id: 'dark', label: 'Escuro', icon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>' }
  ];

  function nextTheme(id) {
    var i = THEMES.findIndex(function (t) { return t.id === id; });
    return THEMES[(i + 1) % THEMES.length];
  }

  function applyTheme(theme) {
    var current = THEMES.find(function (t) { return t.id === theme; }) || THEMES[0];
    var root = document.documentElement;
    if (current.id === 'light') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', 'dark');
    if (current.id === 'mid') root.setAttribute('data-boxes', 'light');
    else root.removeAttribute('data-boxes');
    try {
      global.localStorage.setItem(App.CONFIG.THEME_KEY, current.id);
    } catch (e) {}

    var btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      var next = nextTheme(current.id);
      btn.title = 'Tema ' + current.label + '. Mudar para o tema ' + next.label;
      btn.setAttribute('aria-label', btn.title);
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2">' + next.icon + '</svg>';
    }
  }

  function initTheme() {
    var saved = 'light';
    try {
      saved = global.localStorage.getItem(App.CONFIG.THEME_KEY) || 'light';
    } catch (e) {}
    applyTheme(saved);
  }

  function toggleTheme() {
    applyTheme(nextTheme(getTheme()).id);
    if (currentRoute === 'definicoes') renderMain();
  }

  function applyPalette(paletteId) {
    var list = (App.CONFIG && App.CONFIG.COLOR_THEMES) || [];
    var valid = list.some(function (t) { return t.id === paletteId; });
    var chosen = valid ? paletteId : 'teal';
    if (chosen === 'teal') {
      document.documentElement.removeAttribute('data-palette');
    } else {
      document.documentElement.setAttribute('data-palette', chosen);
    }
    try {
      global.localStorage.setItem(App.CONFIG.PALETTE_KEY, chosen);
    } catch (e) {}
    return chosen;
  }

  function getPalette() {
    return document.documentElement.getAttribute('data-palette') || 'teal';
  }

  function initPalette() {
    var saved = 'teal';
    try {
      saved = global.localStorage.getItem(App.CONFIG.PALETTE_KEY) || 'teal';
    } catch (e) {}
    applyPalette(saved);
  }

  function applyFont(fontId) {
    var list = (App.CONFIG && App.CONFIG.FONT_THEMES) || [];
    var valid = list.some(function (f) { return f.id === fontId; });
    var chosen = valid ? fontId : 'system';
    if (chosen === 'system') {
      document.documentElement.removeAttribute('data-font');
    } else {
      document.documentElement.setAttribute('data-font', chosen);
    }
    try {
      global.localStorage.setItem(App.CONFIG.FONT_KEY, chosen);
    } catch (e) {}
    return chosen;
  }

  function getFont() {
    return document.documentElement.getAttribute('data-font') || 'system';
  }

  function initFont() {
    var saved = 'system';
    try {
      saved = global.localStorage.getItem(App.CONFIG.FONT_KEY) || 'system';
    } catch (e) {}
    applyFont(saved);
  }

  function getTheme() {
    var root = document.documentElement;
    if (root.getAttribute('data-theme') !== 'dark') return 'light';
    return root.getAttribute('data-boxes') === 'light' ? 'mid' : 'dark';
  }

  function toast(message, type, durationMs) {
    var container = document.getElementById('toast-container');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, durationMs || 3800);
  }

  function enhanceDateInputs(root) {
    var scope = root || document;
    var inputs = scope.querySelectorAll('input[type="date"]:not([data-pt-enhanced])');
    inputs.forEach(function (nativeInput) {
      nativeInput.setAttribute('data-pt-enhanced', '1');
      var wrap = document.createElement('span');
      wrap.className = 'pt-date-wrap';

      var textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.className = (nativeInput.className || 'input') + ' pt-date-text';
      textInput.setAttribute('inputmode', 'numeric');
      textInput.setAttribute('maxlength', '10');
      textInput.setAttribute('placeholder', 'dd/mm/aaaa');
      textInput.setAttribute('autocomplete', 'off');
      textInput.value = nativeInput.value ? App.Dates.formatDatePT(nativeInput.value) : '';
      textInput.disabled = nativeInput.disabled;
      if (nativeInput.getAttribute('aria-label')) {
        textInput.setAttribute('aria-label', nativeInput.getAttribute('aria-label'));
      }

      var pickerBtn = document.createElement('button');
      pickerBtn.type = 'button';
      pickerBtn.className = 'pt-date-btn';
      pickerBtn.tabIndex = -1;
      pickerBtn.title = 'Escolher data no calendário';
      pickerBtn.setAttribute('aria-label', 'Escolher data no calendário');
      pickerBtn.disabled = nativeInput.disabled;
      pickerBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>';

      nativeInput.parentNode.insertBefore(wrap, nativeInput);
      nativeInput.classList.add('pt-date-native');
      nativeInput.tabIndex = -1;
      wrap.appendChild(textInput);
      wrap.appendChild(pickerBtn);
      wrap.appendChild(nativeInput);

      var syncing = false;
      function commitText(isBlur) {
        if (syncing) return;
        var raw = textInput.value.trim();
        if (!raw) {
          if (nativeInput.value !== '') {
            syncing = true;
            nativeInput.value = '';
            nativeInput.dispatchEvent(new Event('change', { bubbles: true }));
            syncing = false;
          }
          return;
        }
        var iso = App.Dates.parseDatePT(raw);
        if (iso) {
          var prev = nativeInput.value;
          syncing = true;
          nativeInput.value = iso;
          if (isBlur) textInput.value = App.Dates.formatDatePT(iso);
          if (prev !== iso) {
            nativeInput.dispatchEvent(new Event('change', { bubbles: true }));
          }
          syncing = false;
        } else if (isBlur) {
          textInput.value = nativeInput.value ? App.Dates.formatDatePT(nativeInput.value) : '';
        }
      }

      textInput.addEventListener('input', function () {
        var digits = textInput.value.replace(/\D/g, '').slice(0, 8);
        var formatted = digits;
        if (digits.length > 4) {
          formatted = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
        } else if (digits.length > 2) {
          formatted = digits.slice(0, 2) + '/' + digits.slice(2);
        }
        if (textInput.value !== formatted) {
          textInput.value = formatted;
        }
        if (digits.length === 8) {
          commitText(false);
        }
      });

      textInput.addEventListener('blur', function () {
        commitText(true);
      });

      textInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          commitText(true);
        }
      });

      nativeInput.addEventListener('change', function () {
        if (syncing) return;
        textInput.value = nativeInput.value ? App.Dates.formatDatePT(nativeInput.value) : '';
      });

      nativeInput.addEventListener('focus', function () {
        textInput.focus();
      });

      pickerBtn.addEventListener('click', function () {
        if (nativeInput.disabled) return;
        if (typeof nativeInput.showPicker === 'function') {
          try {
            nativeInput.showPicker();
            return;
          } catch (err) {}
        }
        nativeInput.focus();
        nativeInput.click();
      });
    });
  }

  function parseSemver(ver) {
    var clean = String(ver || '').trim().replace(/^v/i, '').split('-')[0];
    var parts = clean.split('.').map(function (p) {
      var n = parseInt(p, 10);
      return isFinite(n) && n >= 0 ? n : 0;
    });
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
  }

  function compareSemver(a, b) {
    var pa = parseSemver(a);
    var pb = parseSemver(b);
    for (var i = 0; i < 3; i++) {
      if (pa[i] > pb[i]) return 1;
      if (pa[i] < pb[i]) return -1;
    }
    return 0;
  }

  // Aviso ao Administrador quando a última cópia de segurança completa do Serviço tem mais de 7 dias (v2.7.0).
  var BACKUP_BANNER_DISMISS_KEY = 'gpmi_backup_banner_dismissed_v1';
  function updateBackupBanner() {
    var existing = document.getElementById('app-backup-banner');
    var dismissed = false;
    try { dismissed = global.sessionStorage.getItem(BACKUP_BANNER_DISMISS_KEY) === '1'; } catch (e) {}
    var show = !dismissed && App.Backup && typeof App.Backup.needsAdminWarning === 'function' && App.Backup.needsAdminWarning();
    if (!show) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      return;
    }
    var main = document.getElementById('main-content');
    var parent = main ? main.parentNode : null;
    if (!parent) return;
    var last = App.Backup.getServiceLastBackup();
    var state = App.Store.getState();
    var days = last ? Math.floor((Date.now() - Date.parse(last)) / 86400000) : null;
    var by = state.settings && state.settings.lastBackupBy ? ' (feita por ' + App.escapeHtml(state.settings.lastBackupBy) + ')' : '';
    var text = last
      ? 'A última cópia de segurança completa do Serviço foi há <strong>' + days + ' dias</strong>' + by + '.'
      : 'Ainda não há registo de nenhuma cópia de segurança completa do Serviço.';
    var html =
      '<div class="update-banner-text"><strong>Cópia de segurança em atraso.</strong> ' + text +
      ' <span>O plano gratuito do Supabase não guarda cópias diárias.</span></div>' +
      '<div class="update-banner-actions">' +
      '  <button type="button" class="btn btn-primary btn-xs" id="btn-backup-banner-now">Fazer cópia agora</button>' +
      '  <button type="button" class="btn btn-ghost btn-xs" id="btn-dismiss-backup-banner" aria-label="Dispensar aviso">✕</button>' +
      '</div>';
    if (existing) {
      if (existing.getAttribute('data-html') === html) return;
    } else {
      existing = document.createElement('div');
      existing.id = 'app-backup-banner';
      existing.className = 'update-banner backup-banner no-print';
      existing.setAttribute('role', 'status');
      parent.insertBefore(existing, main);
    }
    existing.setAttribute('data-html', html);
    existing.innerHTML = html;
    document.getElementById('btn-backup-banner-now').addEventListener('click', async function () {
      var res = await App.Backup.maybeRunWeekly({ force: true });
      if (res) updateBackupBanner();
    });
    document.getElementById('btn-dismiss-backup-banner').addEventListener('click', function () {
      try { global.sessionStorage.setItem(BACKUP_BANNER_DISMISS_KEY, '1'); } catch (e) {}
      updateBackupBanner();
    });
  }

  function showUpdateBanner(newVersion, releaseUrl) {
    if (!newVersion) return;
    var main = document.getElementById('main-content');
    var parent = main ? main.parentNode : null;
    if (!parent) return;

    var existing = document.getElementById('app-update-banner');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    var banner = document.createElement('div');
    banner.id = 'app-update-banner';
    banner.className = 'update-banner no-print';
    banner.setAttribute('role', 'status');

    var repo = (App.CONFIG && App.CONFIG.GITHUB_REPO) || 'lspinhia/Gestao-Pessoas-MI';
    var cleanVer = String(newVersion).trim().replace(/^v/i, '');
    var safeVer = App.escapeHtml(cleanVer);
    var currVer = App.escapeHtml((App.CONFIG && App.CONFIG.APP_VERSION) || '');
    var installerUrl = App.escapeHtml('https://github.com/' + repo + '/releases/download/v' + cleanVer + '/Gestao-de-Pessoas-MI-Setup-' + cleanVer + '.exe');
    var portableUrl = App.escapeHtml('https://github.com/' + repo + '/releases/latest/download/Gestao-de-Pessoas-MI-Portable.exe');
    var safeReleaseUrl = releaseUrl && /^https?:\/\//i.test(releaseUrl)
      ? App.escapeHtml(releaseUrl)
      : App.escapeHtml('https://github.com/' + repo + '/releases/latest');

    banner.innerHTML = (
      '<div class="update-banner-text">' +
      '  <strong>Nova versão v' + safeVer + ' disponível</strong>' +
      (currVer ? ' <span>(versão atual: v' + currVer + ')</span>' : '') +
      '</div>' +
      '<div class="update-banner-actions">' +
      '  <a class="btn btn-primary btn-xs" id="update-banner-installer" href="' + installerUrl + '" target="_blank" rel="noopener noreferrer">Descarregar Instalador (v' + safeVer + ')</a>' +
      '  <a class="btn btn-secondary btn-xs" id="update-banner-portable" href="' + portableUrl + '" target="_blank" rel="noopener noreferrer">Descarregar Portátil</a>' +
      '  <a class="btn btn-ghost btn-xs" id="update-banner-release" href="' + safeReleaseUrl + '" target="_blank" rel="noopener noreferrer">Ver Release</a>' +
      '  <button type="button" class="btn btn-ghost btn-xs" id="btn-dismiss-update-banner" aria-label="Dispensar aviso">✕</button>' +
      '</div>'
    );

    parent.insertBefore(banner, main);
    var dismissBtn = document.getElementById('btn-dismiss-update-banner');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        if (banner.parentNode) banner.parentNode.removeChild(banner);
      });
    }
  }

  async function fetchWithTimeout(url, opts, timeoutMs) {
    if (typeof global.fetch !== 'function') {
      throw new Error('fetch indisponível');
    }
    var controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 6000) : null;
    try {
      var fetchOpts = Object.assign({}, opts || {});
      if (controller) fetchOpts.signal = controller.signal;
      return await global.fetch(url, fetchOpts);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function checkForUpdates() {
    var localVersion = (App.CONFIG && App.CONFIG.APP_VERSION) || '1.0.0';
    var repo = (App.CONFIG && App.CONFIG.GITHUB_REPO) || 'lspinhia/Gestao-Pessoas-MI';

    if (global.navigator && 'serviceWorker' in global.navigator && global.navigator.serviceWorker.getRegistration) {
      global.navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && typeof reg.update === 'function') reg.update().catch(function () {});
      }).catch(function () {});
    }

    var remoteVersion = null;
    var releaseUrl = 'https://github.com/' + repo + '/releases/latest';

    try {
      var res = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/releases/latest', {
        headers: { 'Accept': 'application/vnd.github+json' }
      }, 6000);
      if (res && res.ok) {
        var json = await res.json();
        if (json && json.tag_name) {
          remoteVersion = String(json.tag_name).trim().replace(/^v/i, '');
          if (json.html_url) releaseUrl = json.html_url;
        }
      }
    } catch (err) {}

    if (!remoteVersion) {
      try {
        var cfgRes = await fetchWithTimeout('https://lspinhia.github.io/Gestao-Pessoas-MI/js/config.js?t=' + Date.now(), {
          cache: 'no-store'
        }, 6000);
        if (cfgRes && cfgRes.ok) {
          var txt = await cfgRes.text();
          var m = txt.match(/APP_VERSION\s*:\s*['"]([^'"]+)['"]/);
          if (m && m[1]) {
            remoteVersion = m[1].trim();
          }
        }
      } catch (err2) {}
    }

    if (!remoteVersion) {
      return { status: 'error', localVersion: localVersion, remoteVersion: null, releaseUrl: releaseUrl };
    }

    if (compareSemver(remoteVersion, localVersion) > 0) {
      showUpdateBanner(remoteVersion, releaseUrl);
      return { status: 'update', localVersion: localVersion, remoteVersion: remoteVersion, releaseUrl: releaseUrl };
    }

    return { status: 'up_to_date', localVersion: localVersion, remoteVersion: remoteVersion, releaseUrl: releaseUrl };
  }

  function isQuickSearchOpen() {
    var el = document.getElementById('quick-search-root');
    return !!(el && !el.classList.contains('hidden'));
  }

  function closeQuickSearch() {
    var el = document.getElementById('quick-search-root');
    if (el) {
      el.classList.add('hidden');
      el.innerHTML = '';
    }
  }

  function buildQuickSearchItems(rawQuery) {
    var q = String(rawQuery || '').trim();
    var qLow = q.toLowerCase();
    var items = [];
    var D = App.Dates;

    // 1. Data direta (dd/mm/aaaa ou yyyy-mm-dd)
    var parsedIso = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(q)) parsedIso = q;
    else if (D && D.parseDatePT) parsedIso = D.parseDatePT(q);
    if (parsedIso) {
      items.push({
        group: 'Data',
        title: 'Abrir detalhe diário de ' + D.formatDatePT(parsedIso),
        subtitle: 'Calendários → Vista Diária',
        run: function () {
          if (App.Views && App.Views.Calendars) App.Views.Calendars.openDay(parsedIso);
          App.Router.navigate('calendarios');
        }
      });
    }

    // 2. Pessoas visíveis
    var members = App.Store && App.Store.getActiveMembers ? App.Store.getActiveMembers() : [];
    members.filter(function (m) {
      if (!App.Views.Absences.canOpenMember(m.id)) return false;
      if (!qLow) return true;
      var hay = (App.formatMemberName(m) + ' ' + m.sector + ' ' + m.category + ' ' + (m.email || '') + ' ' + (m.mecanografico || '') + ' ' + (m.omNumber || '') + ' ' + (m.medicalSchool || '') + ' ' + (m.studentNumber || '')).toLowerCase();
      return hay.indexOf(qLow) >= 0;
    }).slice(0, qLow ? 8 : 4).forEach(function (m) {
      items.push({
        group: 'Pessoa',
        title: App.formatMemberName(m),
        subtitle: m.sector + ' · ' + m.category + ' → Abrir as suas ausências',
        run: function () {
          App.Views.Absences.openMember(m.id);
        }
      });
    });

    // 3. Separadores e sub-vistas
    var navTargets = [
      { title: 'Início', subtitle: 'O essencial de hoje e dos próximos dias', route: 'inicio' },
      { title: 'Calendários · Anual', subtitle: 'Mapa de calor e linha temporal', subView: 'anual', route: 'calendarios' },
      { title: 'Calendários · Mensal', subtitle: 'Grelha mensal clássica', subView: 'mensal', route: 'calendarios' },
      { title: 'Calendários · Mensal (Resumo)', subtitle: 'Matriz por pessoa e resumo FTE', subView: 'mensal_resumo', route: 'calendarios' },
      { title: 'Calendários · Semanal', subtitle: 'Grelha semanal agrupada', subView: 'semanal', route: 'calendarios' },
      { title: 'Calendários · Diário', subtitle: 'Presentes vs Ausentes do dia', subView: 'diario', route: 'calendarios' },
      { title: 'Serviço', subtitle: 'Ausências por área do Serviço', route: 'servico', perm: 'service' },
      { title: 'Escalas', subtitle: 'Urgência Interna e Externa', route: 'escalas', perm: 'duty' },
      { title: 'Ausências', subtitle: 'O que há em cada lista', route: 'grupo-ausencias' },
      { title: 'Todas as Ausências', subtitle: 'Lista com filtros e exportações', route: 'ausencias' },
      { title: 'Ausências Gerais', subtitle: 'Todas as ausências, exceto os estágios', route: 'ausencias-gerais' },
      { title: 'Ausências · Estágios', subtitle: 'Lista dos estágios externos', route: 'ausencias-estagios' },
      { title: 'Aprovações & Auditoria', subtitle: 'Pedidos pendentes e registo de alterações', route: 'aprovacoes', perm: 'approvals' },
      { title: 'Análises', subtitle: 'Indicadores e saldo de férias', route: 'analises', perm: 'analytics' },
      { id: 'internos', title: 'Internos (IFE/IFG)', subtitle: 'Lista, estágios, avaliações e mapa temporal', route: 'internos', perm: 'interns' },
      { title: 'Alunos', subtitle: 'Lista, avaliações e mapa temporal de permanências', route: 'alunos', perm: 'students' },
      { title: 'Pessoas', subtitle: 'Equipa, internos e alunos', route: 'grupo-pessoas' },
      { title: 'Equipa', subtitle: 'Membros, sectores e importação XLSX', route: 'equipa' },
      { title: 'Configuração', subtitle: 'Aparência, definições, cobertura, feriados e Cloud', route: 'definicoes' },
      { title: 'Acerca & Manual', subtitle: 'Versão, downloads Desktop e manual PDF', route: 'acerca' }
    ];
    navTargets.forEach(function (t) {
      if (t.perm === 'approvals' && !App.Store.Permissions.canViewApprovalsTab()) return;
      if (t.perm === 'interns' && !App.Store.Permissions.canViewInternsTab()) return;
      if (t.perm === 'analytics' && !App.Store.Permissions.canViewAnalyticsTab()) return;
      if (t.perm === 'students' && !App.Store.Permissions.canViewStudentsTab()) return;
      if (t.perm === 'duty' && !App.Store.Permissions.canViewDuty()) return;
      if (t.perm === 'service' && !App.Store.Permissions.canViewServiceOverview()) return;
      if (qLow && (t.title + ' ' + t.subtitle).toLowerCase().indexOf(qLow) < 0) return;
      items.push({
        group: 'Navegação',
        title: t.title,
        subtitle: t.subtitle,
        run: function () {
          if (t.subView && App.Views && App.Views.Calendars && App.Views.Calendars.setSubView) {
            App.Views.Calendars.setSubView(t.subView);
          }
          App.Router.navigate(t.route);
        }
      });
    });

    // 4. Ausências (quando existe pesquisa textual)
    if (qLow.length >= 2) {
      var absList = (App.Store && App.Store.getState && App.Store.getState().absences) || [];
      var absMatches = 0;
      for (var i = 0; i < absList.length && absMatches < 6; i++) {
        var ab = absList[i];
        if (!App.Store.Permissions.canViewAbsence(ab)) continue;
        var mem = App.Store.getMemberById(ab.memberId);
        if (!mem) continue;
        var hay = (App.formatMemberName(mem) + ' ' + ab.reason + ' ' + (ab.notes || '') + ' ' + ab.status).toLowerCase();
        if (hay.indexOf(qLow) < 0) continue;
        absMatches += 1;
        (function (absenceObj, memberObj) {
          items.push({
            group: 'Ausência',
            title: App.formatMemberName(memberObj) + ' · ' + absenceObj.reason,
            subtitle: D.formatDatePT(absenceObj.startDate) + ' a ' + D.formatDatePT(absenceObj.endDate) + ' (' + absenceObj.status + ')',
            run: function () {
              App.Modals.openAbsenceModal({ absenceId: absenceObj.id });
            }
          });
        })(ab, mem);
      }
    }

    return items.slice(0, 14);
  }

  function openQuickSearch(initialQuery) {
    var root = document.getElementById('quick-search-root');
    if (!root && document.body) {
      root = document.createElement('div');
      root.id = 'quick-search-root';
      root.className = 'modal-root dialog-root hidden';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      document.body.appendChild(root);
    }
    if (!root) return;

    var selectedIdx = 0;
    var currentItems = [];

    root.innerHTML = (
      '<div class="modal-card quick-search-card">' +
      '  <div class="quick-search-head">' +
      '    <input type="search" class="input" id="quick-search-input" placeholder="Pesquisar pessoa, vista, razão ou data (dd/mm/aaaa)..." autocomplete="off" value="' + App.escapeHtml(initialQuery || '') + '" />' +
      '    <button type="button" class="btn btn-ghost btn-sm" id="quick-search-close">Esc</button>' +
      '  </div>' +
      '  <div class="quick-search-results" id="quick-search-results"></div>' +
      '  <div class="quick-search-foot"><span>↑↓ navegar · Enter abrir · Esc fechar</span></div>' +
      '</div>'
    );
    root.classList.remove('hidden');

    var inp = root.querySelector('#quick-search-input');
    var listEl = root.querySelector('#quick-search-results');

    function renderResults() {
      currentItems = buildQuickSearchItems(inp.value);
      if (selectedIdx >= currentItems.length) selectedIdx = Math.max(0, currentItems.length - 1);
      if (currentItems.length === 0) {
        listEl.innerHTML = '<div class="empty-state" style="padding:20px;">Sem resultados para "' + App.escapeHtml(inp.value) + '".</div>';
        return;
      }
      listEl.innerHTML = currentItems.map(function (it, idx) {
        return (
          '<button type="button" class="quick-search-item' + (idx === selectedIdx ? ' active' : '') + '" data-qs-idx="' + idx + '">' +
          '  <span class="quick-search-main"><strong>' + App.escapeHtml(it.title) + '</strong><small>' + App.escapeHtml(it.subtitle) + '</small></span>' +
          '  <span class="badge badge-sector">' + App.escapeHtml(it.group) + '</span>' +
          '</button>'
        );
      }).join('');
      listEl.querySelectorAll('[data-qs-idx]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var idx = Number(btn.getAttribute('data-qs-idx'));
          var chosen = currentItems[idx];
          closeQuickSearch();
          if (chosen && typeof chosen.run === 'function') chosen.run();
        });
      });
    }

    inp.addEventListener('input', function () {
      selectedIdx = 0;
      renderResults();
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentItems.length > 0) selectedIdx = (selectedIdx + 1) % currentItems.length;
        renderResults();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentItems.length > 0) selectedIdx = (selectedIdx - 1 + currentItems.length) % currentItems.length;
        renderResults();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        var chosen = currentItems[selectedIdx];
        if (chosen && typeof chosen.run === 'function') {
          closeQuickSearch();
          chosen.run();
        }
      }
    });

    root.querySelector('#quick-search-close').addEventListener('click', closeQuickSearch);
    root.onclick = function (e) { if (e.target === root) closeQuickSearch(); };
    renderResults();
    setTimeout(function () { if (inp && inp.focus) inp.focus(); }, 0);
  }

  App.UI = {
    toast: toast,
    getTheme: getTheme,
    setTheme: applyTheme,
    getPalette: getPalette,
    setPalette: applyPalette,
    getFont: getFont,
    setFont: applyFont,
    enhanceDateInputs: enhanceDateInputs,
    compareSemver: compareSemver,
    showUpdateBanner: showUpdateBanner,
    checkForUpdates: checkForUpdates,
    openQuickSearch: openQuickSearch,
    closeQuickSearch: closeQuickSearch
  };

  // Grupos do menu lateral («Ausências» e «Pessoas», v3.0.0): a escolha de aberto ou fechado fica neste dispositivo.
  // Desde a v3.2.0, cada grupo tem uma página própria, com o que lá se faz e os botões das suas secções.
  var NAV_GROUPS_KEY = 'gpmi_nav_groups_v1';
  var GROUP_ROUTES = { 'grupo-ausencias': 'ausencias', 'grupo-pessoas': 'pessoas' };
  var navGroupsOpen = {};
  try {
    var savedGroups = JSON.parse(global.localStorage.getItem(NAV_GROUPS_KEY) || '{}');
    ['ausencias', 'pessoas'].forEach(function (id) { navGroupsOpen[id] = !!savedGroups && savedGroups[id] === true; });
  } catch (e) {}

  function setNavGroup(id, open) {
    navGroupsOpen[id] = open;
    try { global.localStorage.setItem(NAV_GROUPS_KEY, JSON.stringify(navGroupsOpen)); } catch (e) {}
    updateNavGroups();
  }

  function updateNavGroups() {
    document.querySelectorAll('#sidebar-nav [data-nav-group]').forEach(function (group) {
      var open = !!navGroupsOpen[group.getAttribute('data-nav-group')];
      var toggle = group.querySelector('.nav-group-toggle');
      group.classList.toggle('open', open);
      group.classList.toggle('hidden', !group.querySelector('.nav-item:not(.hidden)'));
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.classList.toggle('active', GROUP_ROUTES[currentRoute] === group.getAttribute('data-nav-group'));
      // Fechado, o grupo assinala que a vista aberta está lá dentro.
      toggle.classList.toggle('has-active', !open && !!group.querySelector('.nav-item.active'));
    });
    fitSidebarBadges();
  }

  // Símbolos do Serviço e da área (v3.2.0): grandes quando cabem; pequenos e lado a lado quando o menu precisa do espaço.
  function fitSidebarBadges() {
    var badge = document.getElementById('sidebar-area-badge');
    var nav = document.getElementById('sidebar-nav');
    if (!badge || !nav) return;
    badge.classList.remove('compact');
    badge.classList.toggle('compact', nav.scrollHeight > nav.clientHeight);
  }

  // Secções do menu lateral e, desde a v3.2.1, os botões da Configuração e do Acerca, no canto superior direito.
  var NAV_ITEMS = '#sidebar-nav .nav-item, #btn-settings, #btn-about';

  function showActiveNav() {
    var active = document.querySelector('#sidebar-nav .active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function openNavGroupOf(route) {
    var btn = document.querySelector('#sidebar-nav .nav-item[data-route="' + route + '"]');
    var group = btn && btn.closest('[data-nav-group]');
    var id = GROUP_ROUTES[route] || (group && group.getAttribute('data-nav-group'));
    if (id && !navGroupsOpen[id]) setNavGroup(id, true);
  }

  // Nome da secção, tal como está no menu: usado no título e nos botões das páginas dos grupos.
  function routeLabel(route) {
    var btn = document.querySelector(GROUP_ROUTES[route]
      ? '#sidebar-nav [data-nav-group="' + GROUP_ROUTES[route] + '"] .nav-group-toggle > span'
      : ':is(' + NAV_ITEMS + ')[data-route="' + route + '"] > span');
    return btn ? btn.textContent : '';
  }

  // Botão do canto superior direito (v3.2.0): a ação principal da secção aberta, se o perfil a permitir.
  function sectionAction() {
    var P = App.Store.Permissions;
    var V = App.Views;
    var M = App.Modals;
    if (!P.hasAppAccess()) return null;
    switch (currentRoute) {
      case 'inicio':
      case 'calendarios':
      case 'grupo-ausencias':
      case 'ausencias':
      case 'ausencias-gerais':
        return P.canCreateAbsence() && {
          label: App.isMemberRole(App.Store.getCurrentUser().role) ? 'Pedir Ausência' : 'Nova Ausência',
          tip: 'Registar uma nova ausência ou submeter um pedido para aprovação.',
          run: function () { M.openAbsenceModal({}); }
        };
      case 'ausencias-estagios':
        return App.Store.getInterns().some(function (m) { return P.canManageRotation(m.id); }) && {
          label: 'Novo Estágio', tip: 'Registar um estágio ou rotação de um interno.', run: function () { M.openRotationModal({}); }
        };
      case 'escalas':
        return P.canManageDuty() && { label: 'Registar Troca', tip: 'Registar uma troca de turno: quem sai e quem entra.', run: function () { V.Escalas.newSwap(); } };
      case 'grupo-pessoas':
        return P.canManageTeam() && { label: 'Adicionar Membro', tip: 'Criar a ficha de uma pessoa da equipa.', run: function () { M.openMemberModal(null, {}); } };
      case 'equipa':
        return P.canManageTeam() && {
          label: V.Team.showsUsers() ? 'Adicionar Utilizador' : 'Adicionar Membro',
          tip: V.Team.showsUsers() ? 'Dar acesso à app a alguém que não faz parte da equipa.' : 'Criar a ficha de uma pessoa da equipa.',
          run: function () { M.openMemberModal(null, { nonTeam: V.Team.showsUsers() }); }
        };
      case 'internos':
        return P.canManageInterns() && { label: 'Adicionar Interno', tip: 'Criar a ficha de um interno.', run: function () { M.openInternModal(null); } };
      case 'alunos':
        return P.canManageStudents() && { label: 'Adicionar Aluno', tip: 'Criar a ficha de um aluno.', run: function () { M.openStudentModal(null); } };
      default:
        return null;
    }
  }

  // Hora da última leitura dos dados da Cloud (v3.1.0).
  function showSyncTime() {
    var el = document.getElementById('mode-sync');
    if (!el) return;
    var st = App.Store.getState();
    var at = st.mode === 'cloud' && st.lastSyncAt ? new Date(st.lastSyncAt) : null;
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    var today = at && at.toDateString() === new Date().toDateString();
    el.textContent = at ? 'Atualizado ' + (today ? '' : 'a ' + p(at.getDate()) + '/' + p(at.getMonth() + 1) + ' ') + 'às ' + p(at.getHours()) + ':' + p(at.getMinutes()) : '';
  }

  function updateChrome() {
    var state = App.Store.getState();
    var user = App.Store.getCurrentUser();
    var roleMeta = App.CONFIG.ROLES[user.role] || App.CONFIG.ROLES.consulta;

    // Nav ativa e badge de pendentes
    var hasAccess = App.Store.Permissions.hasAppAccess();
    document.querySelectorAll(NAV_ITEMS).forEach(function (btn) {
      var r = btn.getAttribute('data-route');
      btn.classList.toggle('active', r === currentRoute);
      if (r === currentRoute) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
      if (!hasAccess) {
        btn.classList.add('hidden');
        return;
      }
      if (r === 'aprovacoes') {
        btn.classList.toggle('hidden', !App.Store.Permissions.canViewApprovalsTab());
      } else if (r === 'internos') {
        btn.classList.toggle('hidden', !App.Store.Permissions.canViewInternsTab());
      } else if (r === 'analises') {
        btn.classList.toggle('hidden', !App.Store.Permissions.canViewAnalyticsTab());
      } else if (r === 'alunos') {
        btn.classList.toggle('hidden', !App.Store.Permissions.canViewStudentsTab());
      } else if (r === 'escalas') {
        btn.classList.toggle('hidden', !App.Store.Permissions.canViewDuty());
      } else if (r === 'servico') {
        btn.classList.toggle('hidden', !App.Store.Permissions.canViewServiceOverview());
      } else {
        btn.classList.remove('hidden');
      }
    });
    updateNavGroups();

    var quickSearchBtnEl = document.getElementById('btn-quick-search');
    if (quickSearchBtnEl) {
      quickSearchBtnEl.classList.toggle('hidden', !hasAccess);
    }

    var vacWork = App.Store.getPendingVacationWork();
    var pendingCount = state.absences.filter(function (a) {
      return App.Store.Permissions.canApproveAbsence(a);
    }).length + vacWork.changes.length + vacWork.proposals.length + App.Store.getSickVacationsToFix().length;
    var badge = document.getElementById('nav-pending-badge');
    if (pendingCount > 0) {
      badge.textContent = String(pendingCount);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    // Administradores: n.º de incoerências na Verificação de Colocações (v2.18.0).
    var pcBadge = document.getElementById('nav-placement-badge');
    if (pcBadge) {
      var pcCount = 0;
      if (App.PlacementCheck && App.Store.Permissions.isAdmin()) {
        try { pcCount = App.PlacementCheck.run().length; } catch (e) { pcCount = 0; }
      }
      pcBadge.textContent = String(pcCount);
      pcBadge.classList.toggle('hidden', pcCount === 0);
      pcBadge.setAttribute('aria-label', pcCount + (pcCount === 1 ? ' incoerência' : ' incoerências') + ' nas colocações');
    }

    var approvalsLabel = document.getElementById('nav-approvals-label');
    if (approvalsLabel) {
      approvalsLabel.textContent = App.isMemberRole(user.role) ? 'Os Meus Pedidos' : 'Aprovações';
    }

    // Pill do utilizador atual
    var displayName = App.formatMemberName(user);
    var roleCls = roleMeta.badgeClass || 'badge-role';
    var initials = (user.name || 'U').split(' ').filter(Boolean).slice(0, 2).map(function (p) { return p[0]; }).join('').toUpperCase();
    var pillEl = document.getElementById('current-user-pill');
    pillEl.innerHTML = (
      '<span class="user-avatar">' + App.escapeHtml(initials) + '</span>' +
      '<span><strong>' + App.escapeHtml(displayName) + '</strong></span>' +
      (state.disconnected ? '' : '<span class="badge ' + App.escapeHtml(roleCls) + '">' + App.escapeHtml(roleMeta.label) + '</span>') +
      '<svg class="user-pill-caret" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>'
    );
    pillEl.setAttribute('role', 'button');
    pillEl.setAttribute('tabindex', '0');
    pillEl.setAttribute('aria-haspopup', 'menu');
    pillEl.setAttribute('title', 'Conta: terminar sessão, mudar palavra-passe ou entrar com outra conta');

    // Título: o nome da secção no menu (depois de escolhido o nome de «Aprovações», que varia com o perfil).
    var title = routeLabel(currentRoute);
    document.getElementById('page-title').textContent = title;
    document.getElementById('page-subtitle').textContent = ROUTE_SUBTITLES[currentRoute] || '';
    document.title = title + ' · ' + App.CONFIG.APP_NAME;

    var action = state.disconnected ? null : sectionAction();
    var actionBtn = document.getElementById('btn-section-action');
    actionBtn.classList.toggle('hidden', !action);
    if (action) {
      document.getElementById('btn-section-action-label').textContent = action.label;
      actionBtn.setAttribute('data-tooltip', action.tip);
    }

    // Emblema da área do utilizador (Direção/Administradores: sem emblema)
    var areaBadge = document.getElementById('sidebar-area-badge');
    var areaBadgeImg = document.getElementById('sidebar-area-badge-img');
    if (areaBadge && areaBadgeImg) {
      // Símbolo do Serviço de MI sempre visível; emblema da área por baixo (ou ao lado, se faltar espaço), quando a pessoa tem área.
      var myAreaMeta = App.getAreaMeta(user.teamMember === false ? (App.Store.Permissions.getMyAreas()[0] || null) : App.getSectorArea(user.sector));
      var showBadge = hasAccess && !!myAreaMeta.badge;
      areaBadge.classList.toggle('hidden', !hasAccess);
      areaBadgeImg.classList.toggle('hidden', !showBadge);
      if (showBadge && areaBadgeImg.getAttribute('src') !== myAreaMeta.badge) {
        areaBadgeImg.setAttribute('src', myAreaMeta.badge);
        areaBadgeImg.setAttribute('alt', myAreaMeta.name);
      }
    }
    fitSidebarBadges();

    // Indicador Local vs Cloud
    var modeCard = document.getElementById('mode-status-card');
    var modeTitle = document.getElementById('mode-title');
    var modeSub = document.getElementById('mode-subtitle');
    var cloudAuthBtn = document.getElementById('btn-cloud-auth');
    var demoBox = document.getElementById('demo-role-box');

    if (state.mode === 'cloud') {
      modeCard.classList.toggle('cloud', !state.disconnected);
      modeTitle.textContent = state.disconnected ? 'Sem ligação' : 'Cloud Sincronizada';
      modeSub.textContent = state.cloudUser ? state.cloudUser.email : 'Supabase ativo';
      cloudAuthBtn.classList.add('hidden');
      if (demoBox) demoBox.classList.add('hidden');
    } else {
      modeCard.classList.remove('cloud');
      modeTitle.textContent = 'Modo Local';
      modeSub.textContent = 'Guardado neste dispositivo';
      if (demoBox) demoBox.classList.add('hidden');
      if (App.Cloud.isConfigured()) {
        cloudAuthBtn.classList.remove('hidden');
      } else {
        cloudAuthBtn.classList.add('hidden');
      }

      var sel = document.getElementById('demo-user-select');
      if (sel) {
        var active = App.Store.getActiveMembers();
        sel.innerHTML = active.map(function (m) {
          var rLbl = (App.CONFIG.ROLES[m.role] && App.CONFIG.ROLES[m.role].label) || m.role;
          return '<option value="' + App.escapeHtml(m.id) + '"' + (m.id === user.id ? ' selected' : '') + '>' + App.escapeHtml(App.formatMemberName(m)) + ' — ' + App.escapeHtml(rLbl) + ' (' + App.escapeHtml(m.sector) + ')</option>';
        }).join('');
      }
      var demoDesc = document.getElementById('demo-role-desc');
      if (demoDesc) demoDesc.textContent = roleMeta.description;
    }
    showSyncTime();
  }

  // (v3.0.2) Sessão iniciada, mas sem dados: falta de rede ou servidor indisponível. Não é falta de acesso.
  function renderDisconnected(main) {
    main.innerHTML = (
      '<div class="card" id="offline-card" style="max-width:560px;margin:24px auto;">' +
      '  <div class="card-header"><h3 class="card-title">Sem ligação</h3></div>' +
      '  <p role="status" style="margin:0 0 12px;color:var(--text-muted);font-size:14px;line-height:1.55;">' +
      '    Não foi possível obter os dados do Serviço. Verifique a ligação à internet. A app volta a tentar sozinha e abre assim que a ligação regressar.' +
      '  </p>' +
      '  <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '    <button type="button" class="btn btn-primary btn-sm" id="btn-offline-retry">Tentar de novo</button>' +
      '    <button type="button" class="btn btn-secondary btn-sm" id="btn-offline-logout">Terminar sessão</button>' +
      '  </div>' +
      '</div>'
    );
    main.querySelector('#btn-offline-retry').addEventListener('click', async function (ev) {
      var btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = 'A tentar…';
      if (await App.Store.reconnect()) return;
      btn.disabled = false;
      btn.textContent = 'Tentar de novo';
      toast('Continua sem ligação.', 'warning');
    });
    main.querySelector('#btn-offline-logout').addEventListener('click', function () { endCloudSession('Sessão terminada.'); });
  }

  function renderMain() {
    var main = document.getElementById('main-content');
    if (!main) return;

    if (App.Store.getState().disconnected) {
      updateChrome();
      renderDisconnected(main);
      return;
    }

    if (!App.Store.Permissions.hasAppAccess()) {
      updateChrome();
      var stateNow = App.Store.getState();
      var isCloudNoAccess = stateNow.mode === 'cloud';
      main.innerHTML = (
        '<div class="card" style="max-width:560px;margin:24px auto;">' +
        '  <div class="card-header"><h3 class="card-title">Sem Acesso à Aplicação</h3><span class="badge badge-role-sem_acesso">Sem Acesso</span></div>' +
        '  <p style="margin:0 0 12px;color:var(--text-muted);font-size:14px;line-height:1.55;">' +
        '    A sua conta está configurada com o perfil <strong>Sem Acesso</strong> (ou ainda não foi associada a um membro autorizado pelo Coordenador).' +
        '  </p>' +
        (isCloudNoAccess ? '<button type="button" class="btn btn-danger btn-sm" id="btn-no-access-logout">Terminar Sessão Cloud</button>' : '') +
        '</div>'
      );
      var outBtn = main.querySelector('#btn-no-access-logout');
      if (outBtn) {
        outBtn.addEventListener('click', async function () {
          await App.Cloud.signOut();
          App.Store.deactivateCloud();
          App.UI.toast('Sessão terminada.', 'info');
        });
      }
      return;
    }

    if (currentRoute === 'aprovacoes' && !App.Store.Permissions.canViewApprovalsTab()) {
      currentRoute = 'calendarios';
    }
    if (currentRoute === 'analises' && !App.Store.Permissions.canViewAnalyticsTab()) {
      currentRoute = 'calendarios';
    }
    if (currentRoute === 'internos' && !App.Store.Permissions.canViewInternsTab()) {
      currentRoute = 'calendarios';
    }
    if (currentRoute === 'alunos' && !App.Store.Permissions.canViewStudentsTab()) {
      currentRoute = 'calendarios';
    }
    if (currentRoute === 'escalas' && !App.Store.Permissions.canViewDuty()) currentRoute = 'calendarios';
    if (currentRoute === 'servico' && !App.Store.Permissions.canViewServiceOverview()) {
      currentRoute = 'calendarios';
    }

    updateChrome();

    var viewModule = App.Views.Calendars;
    if (currentRoute === 'inicio') viewModule = App.Views.Home;
    else if (currentRoute === 'aprovacoes') viewModule = App.Views.Approvals;
    else if (currentRoute === 'analises') viewModule = App.Views.Analytics;
    else if (currentRoute === 'internos') viewModule = App.Views.Interns;
    else if (currentRoute === 'alunos') viewModule = App.Views.Students;
    else if (currentRoute === 'equipa') viewModule = App.Views.Team;
    else if (currentRoute === 'servico') viewModule = App.Views.Servico;
    else if (currentRoute === 'escalas') viewModule = App.Views.Escalas;
    else if (currentRoute === 'definicoes') viewModule = App.Views.Settings;
    else if (currentRoute === 'acerca') viewModule = App.Views.About;
    else if (GROUP_ROUTES[currentRoute]) {
      viewModule = App.Views.Groups;
      viewModule.setRoute(currentRoute);
    } else if (App.Views.Absences.KINDS[currentRoute]) {
      viewModule = App.Views.Absences;
      viewModule.setRoute(currentRoute);
    }

    var tableScroll = App.StickyHead.capture(main);
    main.innerHTML = viewModule.render();
    viewModule.bind(main, renderMain);
    enhanceDateInputs(main);
    App.Cards.label(main);
    App.StickyHead.restore(main, tableScroll);
  }

  App.Router = {
    navigate: function (route) {
      show(route);
      var at = global.history && global.history.state;
      if (global.history && (!at || at.route !== currentRoute)) global.history.pushState({ route: currentRoute }, '');
    },
    label: routeLabel,
    refresh: renderMain
  };

  function show(route) {
    currentRoute = route;
    openNavGroupOf(route);
    renderMain();
    showActiveNav();
    closeMobileSidebar();
  }

  // Botão «Retroceder» do browser ou do telemóvel (v3.2.0): volta à secção anterior. Se houver uma janela ou o menu abertos, fecha-os primeiro.
  function initHistory() {
    if (!global.history || !global.history.replaceState) return;
    global.history.replaceState({ route: currentRoute }, '');
    global.addEventListener('popstate', function (e) {
      var route = e.state && e.state.route;
      if (!route) return;
      if (closeTopLayer()) global.history.pushState({ route: currentRoute }, '');
      else show(route);
    });
  }

  // Fecha o que estiver aberto por cima da vista; devolve false se não houver nada.
  function closeTopLayer() {
    if (App.Modals.isDialogOpen()) App.Modals.closeDialog();
    else if (isQuickSearchOpen()) closeQuickSearch();
    else if (!document.getElementById('modal-root').classList.contains('hidden')) App.Modals.requestClose();
    else if (document.getElementById('sidebar').classList.contains('open')) closeMobileSidebar();
    else return false;
    return true;
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  }

  // ---------------------------------------------------------------------------
  // Ecrã de entrada: quando a app está ligada à Cloud (Supabase), só abre depois de iniciar sessão.
  // O modo local (dados só neste dispositivo) continua disponível por escolha explícita, nesta sessão do navegador.
  // ---------------------------------------------------------------------------
  var storeReady = false;
  var LOCAL_BYPASS_KEY = 'gpmi_local_bypass_v1';

  function localBypassActive() {
    try { return global.sessionStorage.getItem(LOCAL_BYPASS_KEY) === '1'; } catch (e) { return false; }
  }

  function loginGateRequired() {
    if (!App.Cloud || !App.Cloud.isConfigured() || !App.Cloud.isSdkAvailable()) return false;
    if (localBypassActive()) return false;
    return App.Store.getState().mode !== 'cloud';
  }

  function updateLoginGate() {
    var gate = document.getElementById('login-gate');
    if (!gate) return;
    var show = !storeReady || loginGateRequired();
    gate.classList.toggle('hidden', !show);
    document.body.classList.toggle('login-gate-open', show);
    var body = document.getElementById('login-gate-body');
    if (!body) return;
    var wantReady = storeReady ? 'ready' : 'loading';
    if (body.getAttribute('data-state') === wantReady) return;
    body.setAttribute('data-state', wantReady);
    if (!storeReady) {
      body.innerHTML = '<p class="login-gate-text">' + (global.navigator && global.navigator.onLine === false
        ? 'Sem ligação à internet. A app entra assim que a ligação regressar.'
        : 'A verificar a sessão…') + '</p>';
      return;
    }
    body.innerHTML =
      '<p class="login-gate-text">Para entrar, use o email profissional que foi registado na app pela Direção ou pelo Coordenador da sua área.</p>' +
      '<div class="login-gate-actions">' +
      '  <button type="button" class="btn btn-primary" id="login-gate-signin">Entrar</button>' +
      '  <button type="button" class="btn btn-secondary" id="login-gate-signup">Criar conta (primeira vez)</button>' +
      '</div>' +
      '<p class="login-gate-help">Esqueceu-se da palavra-passe? Carregue em «Entrar», escreva o seu email e escolha «Esqueci-me da palavra-passe».</p>' +
      '<button type="button" class="btn btn-link btn-sm login-gate-local" id="login-gate-local">Usar sem sessão, com dados apenas neste dispositivo (modo local)</button>';
  }

  // Acessibilidade: os botões segmentados (filtros de área, vistas, etc.) anunciam o estado ao leitor de ecrã.
  function syncSegmentedAria(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('.segmented-btn'), function (b) {
      var want = b.classList.contains('active') ? 'true' : 'false';
      if (b.getAttribute('aria-pressed') !== want) b.setAttribute('aria-pressed', want);
    });
  }

  function initSegmentedAria() {
    syncSegmentedAria(document);
    if (typeof global.MutationObserver !== 'function') return;
    var pending = false;
    new global.MutationObserver(function () {
      if (pending) return;
      pending = true;
      global.requestAnimationFrame(function () { pending = false; syncSegmentedAria(document); });
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }

  function bindLoginGate() {
    var gate = document.getElementById('login-gate');
    if (!gate) return;
    gate.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.id) return;
      var mfaUser = App.Store.getState().mfaPendingUser;
      if (t.id === 'login-gate-signin' && mfaUser) App.Modals.openMfaChallengeModal(mfaUser);
      else if (t.id === 'login-gate-signin') App.Modals.openAuthModal('login');
      else if (t.id === 'login-gate-signup') App.Modals.openAuthModal('signup');
      else if (t.id === 'login-gate-local') {
        try { global.sessionStorage.setItem(LOCAL_BYPASS_KEY, '1'); } catch (e) { /* ignorar */ }
        updateLoginGate();
        toast('Modo local: os dados ficam apenas neste dispositivo. Para trabalhar com a equipa, use «Entrar na Cloud».', 'info', 8000);
      }
    });
    updateLoginGate();
  }

  // ---------------------------------------------------------------------------
  // Menu da conta (clicar no nome ou no símbolo do utilizador, no topo; v2.10.0)
  // ---------------------------------------------------------------------------
  var userMenuEl = null;

  function closeUserMenu() {
    if (!userMenuEl) return;
    userMenuEl.remove();
    userMenuEl = null;
    var pill = document.getElementById('current-user-pill');
    if (pill) pill.setAttribute('aria-expanded', 'false');
  }

  async function endCloudSession(message) {
    try { await App.Cloud.signOut(); } catch (e) { /* ignorar */ }
    try { global.sessionStorage.removeItem(LOCAL_BYPASS_KEY); } catch (e) { /* ignorar */ }
    App.Store.deactivateCloud();
    updateLoginGate();
    if (message) toast(message, 'info');
  }

  function openUserMenu() {
    var pill = document.getElementById('current-user-pill');
    if (!pill) return;
    closeUserMenu();
    var state = App.Store.getState();
    var user = App.Store.getCurrentUser();
    var isCloud = state.mode === 'cloud' && !!state.cloudUser;
    var email = isCloud ? (state.cloudUser.email || '') : '';
    var items = isCloud
      ? [
        { act: 'password', label: 'Mudar palavra-passe', icon: '<rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path>' },
        { act: 'mfa', label: 'Verificação em dois passos', icon: '<rect x="6" y="2" width="12" height="20" rx="2"></rect><path d="M9.5 12l2 2 3.5-4"></path>' },
        { act: 'switch', label: 'Entrar com outra conta', icon: '<path d="M16 3h5v5"></path><path d="M21 3l-7 7"></path><path d="M8 21H3v-5"></path><path d="M3 21l7-7"></path>' },
        { act: 'logout', label: 'Terminar sessão', danger: true, icon: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line>' }
      ]
      : (App.Cloud.isConfigured()
        ? [{ act: 'login', label: 'Entrar na Cloud', icon: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path><polyline points="10 17 15 12 10 7"></polyline><line x1="15" y1="12" x2="3" y2="12"></line>' }]
        : []);
    userMenuEl = document.createElement('div');
    userMenuEl.className = 'user-menu';
    userMenuEl.setAttribute('role', 'menu');
    userMenuEl.innerHTML =
      '<div class="user-menu-head"><strong>' + App.escapeHtml(App.formatMemberName(user)) + '</strong>' +
      '<small>' + App.escapeHtml((App.CONFIG.ROLES[user.role] || App.CONFIG.ROLES.consulta).label) + '</small>' +
      '<small>' + App.escapeHtml(email || (isCloud ? '' : 'Modo local (dados só neste dispositivo)')) + '</small></div>' +
      items.map(function (it) {
        return '<button type="button" role="menuitem" class="user-menu-item' + (it.danger ? ' danger' : '') + '" data-user-act="' + it.act + '">' +
          '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + it.icon + '</svg>' +
          '<span>' + App.escapeHtml(it.label) + '</span></button>';
      }).join('');
    document.body.appendChild(userMenuEl);
    var r = pill.getBoundingClientRect();
    var w = userMenuEl.offsetWidth;
    userMenuEl.style.top = (r.bottom + global.scrollY + 6) + 'px';
    userMenuEl.style.left = Math.max(8, Math.min(r.right - w, global.innerWidth - w - 8) + global.scrollX) + 'px';
    pill.setAttribute('aria-expanded', 'true');
    var first = userMenuEl.querySelector('[data-user-act]');
    if (first) first.focus();
    userMenuEl.addEventListener('click', async function (ev) {
      var btn = ev.target.closest('[data-user-act]');
      if (!btn) return;
      var act = btn.getAttribute('data-user-act');
      closeUserMenu();
      if (act === 'password') {
        App.Modals.openChangePasswordModal();
      } else if (act === 'mfa') {
        App.Modals.openMfaSettingsModal();
      } else if (act === 'logout') {
        var ok = await App.Modals.openConfirmModal({
          title: 'Terminar sessão',
          message: 'Pretende terminar a sessão neste dispositivo?',
          confirmLabel: 'Terminar sessão'
        });
        if (ok) await endCloudSession('Sessão terminada.');
      } else if (act === 'switch') {
        await endCloudSession('Sessão anterior terminada. Entre com a outra conta.');
        App.Modals.openAuthModal('login');
      } else if (act === 'login') {
        App.Modals.openAuthModal('login');
      }
    });
    userMenuEl.addEventListener('keydown', function (ev) {
      var list = Array.prototype.slice.call(userMenuEl.querySelectorAll('[data-user-act]'));
      var i = list.indexOf(document.activeElement);
      if (ev.key === 'ArrowDown') { ev.preventDefault(); (list[i + 1] || list[0]).focus(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); (list[i - 1] || list[list.length - 1]).focus(); }
      else if (ev.key === 'Escape') { closeUserMenu(); pill.focus(); }
    });
  }

  function bindUserMenu() {
    var pill = document.getElementById('current-user-pill');
    if (!pill) return;
    pill.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (userMenuEl) closeUserMenu(); else openUserMenu();
    });
    pill.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'ArrowDown') { ev.preventDefault(); openUserMenu(); }
    });
    document.addEventListener('click', function (ev) {
      if (userMenuEl && !userMenuEl.contains(ev.target)) closeUserMenu();
    });
    global.addEventListener('resize', closeUserMenu);
    global.addEventListener('scroll', closeUserMenu, true);
  }

  function bindGlobalEvents() {
    bindUserMenu();
    document.querySelectorAll(NAV_ITEMS).forEach(function (btn) {
      btn.addEventListener('click', function () {
        App.Router.navigate(btn.getAttribute('data-route'));
      });
    });

    document.querySelectorAll('#sidebar-nav [data-nav-group]').forEach(function (group) {
      group.querySelector('.nav-group-toggle').addEventListener('click', function () {
        // Abre o grupo e a sua página; com a página já aberta, recolhe ou volta a abrir a lista.
        var id = group.getAttribute('data-nav-group');
        if (GROUP_ROUTES[currentRoute] === id) setNavGroup(id, !navGroupsOpen[id]);
        else App.Router.navigate('grupo-' + id);
      });
    });

    document.getElementById('btn-section-action').addEventListener('click', function () {
      var action = sectionAction();
      if (action) action.run();
    });

    // Logótipos (topo e fundo do menu, página Acerca): todos abrem a janela de apresentação.
    document.addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-about-box]')) return;
      closeMobileSidebar();
      App.AboutBox.open();
    });
    global.addEventListener('resize', fitSidebarBadges);

    document.getElementById('btn-cloud-auth').addEventListener('click', function () {
      App.Modals.openAuthModal();
    });

    document.getElementById('btn-theme-toggle').addEventListener('click', toggleTheme);

    var quickSearchBtn = document.getElementById('btn-quick-search');
    if (quickSearchBtn) {
      quickSearchBtn.addEventListener('click', function () {
        openQuickSearch('');
      });
    }

    var demoUserSel = document.getElementById('demo-user-select');
    if (demoUserSel) {
      demoUserSel.addEventListener('change', function (e) {
        App.Store.setDemoUser(e.target.value);
      });
    }

    document.getElementById('btn-open-sidebar').addEventListener('click', function () {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebar-backdrop').classList.remove('hidden');
    });

    document.getElementById('btn-toggle-sidebar').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        if (isQuickSearchOpen()) closeQuickSearch();
        else openQuickSearch('');
        return;
      }
      if (e.key === 'Escape') {
        if (App.Modals && typeof App.Modals.isDialogOpen === 'function' && App.Modals.isDialogOpen()) {
          App.Modals.closeDialog();
        } else if (isQuickSearchOpen()) {
          closeQuickSearch();
        } else if (App.Modals && typeof App.Modals.requestClose === 'function') {
          App.Modals.requestClose();
        }
      }
    });

    // Páginas das listas (js/lists.js).
    document.addEventListener('click', function (e) {
      var pageBtn = e.target && e.target.closest ? e.target.closest('[data-pager]') : null;
      if (!pageBtn) return;
      var key = pageBtn.getAttribute('data-pager');
      App.Pager.goTo(key, Number(pageBtn.getAttribute('data-pager-page')));
      renderMain();
      var nav = document.querySelector('[data-pager="' + key + '"]');
      var box = nav && nav.closest('.card');
      if (box) box.scrollIntoView({ block: 'start' });
    });

    document.addEventListener('click', function (e) {
      var jumpBtn = e.target && e.target.closest ? e.target.closest('[data-jump-member]') : null;
      if (!jumpBtn) return;
      e.stopPropagation();
      var memberId = jumpBtn.getAttribute('data-jump-member');
      if (!memberId) return;
      App.Views.Absences.openMember(memberId);
    });
  }

  function initPWA() {
    var installBtn = document.getElementById('btn-install-pwa');
    var deferredPrompt = null;

    global.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      if (installBtn) installBtn.classList.remove('hidden');
    });

    if (installBtn) {
      installBtn.addEventListener('click', async function () {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        try {
          await deferredPrompt.userChoice;
        } catch (err) {}
        deferredPrompt = null;
        installBtn.classList.add('hidden');
      });
    }

    global.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      if (installBtn) installBtn.classList.add('hidden');
    });

    if ('serviceWorker' in navigator && (
      global.location.protocol === 'https:' ||
      global.location.hostname === 'localhost' ||
      global.location.hostname === '127.0.0.1'
    )) {
      var hadController = !!navigator.serviceWorker.controller;
      var swReloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (hadController && !swReloading) {
          swReloading = true;
          global.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (reg) {
        reg.update().catch(function () {});
      }).catch(function () {});
    }
  }

  function initTooltips() {
    var tipEl = document.getElementById('app-tooltip');
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'app-tooltip';
      tipEl.className = 'app-tooltip';
      tipEl.setAttribute('role', 'tooltip');
      tipEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(tipEl);
    }

    var activeTarget = null;
    var showTimer = null;

    function hideTip() {
      if (showTimer) {
        clearTimeout(showTimer);
        showTimer = null;
      }
      activeTarget = null;
      tipEl.classList.remove('visible');
      tipEl.setAttribute('aria-hidden', 'true');
    }

    function positionTip(target) {
      var rect = target.getBoundingClientRect();
      tipEl.style.left = '0px';
      tipEl.style.top = '0px';
      var tipRect = tipEl.getBoundingClientRect();
      var margin = 8;

      var left = rect.left + (rect.width / 2) - (tipRect.width / 2);
      if (left < margin) left = margin;
      if (left + tipRect.width > global.innerWidth - margin) {
        left = Math.max(margin, global.innerWidth - tipRect.width - margin);
      }

      var top = rect.top - tipRect.height - 8;
      if (top < margin) {
        top = rect.bottom + 8;
      }
      if (top + tipRect.height > global.innerHeight - margin) {
        top = Math.max(margin, global.innerHeight - tipRect.height - margin);
      }

      tipEl.style.left = Math.round(left) + 'px';
      tipEl.style.top = Math.round(top) + 'px';
    }

    function scheduleTip(target, delayMs) {
      var rich = target.getAttribute('data-rich-tip');
      var text = target.getAttribute('data-tooltip');
      if (!text && !rich) return;
      if (showTimer) clearTimeout(showTimer);
      activeTarget = target;
      showTimer = setTimeout(function () {
        if (activeTarget !== target || !document.body.contains(target)) return;
        var html = rich && App.RichTips ? App.RichTips.build(rich, target) : '';
        if (html) {
          tipEl.innerHTML = html;
          tipEl.classList.add('rich');
        } else if (text) {
          tipEl.textContent = text;
          tipEl.classList.remove('rich');
        } else {
          return;
        }
        tipEl.classList.add('visible');
        tipEl.setAttribute('aria-hidden', 'false');
        positionTip(target);
      }, typeof delayMs === 'number' ? delayMs : (rich ? 220 : 140));
    }

    // Ecrãs táteis (telemóvel, tablet): não há cursor para «passar por cima».
    // Um toque num elemento com pop-up abre-o de imediato; um segundo toque no mesmo
    // elemento, ou um toque noutro sítio, fecha-o. Os eventos de rato que o browser
    // simula depois do toque são ignorados, para não fecharem logo a janela.
    var lastTouchAt = 0;
    document.addEventListener('pointerdown', function (e) {
      if (!e.pointerType || e.pointerType === 'mouse') return;
      lastTouchAt = Date.now();
      var target = e.target && e.target.closest ? e.target.closest('[data-rich-tip]') : null;
      if (!target) {
        if (activeTarget) hideTip();
        return;
      }
      if (target === activeTarget && tipEl.classList.contains('visible')) {
        hideTip();
        return;
      }
      scheduleTip(target, 0);
    }, true);
    function recentTouch() { return Date.now() - lastTouchAt < 900; }

    document.addEventListener('mouseover', function (e) {
      if (recentTouch()) return;
      var target = e.target && e.target.closest ? e.target.closest('[data-tooltip],[data-rich-tip]') : null;
      if (!target) {
        if (activeTarget) hideTip();
        return;
      }
      if (target !== activeTarget) {
        scheduleTip(target);
      }
    });

    document.addEventListener('mouseout', function (e) {
      if (!activeTarget || recentTouch()) return;
      var related = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('[data-tooltip],[data-rich-tip]') : null;
      if (related !== activeTarget) {
        hideTip();
      }
    });

    document.addEventListener('focusin', function (e) {
      if (recentTouch()) return;
      var target = e.target && e.target.closest ? e.target.closest('[data-tooltip],[data-rich-tip]') : null;
      if (target) scheduleTip(target);
    });

    document.addEventListener('focusout', function () { if (!recentTouch()) hideTip(); });
    document.addEventListener('mousedown', function () { if (!recentTouch()) hideTip(); });
    document.addEventListener('scroll', hideTip, true);
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initPalette();
    initFont();
    var footerEl = document.getElementById('app-footer-text');
    if (footerEl && App.getCopyrightText) {
      footerEl.textContent = App.getCopyrightText();
    }
    bindGlobalEvents();
    initHistory();
    initPWA();
    initTooltips();
    App.Store.subscribe(renderMain);
    App.Store.onSync(showSyncTime);
    if (App.Cloud && typeof App.Cloud.setRecoveryHandler === 'function') {
      App.Cloud.setRecoveryHandler(function () {
        if (App.Cloud.consumeRecoveryRedirect()) App.Modals.openPasswordRecoveryModal();
      });
    }
    bindLoginGate();
    initSegmentedAria();
    App.Store.subscribe(updateLoginGate);
    App.Store.subscribe(updateBackupBanner);
    if (App.IdleLogout) {
      App.IdleLogout.start({
        getMinutes: function () { return App.idleLogoutMinutes(App.Store.getState().settings); },
        isActive: function () {
          var st = App.Store.getState();
          return st.mode === 'cloud' && !!st.cloudUser;
        },
        onTimeout: function () {
          return endCloudSession('Sessão terminada por inatividade. Volte a entrar para continuar.');
        }
      });
    }
    Promise.resolve(App.Store.init()).then(function () {
      storeReady = true;
      updateLoginGate();
      if (App.Cloud && typeof App.Cloud.consumeRecoveryRedirect === 'function' && App.Cloud.consumeRecoveryRedirect()) {
        App.Modals.openPasswordRecoveryModal();
        return;
      }
      if (App.Store.getState().mfaPendingUser) {
        App.Modals.openMfaChallengeModal(App.Store.getState().mfaPendingUser);
        return;
      }
      if (App.Store.isCloudProfileLinked && !App.Store.isCloudProfileLinked()) {
        toast('Esta conta não está associada a nenhum membro ativo da equipa. Peça ao Coordenador que confirme o seu email na aba Equipa.', 'warning', 12000);
      }
    }).catch(function () {});
  });
})(window);
