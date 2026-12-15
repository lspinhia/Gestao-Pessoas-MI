(function (global) {
  'use strict';

  // Cópia de segurança automática semanal (v1.6.0).
  // - Modo Cloud: apenas para o perfil Coordenador (único com visão integral dos dados).
  // - Modo Local: sempre que existam dados neste dispositivo.
  // - App Windows: grava em Documentos\Gestão de Pessoas\Backups (mantém as 12 cópias mais recentes).
  // - Versão Web: descarrega o ficheiro JSON para a pasta de Transferências do navegador.

  var App = global.App = global.App || {};

  var META_KEY = 'gpmi_auto_backup_v1';
  var INTERVAL_DAYS = 7;
  var DAY_MS = 24 * 60 * 60 * 1000;
  var running = false;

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

  async function maybeRunWeekly(options) {
    var opts = options || {};
    if (running || !App.Store) return null;
    var state = App.Store.getState();
    if (!isEligible(state)) return null;
    if (!opts.force && !isDue(state.mode, Date.now())) return null;
    running = true;
    try {
      var now = new Date();
      var json = App.Store.exportBackupJSON();
      var result = await saveFile(buildFilename(state.mode, now), json);
      var meta = readMeta();
      meta[state.mode === 'cloud' ? 'cloud' : 'local'] = now.toISOString();
      writeMeta(meta);
      if (result.desktop) {
        notify('Cópia de segurança semanal guardada automaticamente em: ' + result.location, 'success');
      } else {
        notify('Cópia de segurança semanal descarregada automaticamente para a pasta de Transferências. Guarde-a num local seguro.', 'success');
      }
      return result;
    } catch (err) {
      notify('Não foi possível criar a cópia de segurança semanal automática: ' + (err && err.message ? err.message : err), 'warning');
      return null;
    } finally {
      running = false;
    }
  }

  App.Backup = {
    INTERVAL_DAYS: INTERVAL_DAYS,
    META_KEY: META_KEY,
    getLastBackup: getLastBackup,
    isDue: isDue,
    isEligible: isEligible,
    buildFilename: buildFilename,
    maybeRunWeekly: maybeRunWeekly
  };
})(window);
