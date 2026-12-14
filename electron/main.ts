import { app, BrowserWindow, ipcMain, Menu } from 'electron';
import path from 'path';
import type { PrintResult, PrintTicketPayload } from './types';
import { buildTicket } from './printer/escpos';
import { discoverWindowsPrinters } from './printer/usbDiscovery';
import { sendRawToWindowsSpooler } from './printer/rawSpoolerWindows';
import { sendRawToSerialPort } from './printer/serialPrinter';

let mainWindow: BrowserWindow | null = null;

async function handlePrintTicket(
  payload: PrintTicketPayload,
): Promise<PrintResult> {
  const start = Date.now();
  const target = (payload.target ?? '').trim();
  const job = buildTicket(payload.code, payload.category);

  if (!target) {
    return {
      ok: false,
      transport: payload.transport,
      target: '',
      bytesLength: job.buffer.length,
      durationMs: Date.now() - start,
      error: 'No hay ninguna impresora seleccionada.',
    };
  }

  if (payload.transport === 'spooler') {
    try {
      await sendRawToWindowsSpooler(
        target,
        job.base64,
        `Turno ${payload.code} - ${payload.category}`,
      );
      return {
        ok: true,
        transport: 'spooler',
        target,
        bytesLength: job.buffer.length,
        durationMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        transport: 'spooler',
        target,
        bytesLength: job.buffer.length,
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Fallback: puerto serie COM a 9600 bps por defecto
  try {
    await sendRawToSerialPort(target, 9600, job.base64);
    return {
      ok: true,
      transport: 'serial',
      target,
      bytesLength: job.buffer.length,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      transport: 'serial',
      target,
      bytesLength: job.buffer.length,
      durationMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('printer:list', () => discoverWindowsPrinters());

  ipcMain.handle(
    'printer:print-ticket',
    (_event, payload: PrintTicketPayload): Promise<PrintResult> =>
      handlePrintTicket(payload),
  );

  ipcMain.handle('app:get-fullscreen', () => mainWindow?.isFullScreen() ?? false);

  ipcMain.handle('app:toggle-fullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('app:close', () => {
    app.quit();
  });
}

function createMainWindow(): void {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    minWidth: 360,
    minHeight: 540,
    fullscreen: true,
    autoHideMenuBar: true,
    backgroundColor: '#F5F7FA',
    title: 'Demo Tótem - Emisión de Tickets',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Atajos seguros: F11 alterna pantalla completa, Esc sale de pantalla completa
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !mainWindow) return;
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key === 'Escape' && mainWindow.isFullScreen()) {
      event.preventDefault();
      mainWindow.setFullScreen(false);
    }
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('app:fullscreen-changed', true);
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('app:fullscreen-changed', false);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
