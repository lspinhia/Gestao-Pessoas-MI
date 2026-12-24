(function (global) {
  'use strict';

  // Fim de sessão por inatividade (v2.18.0).
  // Em modo Cloud, a sessão termina ao fim de N minutos sem usar a app (N definido pelos Administradores em
  // Configuração › Dados; 0 = nunca). Um minuto antes aparece um aviso com contagem decrescente e o botão
  // «Continuar ligado». A última atividade é partilhada entre separadores do mesmo navegador (localStorage),
  // para que a app aberta noutro separador em uso não seja desligada.
  // Protege sobretudo os computadores partilhados do Serviço, onde alguém se esquece de terminar a sessão.

  var App = global.App = global.App || {};

  var ACTIVITY_KEY = 'gpmi_last_activity_v1';
  var CHECK_MS = 5000;
  var WRITE_THROTTLE_MS = 10000;
  var WARN_BEFORE_MS = 60000;

  var opts = null;
  var timer = null;
  var lastLocal = Date.now();
  var lastWritten = 0;
  var warnEl = null;
  var loggingOut = false;

  function readShared() {
    try {
      var v = Number(global.localStorage.getItem(ACTIVITY_KEY));
      return isFinite(v) && v > 0 ? v : 0;
    } catch (e) { return 0; }
  }

  function lastActivity() {
    return Math.max(lastLocal, readShared());
  }

  function markActivity(force) {
    var now = Date.now();
    lastLocal = now;
    if (force || now - lastWritten >= WRITE_THROTTLE_MS) {
      lastWritten = now;
      try { global.localStorage.setItem(ACTIVITY_KEY, String(now)); } catch (e) { /* ignorar */ }
    }
    if (warnEl) hideWarning();
  }

  function limitMs() {
    var min = opts && typeof opts.getMinutes === 'function' ? Number(opts.getMinutes()) : 0;
    return isFinite(min) && min > 0 ? min * 60000 : 0;
  }

  function isActive() {
    return !!(opts && typeof opts.isActive === 'function' && opts.isActive());
  }

  function hideWarning() {
    if (warnEl && warnEl.parentNode) warnEl.parentNode.removeChild(warnEl);
    warnEl = null;
  }

  function showWarning(secondsLeft) {
    var doc = global.document;
    if (!doc || !doc.body) return;
    if (!warnEl) {
      warnEl = doc.createElement('div');
      warnEl.className = 'idle-warning';
      warnEl.setAttribute('role', 'alertdialog');
      warnEl.setAttribute('aria-live', 'assertive');
      warnEl.setAttribute('aria-labelledby', 'idle-warning-title');
      warnEl.innerHTML =
        '<div><strong id="idle-warning-title">A sessão vai terminar por inatividade</strong>' +
        '<div class="idle-warning-text">Faltam <span class="idle-warning-secs"></span> segundos. ' +
        'Os dados já gravados ficam guardados.</div></div>' +
        '<button type="button" class="btn btn-primary btn-sm" id="btn-idle-stay">Continuar ligado</button>';
      doc.body.appendChild(warnEl);
      var btn = warnEl.querySelector('#btn-idle-stay');
      if (btn) {
        btn.addEventListener('click', function () { markActivity(true); });
        try { btn.focus(); } catch (e) { /* ignorar */ }
      }
    }
    var span = warnEl.querySelector('.idle-warning-secs');
    if (span) span.textContent = String(Math.max(0, secondsLeft));
  }

  async function check() {
    if (loggingOut) return;
    var limit = limitMs();
    if (!limit || !isActive()) {
      hideWarning();
      return;
    }
    var idle = Date.now() - lastActivity();
    if (idle >= limit) {
      loggingOut = true;
      hideWarning();
      try {
        if (opts && typeof opts.onTimeout === 'function') await opts.onTimeout();
      } finally {
        loggingOut = false;
        markActivity(true);
      }
      return;
    }
    if (idle >= limit - Math.min(WARN_BEFORE_MS, limit / 2)) {
      showWarning(Math.ceil((limit - idle) / 1000));
    } else if (warnEl) {
      hideWarning();
    }
  }

  // opts: { getMinutes(): number, isActive(): boolean, onTimeout(): Promise|void }
  function start(options) {
    opts = options || {};
    if (timer) return;
    var events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
    events.forEach(function (ev) {
      global.addEventListener(ev, function () { markActivity(false); }, { passive: true, capture: true });
    });
    // Movimento do rato conta como atividade, mas só é lido de 2 em 2 segundos.
    var lastMove = 0;
    global.addEventListener('mousemove', function () {
      var now = Date.now();
      if (now - lastMove > 2000) { lastMove = now; markActivity(false); }
    }, { passive: true });
    // Ao voltar a uma janela/separador (ou ao acordar o computador) verifica logo.
    if (global.document) {
      global.document.addEventListener('visibilitychange', function () {
        if (!global.document.hidden) check();
      });
    }
    // Atividade noutro separador esconde o aviso neste.
    global.addEventListener('storage', function (ev) {
      if (ev.key === ACTIVITY_KEY && warnEl && Date.now() - lastActivity() < limitMs() - WARN_BEFORE_MS) hideWarning();
    });
    markActivity(true);
    timer = global.setInterval(check, CHECK_MS);
  }

  App.IdleLogout = {
    ACTIVITY_KEY: ACTIVITY_KEY,
    start: start,
    check: check,
    markActivity: markActivity,
    _lastActivity: lastActivity
  };
})(window);
