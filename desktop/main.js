'use strict';

const { app, BrowserWindow, shell, screen, ipcMain, net } = require('electron');
const fs = require('fs');
const https = require('https');
const path = require('path');

app.commandLine.appendSwitch('lang', 'pt-PT');

const DEFAULT_WIDTH = 1360;
const DEFAULT_HEIGHT = 860;
const REPO_SLUG = 'lspinhia/Gestao-Pessoas-MI';
const ONLINE_CONFIG_URL = 'https://lspinhia.github.io/Gestao-Pessoas-MI/js/config.js';
const RELEASES_PAGE_URL = `https://github.com/${REPO_SLUG}/releases/latest`;

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function isRectVisibleOnDisplay(bounds, display) {
  const wa = display.workArea;
  const overlapX = Math.min(bounds.x + bounds.width, wa.x + wa.width) - Math.max(bounds.x, wa.x);
  const overlapY = Math.min(bounds.y + bounds.height, wa.y + wa.height) - Math.max(bounds.y, wa.y);
  return overlapX >= 100 && overlapY >= 100;
}

function loadWindowState() {
  const fallback = { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT, isMaximized: false };
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return fallback;
    const width = Number.isFinite(saved.width) && saved.width >= 960 ? Math.round(saved.width) : DEFAULT_WIDTH;
    const height = Number.isFinite(saved.height) && saved.height >= 640 ? Math.round(saved.height) : DEFAULT_HEIGHT;
    const state = { width, height, isMaximized: !!saved.isMaximized };
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const candidate = { x: Math.round(saved.x), y: Math.round(saved.y), width, height };
      const displays = screen.getAllDisplays();
      if (displays.some(function (d) { return isRectVisibleOnDisplay(candidate, d); })) {
        state.x = candidate.x;
        state.y = candidate.y;
      }
    }
    return state;
  } catch (err) {
    return fallback;
  }
}

function saveWindowState(win, lastNormalBounds) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized && lastNormalBounds ? lastNormalBounds : win.getBounds();
    const payload = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized: isMaximized
    };
    fs.mkdirSync(path.dirname(getWindowStatePath()), { recursive: true });
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {}
}

