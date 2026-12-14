export type OutputMode = 'spooler' | 'serial' | 'mock';
export type PaperWidth = 58 | 80;
export type BaudRate = 9600 | 19200 | 38400 | 115200;
export type TextEncodingMode = 'ascii' | 'cp850' | 'cp1252';

export interface PrinterConfig {
  mode: OutputMode;
  printerName: string;
  comPort: string;
  baudRate: BaudRate;
  paperWidth: PaperWidth;
  autoCut: boolean;
  feedLines: number;
  headerTitle: string;
  encoding: TextEncodingMode;
}

export interface DetectedSpoolerPrinter {
  name: string;
  portName: string;
  driverName: string;
  statusCode: number;
  statusText: string;
  isDefault: boolean;
  workOffline: boolean;
  isLikelyThermal: boolean;
  isUsbOrSerialPort: boolean;
}

export interface DetectedSerialPort {
  port: string;
  description: string;
}

export interface DetectedUsbPnpDevice {
  friendlyName: string;
  instanceId: string;
  deviceClass: string;
  status: string;
  manufacturer: string;
}

export interface DiscoveryResult {
  spoolerPrinters: DetectedSpoolerPrinter[];
  serialPorts: DetectedSerialPort[];
  usbPnpDevices: DetectedUsbPnpDevice[];
  detectedAt: string;
  logs: string[];
}

export interface PrintTicketPayload {
  code: string;
  category: string;
  config: PrinterConfig;
}

export interface PrintResult {
  ok: boolean;
  mode: OutputMode;
  target: string;
  bytesLength: number;
  durationMs: number;
  previewLines: string[];
  hexDump: string;
  base64: string;
  logs: string[];
  error?: string;
}

export interface AppInfo {
  version: string;
  platform: string;
  isElectron: boolean;
}

export interface PrinterAPI {
  listPrinters: () => Promise<DiscoveryResult>;
  printTicket: (payload: PrintTicketPayload) => Promise<PrintResult>;
  printTest: (config: PrinterConfig) => Promise<PrintResult>;
  toggleFullscreen: () => Promise<boolean>;
  getAppInfo: () => Promise<AppInfo>;
}

export interface CategoryOption {
  id: 'R' | 'M' | 'C';
  prefix: 'R' | 'M' | 'C';
  name: string;
  subtitle: string;
}

export const CATEGORIES: CategoryOption[] = [
  {
    id: 'R',
    prefix: 'R',
    name: 'RETENES',
    subtitle: 'Mostrador y repuestos de retenes',
  },
  {
    id: 'M',
    prefix: 'M',
    name: 'RM SERVICIOS',
    subtitle: 'Atención técnica y servicios',
  },
  {
    id: 'C',
    prefix: 'C',
    name: 'ROME CRUZ',
    subtitle: 'Despacho y consultas generales',
  },
];

export const DEFAULT_PRINTER_CONFIG: PrinterConfig = {
  mode: 'mock',
  printerName: '',
  comPort: '',
  baudRate: 9600,
  paperWidth: 80,
  autoCut: true,
  feedLines: 4,
  headerTitle: 'TURNERO FERRETERIA',
  encoding: 'ascii',
};

declare global {
  interface Window {
    printerAPI?: PrinterAPI;
  }
}
