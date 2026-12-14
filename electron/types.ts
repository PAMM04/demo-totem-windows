export type PrinterTransport = 'spooler' | 'serial';
export type BaudRate = 9600 | 19200 | 38400 | 115200;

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
  target: string; // Nombre de impresora Windows (spooler) o puerto COM (serial)
}

export interface PrintResult {
  ok: boolean;
  transport: PrinterTransport;
  target: string;
  bytesLength: number;
  durationMs: number;
  error?: string;
}