function parseSemver(ver) {
  const clean = String(ver || '').trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map(function (p) {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

function fetchText(url, localVersion) {
  return new Promise(function (resolve, reject) {
    const req = https.get(url, {
      timeout: 6000,
      headers: {
        'User-Agent': `Gestao-de-Pessoas-MI/${localVersion}`,
        'Accept': 'application/vnd.github+json, text/plain, */*'
      }
    }, function (res) {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        fetchText(res.headers.location, localVersion).then(resolve, reject);
        return;
      }
      if (!res.statusCode || res.statusCode >= 400) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode || 'error'}`));
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', function (chunk) { body += chunk; });
      res.on('end', function () { resolve(body); });
    });
    req.on('timeout', function () {
      req.destroy(new Error('timeout'));
    });
    req.on('error', reject);
  });
}

async function fetchLatestRemoteInfo(localVersion) {
  try {
    const apiUrl = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
    const raw = await fetchText(apiUrl, localVersion);
    const json = JSON.parse(raw);
    if (json && json.tag_name) {
      return {
        version: String(json.tag_name).replace(/^v/i, ''),
        url: json.html_url || RELEASES_PAGE_URL
      };
    }
  } catch (err) {}

  try {
    const cfgRaw = await fetchText(ONLINE_CONFIG_URL, localVersion);
    const m = cfgRaw.match(/APP_VERSION\s*:\s*['"]([^'"]+)['"]/);
    if (m && m[1]) {
      return {
        version: m[1].trim(),
        url: RELEASES_PAGE_URL
      };
    }
  } catch (err) {}

  return null;
}

async function checkForUpdates(win) {
  try {
    const pkg = require('./package.json');
    const localVersion = String(pkg.version || '1.0.0').trim();
    const remote = await fetchLatestRemoteInfo(localVersion);
    if (!remote || !remote.version) return;
    if (compareSemver(remote.version, localVersion) <= 0) return;
    if (!win || win.isDestroyed()) return;
    const js = `window.App && window.App.UI && window.App.UI.showUpdateBanner(${JSON.stringify(remote.version)}, ${JSON.stringify(remote.url)})`;
    win.webContents.executeJavaScript(js).catch(function () {});
  } catch (err) {}
}

// Cópias de segurança automáticas semanais: Documentos\Gestão de Pessoas\Backups (mantém as 12 mais recentes).
const BACKUP_KEEP = 12;
const BACKUP_MAX_BYTES = 50 * 1024 * 1024;

function getBackupDir() {
  return path.join(app.getPath('documents'), 'Gestão de Pessoas', 'Backups');
}

function registerIpcHandlers() {
  // Folha do Google partilhada por ligação (v2.25.0). A página abre de um ficheiro local e o Google não lhe responde
  // directamente; descarrega-se aqui, sem sessão. O endereço é construído a partir do identificador, já validado.
  ipcMain.handle('sheet:fetch', async function (_event, payload) {
    try {
      const id = String((payload && payload.id) || '');
      const key = String((payload && payload.resourceKey) || '');
      if (!/^[\w-]{20,100}$/.test(id) || !/^[\w-]{0,100}$/.test(key)) return { ok: false };
      const res = await net.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx' + (key ? '&resourcekey=' + key : ''),
        { credentials: 'omit', signal: AbortSignal.timeout(30000) });
      const type = res.headers.get('content-type') || '';
      if (!res.ok || !/spreadsheetml/i.test(type)) return { ok: false };
      return { ok: true, data: await res.arrayBuffer() };
    } catch (err) {
      return { ok: false };
    }
  });

  ipcMain.handle('backup:save', async function (_event, payload) {
    try {
      const rawName = path.basename(String((payload && payload.filename) || ''));
      const content = String((payload && payload.content) || '');
      if (!/^backup_automatico_[A-Za-z0-9_-]+\.json$/.test(rawName)) {
        return { ok: false, error: 'Nome de ficheiro inválido.' };
      }
      if (!content || Buffer.byteLength(content, 'utf8') > BACKUP_MAX_BYTES) {
        return { ok: false, error: 'Conteúdo da cópia de segurança inválido.' };
      }
      JSON.parse(content);
      const dir = getBackupDir();
      fs.mkdirSync(dir, { recursive: true });
      const target = path.join(dir, rawName);
      fs.writeFileSync(target, content, 'utf8');
      const files = fs.readdirSync(dir)
        .filter(function (f) { return /^backup_automatico_.*\.json$/.test(f); })
        .map(function (f) { return { f: f, t: fs.statSync(path.join(dir, f)).mtimeMs }; })
        .sort(function (a, b) { return b.t - a.t; });
      files.slice(BACKUP_KEEP).forEach(function (x) {
        try { fs.unlinkSync(path.join(dir, x.f)); } catch (e) {}
      });
      return { ok: true, path: target };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });
}

function createWindow() {
  const winState = loadWindowState();
  let lastNormalBounds = {
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height
  };

  const winOptions = {
    width: winState.width,
    height: winState.height,
    minWidth: 960,
    minHeight: 640,
    title: 'Gestão de Pessoas',
    icon: path.join(__dirname, 'app', 'icons', 'icon.ico'),
    autoHideMenuBar: true,
    backgroundColor: '#f8fafc',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  };
  if (Number.isFinite(winState.x) && Number.isFinite(winState.y)) {
    winOptions.x = winState.x;
    winOptions.y = winState.y;
  }

  const win = new BrowserWindow(winOptions);
  if (winState.isMaximized) {
    win.maximize();
  }

  let saveTimer = null;
  function scheduleSave() {
    if (!win.isDestroyed() && !win.isMaximized() && !win.isMinimized()) {
      lastNormalBounds = win.getBounds();
    }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveWindowState(win, lastNormalBounds);
    }, 300);
  }

  win.on('resize', scheduleSave);
  win.on('move', scheduleSave);
  win.on('close', function () {
    if (saveTimer) clearTimeout(saveTimer);
    saveWindowState(win, lastNormalBounds);
  });

  win.webContents.setWindowOpenHandler(function (details) {
    if (details && /^https?:\/\//i.test(details.url)) {
      shell.openExternal(details.url);
    }
    return { action: 'deny' };
  });

  win.webContents.once('did-finish-load', function () {
    checkForUpdates(win);
  });

  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

app.whenReady().then(function () {
  registerIpcHandlers();
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
