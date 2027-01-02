const { app, BrowserWindow, dialog, globalShortcut, screen, session, shell } = require('electron');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const HUD_PORT = Number(process.env.PORT) || 3000;
const HUD_URL = `http://127.0.0.1:${HUD_PORT}/?transparent=1`;

let mainWindow = null;
let serverProcess = null;
let serverRestarts = 0;

function checkServerReady() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${HUD_PORT}/api/health`, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureBackendRunning() {
  if (await checkServerReady()) return;

  const appRoot = path.resolve(__dirname, '..');
  const tsxCli = path.join(appRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  serverProcess = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: appRoot,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: app.isPackaged ? 'production' : process.env.NODE_ENV, PORT: String(HUD_PORT), ATLAS_BIND_HOST: '127.0.0.1' },
    stdio: 'ignore',
    windowsHide: true,
  });
  // Crash recovery. If the local server dies, bring it back with a
  // short pause, a few times, instead of leaving a dead window.
  serverProcess.on('exit', () => {
    serverProcess = null;
    if (app.isQuitting || serverRestarts >= 5) return;
    serverRestarts += 1;
    setTimeout(() => { void ensureBackendRunning(); }, 1000 * serverRestarts);
  });

  for (let i = 0; i < 40; i++) {
    if (await checkServerReady()) return;
    await new Promise((r) => setTimeout(r, 300));
  }
}

async function createFloatingHud() {
  await ensureBackendRunning();

  const display = screen.getPrimaryDisplay();
  const { width: screenW, height: screenH } = display.workAreaSize;
  const winW = 390;
  const winH = 660;

  mainWindow = new BrowserWindow({
    width: winW,
    height: winH,
    minWidth: 348,
    minHeight: 240,
    x: Math.max(16, screenW - winW - 24),
    y: Math.max(24, Math.round((screenH - winH) / 2)),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    hasShadow: false,
    resizable: true,
    skipTaskbar: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'floating');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // The HUD window only ever shows local Atlas. Outside links open
  // in the person browser, never inside the privileged window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${HUD_PORT}/`) && !url.startsWith(`http://localhost:${HUD_PORT}/`)) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });
  mainWindow.webContents.on('render-process-gone', () => {
    if (mainWindow && !mainWindow.isDestroyed()) void mainWindow.loadURL(HUD_URL);
  });
  await mainWindow.loadURL(HUD_URL);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Auto update from GitHub releases, configured in package.json
// under build.publish. Atlas asks before downloading and before
// restarting. Set ATLAS_AUTO_UPDATE=off to disable checks.
async function checkForUpdates() {
  if (!app.isPackaged || process.env.ATLAS_AUTO_UPDATE === 'off') return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return; // Updater not bundled in this build. Atlas still works.
  }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('update-available', async (info) => {
    const choice = await dialog.showMessageBox({
      type: 'info',
      title: 'Atlas update available',
      message: `Atlas ${info.version} is available. Download it now?`,
      buttons: ['Download', 'Later'],
      defaultId: 0,
      cancelId: 1,
    });
    if (choice.response === 0) {
      autoUpdater.downloadUpdate().catch(() => {});
    }
  });
  autoUpdater.on('update-downloaded', async (info) => {
    const choice = await dialog.showMessageBox({
      type: 'info',
      title: 'Atlas update ready',
      message: `Atlas ${info.version} is downloaded. Restart Atlas to finish updating?`,
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1,
    });
    if (choice.response === 0) autoUpdater.quitAndInstall();
  });
  autoUpdater.on('error', () => {
    // Update checks must never break Atlas. Next launch tries again.
  });
  autoUpdater.checkForUpdates().catch(() => {});
}

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents.getURL();
    const local = url.startsWith(`http://127.0.0.1:${HUD_PORT}/`) || url.startsWith(`http://localhost:${HUD_PORT}/`);
    callback(local && (permission === 'media' || permission === 'notifications'));
  });
  await createFloatingHud();
  void checkForUpdates();

  globalShortcut.register('Alt+Shift+A', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible() && mainWindow.isFocused()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createFloatingHud();
    }
  });
});

app.on('before-quit', () => { app.isQuitting = true; });
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
