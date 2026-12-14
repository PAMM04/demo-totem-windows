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
