const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('atlasElectron', {
  isElectron: true,
  platform: process.platform,
});
