'use strict';

// Ponte mínima e segura entre a interface e o processo principal (contextIsolation + sandbox).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopBridge', {
  saveBackup: function (filename, content) {
    return ipcRenderer.invoke('backup:save', { filename: String(filename || ''), content: String(content || '') });
  }
});
