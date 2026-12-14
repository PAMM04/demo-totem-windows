import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppInfo,
  DiscoveryResult,
  PrinterConfig,
  PrintResult,
  PrintTicketPayload,
} from './types';

const printerAPI = {
  listPrinters: (): Promise<DiscoveryResult> =>
    ipcRenderer.invoke('printer:list'),
  printTicket: (payload: PrintTicketPayload): Promise<PrintResult> =>
    ipcRenderer.invoke('printer:print-ticket', payload),
  printTest: (config: PrinterConfig): Promise<PrintResult> =>
    ipcRenderer.invoke('printer:print-test', config),
  toggleFullscreen: (): Promise<boolean> =>
    ipcRenderer.invoke('app:toggle-fullscreen'),
  getAppInfo: (): Promise<AppInfo> =>
    ipcRenderer.invoke('app:info'),
};

contextBridge.exposeInMainWorld('printerAPI', printerAPI);
