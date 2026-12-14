import { runHiddenPowerShell } from './powershellRunner';

export interface RawSpoolerSendResult {
  bytesWritten: number;
  durationMs: number;
  log: string;
}

/**
 * Script PowerShell embebido con P/Invoke a winspool.drv (sin dependencias C++ / node-gyp).
 * Decodifica ESCPOS_B64 directamente a byte[] para preservar bytes nulos (0x00) sin corrupción.
 */
const RAW_SPOOLER_SCRIPT = `
$printerName = $env:TARGET_PRINTER
$b64 = $env:ESCPOS_B64
$docName = if ($env:DOC_NAME) { $env:DOC_NAME } else { "Totem Ticket ESC/POS" }

if ([string]::IsNullOrWhiteSpace($printerName)) {
  throw "No se especificó el nombre de la impresora de Windows."
}
if ([string]::IsNullOrWhiteSpace($b64)) {
  throw "Buffer ESC/POS vacío."
}

$bytes = [System.Convert]::FromBase64String($b64)

$csharpCode = @"
using System;
using System.Runtime.InteropServices;

public static class RawWinSpoolSender
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public class DOCINFOW
    {
        [MarshalAs(UnmanagedType.LPWStr)]
        public string pDocName;
        [MarshalAs(UnmanagedType.LPWStr)]
        public string pOutputFile;
        [MarshalAs(UnmanagedType.LPWStr)]
        public string pDataType;
    }

    [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern int StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOW di);

    [DllImport("winspool.drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);

    public static int SendBytes(string printerName, string docName, byte[] data)
    {
        IntPtr hPrinter = IntPtr.Zero;
        IntPtr unmanagedBytes = IntPtr.Zero;
        bool docStarted = false;
        bool pageStarted = false;

        try
        {
            if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero))
            {
                int err = Marshal.GetLastWin32Error();
                throw new InvalidOperationException("OpenPrinter falló para '" + printerName + "' (Win32 Error " + err + "). Verifica que la impresora exista y esté encendida.");
            }

            DOCINFOW di = new DOCINFOW();
            di.pDocName = docName;
            di.pOutputFile = null;
            di.pDataType = "RAW";

            if (StartDocPrinter(hPrinter, 1, di) == 0)
            {
                int err = Marshal.GetLastWin32Error();
                throw new InvalidOperationException("StartDocPrinter (RAW) falló (Win32 Error " + err + ").");
            }
            docStarted = true;

            if (!StartPagePrinter(hPrinter))
            {
                int err = Marshal.GetLastWin32Error();
                throw new InvalidOperationException("StartPagePrinter falló (Win32 Error " + err + ").");
            }
            pageStarted = true;

            unmanagedBytes = Marshal.AllocCoTaskMem(data.Length);
            Marshal.Copy(data, 0, unmanagedBytes, data.Length);

            int written = 0;
            if (!WritePrinter(hPrinter, unmanagedBytes, data.Length, out written))
            {
                int err = Marshal.GetLastWin32Error();
                throw new InvalidOperationException("WritePrinter falló (Win32 Error " + err + ").");
            }

            return written;
        }
        finally
        {
            if (unmanagedBytes != IntPtr.Zero) Marshal.FreeCoTaskMem(unmanagedBytes);
            if (pageStarted && hPrinter != IntPtr.Zero) EndPagePrinter(hPrinter);
            if (docStarted && hPrinter != IntPtr.Zero) EndDocPrinter(hPrinter);
            if (hPrinter != IntPtr.Zero) ClosePrinter(hPrinter);
        }
    }
}
"@

if (-not ("RawWinSpoolSender" -as [type])) {
  Add-Type -TypeDefinition $csharpCode -Language CSharp
}

$written = [RawWinSpoolSender]::SendBytes($printerName, $docName, $bytes)
Write-Output ("WRITTEN=" + $written)
`;

export async function sendRawToWindowsSpooler(
  printerName: string,
  base64Payload: string,
  docName = 'Totem Ticket ESC/POS',
): Promise<RawSpoolerSendResult> {
  const start = Date.now();
  const trimmedName = printerName.trim();
  if (!trimmedName) {
    throw new Error('Selecciona una impresora de Windows antes de imprimir.');
  }

  const { stdout } = await runHiddenPowerShell({
    script: RAW_SPOOLER_SCRIPT,
    env: {
      TARGET_PRINTER: trimmedName,
      ESCPOS_B64: base64Payload,
      DOC_NAME: docName,
    },
    timeoutMs: 15000,
  });

  const match = stdout.match(/WRITTEN=(\d+)/);
  const bytesWritten = match ? Number(match[1]) : Buffer.from(base64Payload, 'base64').length;
  const durationMs = Date.now() - start;

  return {
    bytesWritten,
    durationMs,
    log: `[Spooler RAW] Enviados ${bytesWritten} bytes a "${trimmedName}" vía winspool.drv en ${durationMs} ms.`,
  };
}
