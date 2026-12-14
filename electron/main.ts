import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import type { PrinterConfig, PrintResult, PrintTicketPayload } from './types';
import {
  buildDiagnosticTicket,
  buildTurnTicket,
  type BuiltEscPosJob,
} from './printer/escpos';
import { discoverWindowsPrinters } from './printer/usbDiscovery';
import { sendRawToWindowsSpooler } from './printer/rawSpoolerWindows';
import { sendRawToSerialPort } from './printer/serialPrinter';

let mainWindow: BrowserWindow | null = null;

async function dispatchEscPosJob(
  job: BuiltEscPosJob,
  config: PrinterConfig,
  docName: string,
): Promise<PrintResult> {
  const start = Date.now();
  const logs: string[] = [
    `[ESC/POS] Buffer generado: ${job.buffer.length} bytes (${config.paperWidth}mm / ${job.columns} cols, codif=${config.encoding}, corte=${config.autoCut ? 'ON' : 'OFF'}, feed=${config.feedLines}).`,
  ];

  if (config.mode === 'mock') {
    const durationMs = Date.now() - start;
    logs.push(
      `[Simulador] Ticket renderizado en modo simulador sin hardware físico (${durationMs} ms).`,
    );
    return {
      ok: true,
      mode: 'mock',
      target: 'Simulador Térmico (Offline)',
      bytesLength: job.buffer.length,
      durationMs,
      previewLines: job.previewLines,
      hexDump: job.hexDump,
      base64: job.base64,
      logs,
    };
  }

  if (config.mode === 'spooler') {
    const target = config.printerName || '(Sin impresora seleccionada)';
    try {
      const res = await sendRawToWindowsSpooler(
        config.printerName,
        job.base64,
        docName,
      );
      logs.push(res.log);
      return {
        ok: true,
        mode: 'spooler',
        target: config.printerName,
        bytesLength: job.buffer.length,
        durationMs: Date.now() - start,
        previewLines: job.previewLines,
        hexDump: job.hexDump,
        base64: job.base64,
        logs,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logs.push(`[Spooler RAW] ERROR: ${message}`);
      return {
        ok: false,
        mode: 'spooler',
        target,
        bytesLength: job.buffer.length,
        durationMs: Date.now() - start,
        previewLines: job.previewLines,
        hexDump: job.hexDump,
        base64: job.base64,
        logs,
        error: message,
      };
    }
  }

  // Fallback: serial COM
  const target = config.comPort
    ? `${config.comPort} (${config.baudRate} baud)`
    : '(Sin puerto COM seleccionado)';
  try {
    const res = await sendRawToSerialPort(
      config.comPort,
      config.baudRate,
      job.base64,
    );
    logs.push(res.log);
    return {
      ok: true,
      mode: 'serial',
      target,
      bytesLength: job.buffer.length,
      durationMs: Date.now() - start,
      previewLines: job.previewLines,
      hexDump: job.hexDump,
      base64: job.base64,
      logs,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logs.push(`[Serial COM] ERROR: ${message}`);
    return {
      ok: false,
      mode: 'serial',
      target,
      bytesLength: job.buffer.length,
      durationMs: Date.now() - start,
      previewLines: job.previewLines,
      hexDump: job.hexDump,
      base64: job.base64,
      logs,
      error: message,
    };
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('printer:list', async () => {
    return discoverWindowsPrinters();
  });

  ipcMain.handle(
    'printer:print-ticket',
    async (_event, payload: PrintTicketPayload): Promise<PrintResult> => {
      const job = buildTurnTicket(payload.code, payload.category, payload.config);
      return dispatchEscPosJob(
        job,
        payload.config,
        `Turno ${payload.code} - ${payload.category}`,
      );
    },
  );

  ipcMain.handle(
    'printer:print-test',
    async (_event, config: PrinterConfig): Promise<PrintResult> => {
      const job = buildDiagnosticTicket(config);
      return dispatchEscPosJob(job, config, 'Prueba Diagnostica ESC/POS');
    },
  );

  ipcMain.handle('app:toggle-fullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    isElectron: true,
  }));
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 820,
    minWidth: 520,
    minHeight: 680,
    backgroundColor: '#F0F4F8',
    autoHideMenuBar: true,
    title: 'Tótem Turnero — Demo Impresión Térmica USB',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Atajo F11 para pantalla completa en demostraciones en sitio
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && mainWindow) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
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
