'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Read the product version (major.minor.patch) embedded in a Windows PE executable.
 * @param {string} filePath
 * @returns {string | null}
 */
function readExeVersion(filePath) {
  try {
    const ResEdit = require('resedit');
    const data = fs.readFileSync(filePath);
    const exe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
    const res = ResEdit.NtExecutableResource.from(exe);
    const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
    const fi = viList && viList[0] && viList[0].fixedInfo;
    if (!fi) return null;
    const major = fi.productVersionMS >>> 16;
    const minor = fi.productVersionMS & 0xffff;
    const patch = fi.productVersionLS >>> 16;
    if (major === 0 && minor === 0 && patch === 0) return null;
    return `${major}.${minor}.${patch}`;
  } catch (err) {
    return null;
  }
}

/**
 * Format a Date as YYYY-MM-DD for fallback folder naming.
 * @param {Date} dt
 * @returns {string}
 */
function formatDateFolder(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Format a timestamp suffix YYYYMMDD-HHMMSS to avoid overwriting existing archives.
 * @param {Date} dt
 * @returns {string}
 */
function formatTimestamp(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${y}${m}${d}-${hh}${mm}${ss}`;
}

/**
 * Detect the version of an existing executable in desktop/dist/.
 * @param {string} filename
 * @param {string} filePath
 * @param {string | null} fallbackSetupVersion
 * @returns {string}
 */
function detectFileVersion(filename, filePath, fallbackSetupVersion) {
  const nameMatch = filename.match(/^Gestao-de-Pessoas-MI-(?:Setup|Portable)-(.+)\.exe$/i);
  if (nameMatch && nameMatch[1]) {
    return nameMatch[1];
  }
  const peVersion = readExeVersion(filePath);
  if (peVersion) {
    return peVersion;
  }
  if (fallbackSetupVersion) {
    return fallbackSetupVersion;
  }
  const stat = fs.statSync(filePath);
  return formatDateFolder(stat.mtime);
}

/**
 * Return a collision-free destination path inside destDir.
 * @param {string} destDir
 * @param {string} filename
 * @returns {string}
 */
function uniqueDestPath(destDir, filename) {
  const initial = path.join(destDir, filename);
  if (!fs.existsSync(initial)) {
    return initial;
  }
  const parsed = path.parse(filename);
  const stamp = formatTimestamp(new Date());
  let candidate = path.join(destDir, `${parsed.name}-${stamp}${parsed.ext}`);
  let counter = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(destDir, `${parsed.name}-${stamp}-${counter}${parsed.ext}`);
    counter += 1;
  }
  return candidate;
}

/**
 * Move a file, falling back to copy+unlink across filesystems.
 * @param {string} src
 * @param {string} dest
 */
function moveFileSync(src, dest) {
  try {
    fs.renameSync(src, dest);
  } catch (err) {
    if (err && err.code === 'EXDEV') {
      fs.copyFileSync(src, dest);
      fs.unlinkSync(src);
    } else {
      throw err;
    }
  }
}

function main() {
  const pkgPath = path.join(__dirname, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const currentVersion = String(pkg.version || '').trim();
  const distDir = path.join(__dirname, 'dist');
  const archiveRoot = path.join(distDir, 'Versoes_anteriores');

  if (!fs.existsSync(distDir)) {
    console.log('No desktop/dist/ directory found; skipping previous-version archive.');
    return;
  }

  const entries = fs.readdirSync(distDir, { withFileTypes: true });
  const exeFiles = entries
    .filter(function (entry) {
      return entry.isFile() && /\.exe$/i.test(entry.name) && !/^__uninstaller/i.test(entry.name);
    })
    .map(function (entry) { return entry.name; });

  if (exeFiles.length === 0) {
    console.log('No previous-version executables to archive in desktop/dist/.');
    return;
  }

  let fallbackSetupVersion = null;
  for (const name of exeFiles) {
    const m = name.match(/^Gestao-de-Pessoas-MI-Setup-(.+)\.exe$/i);
    if (m && m[1] && m[1] !== currentVersion) {
      fallbackSetupVersion = m[1];
      break;
    }
  }

  let archivedCount = 0;
  for (const name of exeFiles) {
    const srcPath = path.join(distDir, name);
    const prevVer = detectFileVersion(name, srcPath, fallbackSetupVersion);
    if (!prevVer || prevVer === currentVersion) {
      continue;
    }

    const targetDir = path.join(archiveRoot, 'v' + prevVer);
    fs.mkdirSync(targetDir, { recursive: true });

    const targetName = name.toLowerCase() === 'gestao-de-pessoas-mi-portable.exe'
      ? `Gestao-de-Pessoas-MI-Portable-${prevVer}.exe`
      : name;
    const destPath = uniqueDestPath(targetDir, targetName);

    moveFileSync(srcPath, destPath);
    fs.rmSync(srcPath + '.blockmap', { force: true });
    archivedCount += 1;

    const relDest = path.relative(__dirname, destPath);
    console.log(`Archived previous executable: ${relDest}`);
  }

  if (archivedCount === 0) {
    console.log('No previous-version executables to archive in desktop/dist/.');
  }
}

main();
