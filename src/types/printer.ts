export type PrinterTransport = 'spooler' | 'serial';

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
  transport: PrinterTransport;
  target: string;
}

export interface PrintResult {
  ok: boolean;
  transport: PrinterTransport;
  target: string;
  bytesLength: number;
  durationMs: number;
  error?: string;
}

export interface PrinterAPI {
  listPrinters: () => Promise<DiscoveryResult>;
  printTicket: (payload: PrintTicketPayload) => Promise<PrintResult>;
  getFullscreen: () => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  onFullscreenChange: (callback: (isFullscreen: boolean) => void) => () => void;
  closeApp: () => Promise<void>;
}

export interface CategoryOption {
  prefix: 'R' | 'M' | 'C';
  label: string;
}

export const CATEGORIES: CategoryOption[] = [
  { prefix: 'R', label: 'Retenes' },
  { prefix: 'M', label: 'RM servicios' },
  { prefix: 'C', label: 'Rome Cruz' },
];

declare global {
  interface Window {
    printerAPI?: PrinterAPI;
  }
}
