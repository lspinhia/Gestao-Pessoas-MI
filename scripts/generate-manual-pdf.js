'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

function loadScriptInto(sandbox, relPath) {
  const fullPath = path.join(rootDir, relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  vm.runInContext(code, sandbox, { filename: relPath });
}

function main() {
  const sandbox = {
    window: null,
    self: null,
    globalThis: null,
    document: {
      createElement: function () { return { style: {}, setAttribute: function () {}, getContext: function () { return null; } }; },
      createElementNS: function () { return { style: {}, setAttribute: function () {} }; }
    },
    navigator: { userAgent: 'node' },
    location: { href: 'http://localhost/' },
    atob: function (s) { return Buffer.from(s, 'base64').toString('binary'); },
    btoa: function (s) { return Buffer.from(s, 'binary').toString('base64'); },
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    Date: Date,
    Math: Math,
    JSON: JSON,
    Array: Array,
    Object: Object,
    String: String,
    Number: Number,
    Boolean: Boolean,
    RegExp: RegExp,
    Error: Error,
    Uint8Array: Uint8Array,
    ArrayBuffer: ArrayBuffer,
    DataView: DataView
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  loadScriptInto(sandbox, 'vendor/jspdf.umd.min.js');
  loadScriptInto(sandbox, 'vendor/jspdf.plugin.autotable.min.js');
  loadScriptInto(sandbox, 'js/config.js');
  loadScriptInto(sandbox, 'js/holidays.js');
  loadScriptInto(sandbox, 'js/manual.js');

  const outPath = path.join(rootDir, 'manual_utilizacao_gestao_pessoas.pdf');
  const JsPdfCtor = (sandbox.jspdf && sandbox.jspdf.jsPDF) || sandbox.jsPDF;
  JsPdfCtor.API.save = function () {
    const ab = this.output('arraybuffer');
    fs.writeFileSync(outPath, Buffer.from(ab));
  };

  sandbox.App.Manual.exportManualPDF();
  const stat = fs.statSync(outPath);
  if (stat.size < 10000) {
    throw new Error('Generated manual PDF is unexpectedly small: ' + stat.size);
  }
  console.log(`Generated ${path.relative(rootDir, outPath)} (${stat.size} bytes, v${sandbox.App.CONFIG.APP_VERSION})`);
}

main();
