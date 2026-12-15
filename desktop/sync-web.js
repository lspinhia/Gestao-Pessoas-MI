'use strict';

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const appDir = path.join(__dirname, 'app');

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });

fs.copyFileSync(path.join(rootDir, 'index.html'), path.join(appDir, 'index.html'));

for (const dir of ['css', 'js', 'vendor', 'icons', 'assets', 'manuais']) {
  copyDirSync(path.join(rootDir, dir), path.join(appDir, dir));
}

console.log('Synced web assets into desktop/app/');
