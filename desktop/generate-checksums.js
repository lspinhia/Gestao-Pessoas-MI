'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function main() {
  const pkgPath = path.join(__dirname, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const ver = String(pkg.version || '').trim();
  const distDir = path.join(__dirname, 'dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('desktop/dist/ does not exist.');
  }

  const candidates = [
    `Gestao-de-Pessoas-MI-Setup-${ver}.exe`,
    'Gestao-de-Pessoas-MI-Portable.exe'
  ].filter(function (name) {
    return fs.existsSync(path.join(distDir, name));
  });

  if (candidates.length === 0) {
    throw new Error('No built executables found in desktop/dist/ to checksum.');
  }

  const lines = candidates.map(function (name) {
    const digest = sha256File(path.join(distDir, name));
    return `${digest}  ${name}`;
  });

  const outPath = path.join(distDir, 'SHA256SUMS.txt');
  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  console.log(`Generated ${path.relative(__dirname, outPath)} for ${candidates.length} artifact(s).`);
}

main();
