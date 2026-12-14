import { contextBridge, ipcRenderer } from 'electron';
import type {
  DiscoveryResult,
  PrintResult,
  PrintTicketPayload,
} from './types';

const printerAPI = {
  listPrinters: (): Promise<DiscoveryResult> =>
    ipcRenderer.invoke('printer:list'),
  printTicket: (payload: PrintTicketPayload): Promise<PrintResult> =>
    ipcRenderer.invoke('printer:print-ticket', payload),
  getFullscreen: (): Promise<boolean> =>
    ipcRenderer.invoke('app:get-fullscreen'),
  toggleFullscreen: (): Promise<boolean> =>
    ipcRenderer.invoke('app:toggle-fullscreen'),
  onFullscreenChange: (callback: (isFullscreen: boolean) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: boolean) => {
      callback(value);
    };
    ipcRenderer.on('app:fullscreen-changed', listener);
    return () => {
      ipcRenderer.removeListener('app:fullscreen-changed', listener);
    };
  },
  closeApp: (): Promise<void> => ipcRenderer.invoke('app:close'),
};

contextBridge.exposeInMainWorld('printerAPI', printerAPI);
