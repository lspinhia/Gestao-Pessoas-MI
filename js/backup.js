(function (global) {
  'use strict';

  // Cópia de segurança automática semanal (v1.6.0).
  // - Modo Cloud: apenas para o perfil Coordenador (único com visão integral dos dados).
  // - Modo Local: sempre que existam dados neste dispositivo.
  // - App Windows: grava em Documentos\Gestão de Pessoas\Backups (mantém as 12 cópias mais recentes).
  // - Versão Web (v2.18.0): já não descarrega sozinha; pergunta se quer descarregar agora
  //   («Agora não» volta a perguntar no dia seguinte). Um descarregamento silencioso podia deixar
  //   dados pessoais esquecidos na pasta de Transferências de um computador partilhado.

  var App = global.App = global.App || {};

  var META_KEY = 'gpmi_auto_backup_v1';
  var INTERVAL_DAYS = 7;
  var DAY_MS = 24 * 60 * 60 * 1000;
  var running = false;
  var asking = false;

  function readMeta() {
    try {
      var raw = global.localStorage.getItem(META_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeMeta(meta) {
    try {
      global.localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch (e) {
      // Ignorar erro de localStorage
    }
  }

  function getLastBackup(mode) {
    var meta = readMeta();
    return meta[mode === 'cloud' ? 'cloud' : 'local'] || null;
  }

  function isDue(mode, nowMs) {
    var last = getLastBackup(mode);
    if (!last) return true;
    var lastMs = Date.parse(last);
    if (!isFinite(lastMs)) return true;
    return ((nowMs || Date.now()) - lastMs) >= INTERVAL_DAYS * DAY_MS;
  }

  function isEligible(state) {
    if (!state) return false;
    if (state.mode === 'cloud') {
      if (state.cloudProfileLinked === false) return false;
      var user = App.Store && typeof App.Store.getCurrentUser === 'function' ? App.Store.getCurrentUser() : null;
      return !!(user && App.isLeadershipRole(user.role));
    }
    return Array.isArray(state.members) && state.members.length > 0;
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function buildFilename(mode, date) {
    var d = date || new Date();
    var stamp = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes());
    return 'backup_automatico_' + (mode === 'cloud' ? 'cloud' : 'local') + '_' + stamp + '.json';
  }

  async function saveFile(filename, json) {
    var bridge = global.desktopBridge;
    if (bridge && typeof bridge.saveBackup === 'function') {
      var res = await bridge.saveBackup(filename, json);
      if (res && res.ok) return { desktop: true, location: res.path || '' };
      throw new Error((res && res.error) || 'Não foi possível gravar a cópia de segurança.');
    }
    var doc = global.document;
    if (!doc || typeof global.Blob !== 'function' || !global.URL || typeof global.URL.createObjectURL !== 'function') {
      throw new Error('Este ambiente não permite descarregar ficheiros.');
    }
    var blob = new global.Blob([json], { type: 'application/json' });
    var url = global.URL.createObjectURL(blob);
    var a = doc.createElement('a');
    a.href = url;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    setTimeout(function () { global.URL.revokeObjectURL(url); }, 2000);
    return { desktop: false, location: '' };
  }

  function notify(message, type) {
    if (App.UI && typeof App.UI.toast === 'function') {
      App.UI.toast(message, type, 8000);
    }
  }

  // Em Modo Cloud, uma cópia feita por um Administrador é completa: regista-se para todo o Serviço.
  async function recordServiceBackup(state, when) {
    if (state.mode !== 'cloud') return;
    var user = App.Store.getCurrentUser ? App.Store.getCurrentUser() : null;
    if (!user || user.role !== 'administrador') return;
    try {
      if (App.Cloud && typeof App.Cloud.recordServiceBackup === 'function') await App.Cloud.recordServiceBackup();
      state.settings = Object.assign({}, state.settings, { lastBackupAt: when.toISOString(), lastBackupBy: user.name || '' });
      if (typeof App.Store.notifyChange === 'function') App.Store.notifyChange();
    } catch (e) {
      // A base de dados pode ainda não ter a actualização 2.7.0: o aviso continua baseado neste dispositivo.
    }
  }

  // Última cópia completa conhecida: a do Serviço (Cloud) ou, se mais recente, a deste dispositivo.
  function getServiceLastBackup(state) {
    var st = state || (App.Store && App.Store.getState());
    if (!st) return null;
    var candidates = [getLastBackup(st.mode)];
    if (st.mode === 'cloud' && st.settings && st.settings.lastBackupAt) candidates.push(st.settings.lastBackupAt);
    var best = null;
    candidates.forEach(function (c) {
      var ms = c ? Date.parse(c) : NaN;
      if (isFinite(ms) && (!best || ms > Date.parse(best))) best = c;
    });
    return best;
  }

  // Aviso ao Administrador: sem cópia completa há mais de 7 dias (ou nunca).
  function needsAdminWarning(state, nowMs) {
    var st = state || (App.Store && App.Store.getState());
    if (!st || st.mode !== 'cloud' || running) return false;
    var user = App.Store.getCurrentUser ? App.Store.getCurrentUser() : null;
    if (!user || user.role !== 'administrador' || st.cloudProfileLinked === false) return false;
    var last = getServiceLastBackup(st);
    if (!last) return true;
    return ((nowMs || Date.now()) - Date.parse(last)) >= INTERVAL_DAYS * DAY_MS;
  }

  async function maybeRunWeekly(options) {
    var opts = options || {};
    if (running || !App.Store) return null;
    var state = App.Store.getState();
    if (!isEligible(state)) return null;
    if (!opts.force && !isDue(state.mode, Date.now())) return null;
    var isDesktop = !!(global.desktopBridge && typeof global.desktopBridge.saveBackup === 'function');
    if (!opts.force && !isDesktop) {
      if (!opts.confirmed) return askWebBackup();
    }
    running = true;
    try {
      var now = new Date();
      var json = App.Store.exportBackupJSON();
      var result = await saveFile(buildFilename(state.mode, now), json);
      var meta = readMeta();
      meta[state.mode === 'cloud' ? 'cloud' : 'local'] = now.toISOString();
      writeMeta(meta);
      await recordServiceBackup(state, now);
      if (result.desktop) {
        notify('Cópia de segurança semanal guardada automaticamente em: ' + result.location, 'success');
      } else {
        notify('Cópia de segurança descarregada para a pasta de Transferências. Guarde-a num local seguro.', 'success');
      }
      return result;
    } catch (err) {
      notify('Não foi possível criar a cópia de segurança semanal automática: ' + (err && err.message ? err.message : err), 'warning');
      return null;
    } finally {
      running = false;
    }
  }

  function state0Mode() {
    var st = App.Store && App.Store.getState ? App.Store.getState() : null;
    return st && st.mode === 'cloud' ? 'cloud' : 'local';
  }

  // Versão Web: pede confirmação antes de descarregar a cópia semanal (v2.18.0).
  async function askWebBackup() {
    if (asking || running) return null;
    var meta = readMeta();
    var snooze = Date.parse(meta.webSnoozeUntil || '');
    if (isFinite(snooze) && Date.now() < snooze) return null;
    // Para Administradores em modo Cloud, o aviso no topo do ecrã já trata do assunto.
    if (needsAdminWarning()) return null;
    if (!App.Modals || typeof App.Modals.openConfirmModal !== 'function') return null;
    asking = true;
    try {
      var ok = await App.Modals.openConfirmModal({
        title: 'Cópia de segurança semanal',
        message: (getLastBackup(state0Mode()) ? 'Passou uma semana desde a última cópia de segurança feita neste dispositivo.' : 'Ainda não foi feita nenhuma cópia de segurança neste dispositivo.') + '\n\n' +
          'Pretende descarregar agora o ficheiro (JSON)? Guarde-o num local seguro e não o deixe na pasta de Transferências de um computador partilhado: contém dados pessoais.',
        confirmLabel: 'Descarregar agora',
        cancelLabel: 'Agora não'
      });
      if (!ok) {
        meta = readMeta();
        meta.webSnoozeUntil = new Date(Date.now() + DAY_MS).toISOString();
        writeMeta(meta);
        return null;
      }
    } finally {
      asking = false;
    }
    return maybeRunWeekly({ confirmed: true });
  }

  App.Backup = {
    INTERVAL_DAYS: INTERVAL_DAYS,
    META_KEY: META_KEY,
    getLastBackup: getLastBackup,
    isDue: isDue,
    isEligible: isEligible,
    getServiceLastBackup: getServiceLastBackup,
    needsAdminWarning: needsAdminWarning,
    buildFilename: buildFilename,
    maybeRunWeekly: maybeRunWeekly
  };
})(window);
