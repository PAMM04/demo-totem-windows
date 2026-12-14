import type { BaudRate } from '../types';
import { runHiddenPowerShell } from './powershellRunner';

export interface SerialSendResult {
  bytesWritten: number;
  durationMs: number;
  log: string;
}

/**
 * Envío RAW de bytes ESC/POS a un puerto serie virtual USB-COM usando .NET
 * (System.IO.Ports.SerialPort) vía PowerShell oculto (windowsHide: true).
 * Decodifica ESCPOS_B64 directamente a byte[] evitando cualquier corrupción de 0x00.
 */
const SERIAL_SEND_SCRIPT = `
$portName = $env:COM_PORT
$baudRate = [int]$env:BAUD_RATE
$b64 = $env:ESCPOS_B64

if ([string]::IsNullOrWhiteSpace($portName)) {
  throw "No se especificó el puerto COM."
}
if ([string]::IsNullOrWhiteSpace($b64)) {
  throw "Buffer ESC/POS vacío."
}

$bytes = [System.Convert]::FromBase64String($b64)
$port = New-Object System.IO.Ports.SerialPort($portName, $baudRate, [System.IO.Ports.Parity]::None, 8, [System.IO.Ports.StopBits]::One)
$port.WriteTimeout = 5000
$port.ReadTimeout = 2000
$port.DtrEnable = $true
$port.RtsEnable = $true

try {
  $port.Open()
  $port.Write($bytes, 0, $bytes.Length)
  $port.BaseStream.Flush()
  Start-Sleep -Milliseconds 150
  Write-Output ("WRITTEN=" + $bytes.Length)
} finally {
  if ($port -and $port.IsOpen) {
    $port.Close()
  }
  if ($port) {
    $port.Dispose()
  }
}
`;

export async function sendRawToSerialPort(
  comPort: string,
  baudRate: BaudRate,
  base64Payload: string,
): Promise<SerialSendResult> {
  const start = Date.now();
  const trimmedPort = comPort.trim().toUpperCase();
  if (!trimmedPort) {
    throw new Error('Selecciona un puerto COM válido antes de imprimir.');
  }

  const { stdout } = await runHiddenPowerShell({
    script: SERIAL_SEND_SCRIPT,
    env: {
      COM_PORT: trimmedPort,
      BAUD_RATE: String(baudRate || 9600),
      ESCPOS_B64: base64Payload,
    },
    timeoutMs: 12000,
  });

  const match = stdout.match(/WRITTEN=(\d+)/);
  const bytesWritten = match ? Number(match[1]) : Buffer.from(base64Payload, 'base64').length;
  const durationMs = Date.now() - start;

  return {
    bytesWritten,
    durationMs,
    log: `[Serial COM] Enviados ${bytesWritten} bytes a ${trimmedPort} (${baudRate} baud) en ${durationMs} ms.`,
  };
}
