import type {
  DetectedSerialPort,
  DetectedSpoolerPrinter,
  DetectedUsbPnpDevice,
  DiscoveryResult,
} from '../types';
import { runHiddenPowerShell } from './powershellRunner';

const THERMAL_NAME_REGEX =
  /(pos|thermal|t[eé]rmica|xp-|xprinter|epson|tm-|bixolon|3nstar|bematech|generic|receipt|ticket|58mm|80mm|zj-|rongta|star\s?tsp|citizen|gprinter|sewoo)/i;
const USB_OR_COM_PORT_REGEX = /^(USB|DOT4|COM)\d*/i;

const PRINTER_STATUS_MAP: Record<number, string> = {
  1: 'Otro estado',
  2: 'Desconocido',
  3: 'Lista (En espera)',
  4: 'Imprimiendo',
  5: 'Calentando',
  6: 'Detenida',
  7: 'Sin conexión',
};

interface RawDiscoveryPayload {
  printers?: Array<{
    Name?: string;
    PortName?: string;
    DriverName?: string;
    PrinterStatus?: number;
    WorkOffline?: boolean;
    Default?: boolean;
  }>;
  serialPorts?: Array<{
    Port?: string;
    Description?: string;
  }>;
  pnpDevices?: Array<{
    FriendlyName?: string;
    InstanceId?: string;
    Class?: string;
    Status?: string;
    Manufacturer?: string;
  }>;
}

const DISCOVERY_SCRIPT = `
$result = [ordered]@{
  printers = @()
  serialPorts = @()
  pnpDevices = @()
}

# 1. Impresoras instaladas en el Spooler de Windows (CIM -> WMI -> Fallback .NET/Registro)
try {
  $printersRaw = Get-CimInstance -ClassName Win32_Printer -ErrorAction Stop |
    Select-Object Name, PortName, DriverName, PrinterStatus, WorkOffline, Default
  if ($printersRaw) {
    $result.printers = @($printersRaw)
  }
} catch {
  try {
    $printersRaw = Get-WmiObject -Class Win32_Printer -ErrorAction Stop |
      Select-Object Name, PortName, DriverName, PrinterStatus, WorkOffline, Default
    if ($printersRaw) {
      $result.printers = @($printersRaw)
    }
  } catch {
    try {
      Add-Type -AssemblyName System.Drawing -ErrorAction Stop
      $defSettings = New-Object System.Drawing.Printing.PrinterSettings
      $defaultName = $defSettings.PrinterName
      $fallbackList = @()
      foreach ($pName in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
        $port = ''
        $driver = ''
        try {
          $regPath = "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Print\\Printers\\$pName"
          if (Test-Path $regPath) {
            $regItem = Get-ItemProperty -Path $regPath -ErrorAction SilentlyContinue
            if ($regItem.Port) { $port = [string]$regItem.Port }
            if ($regItem.'Printer Driver') { $driver = [string]$regItem.'Printer Driver' }
          }
        } catch {}
        $fallbackList += [ordered]@{
          Name = [string]$pName
          PortName = $port
          DriverName = $driver
          PrinterStatus = 3
          WorkOffline = $false
          Default = ($pName -eq $defaultName)
        }
      }
      $result.printers = @($fallbackList)
    } catch {
      $result.printers = @()
    }
  }
}

# 2. Puertos serie COM disponibles (virtuales USB-COM y nativos)
try {
  $portNames = @([System.IO.Ports.SerialPort]::GetPortNames() | Sort-Object -Unique)
  $pnpCom = @()
  try {
    $pnpCom = @(Get-CimInstance -ClassName Win32_PnPEntity -Filter "Name LIKE '%(COM%'" -ErrorAction SilentlyContinue)
  } catch {}

  $serialList = @()
  foreach ($p in $portNames) {
    $desc = "Puerto Serie $p"
    $match = $pnpCom | Where-Object { $_.Name -match "\\($p\\)" } | Select-Object -First 1
    if ($match -and $match.Name) {
      $desc = $match.Name
    }
    $serialList += [ordered]@{
      Port = $p
      Description = $desc
    }
  }
  $result.serialPorts = @($serialList)
} catch {
  $result.serialPorts = @()
}

# 3. Diagnóstico de hardware USB clase Impresora / Puertos (Get-PnpDevice)
try {
  $pnpList = @()
  if (Get-Command Get-PnpDevice -ErrorAction SilentlyContinue) {
    $rawPnp = @(Get-PnpDevice -ErrorAction SilentlyContinue | Where-Object {
      $_.Present -eq $true -and (
        $_.Class -in @('Printer', 'USBPrint', 'PrintQueue') -or
        $_.InstanceId -like 'USBPRINT*' -or
        ($_.Class -eq 'Ports' -and $_.InstanceId -like 'USB*') -or
        ($_.FriendlyName -match 'USB Printing|POS|Thermal|Receipt|Xprinter|Epson|Bixolon|3nStar|Bematech')
      )
    } | Select-Object -First 30 FriendlyName, InstanceId, Class, Status, Manufacturer)

    foreach ($d in $rawPnp) {
      $pnpList += [ordered]@{
        FriendlyName = if ($d.FriendlyName) { [string]$d.FriendlyName } else { 'Dispositivo USB sin nombre' }
        InstanceId = [string]$d.InstanceId
        Class = [string]$d.Class
        Status = [string]$d.Status
        Manufacturer = [string]$d.Manufacturer
      }
    }
  } else {
    $rawWmi = @(Get-CimInstance -ClassName Win32_PnPEntity -ErrorAction SilentlyContinue | Where-Object {
      $_.PNPClass -in @('Printer', 'USBPrint', 'PrintQueue') -or
      $_.DeviceID -like 'USBPRINT*' -or
      ($_.Name -match 'USB Printing|POS|Thermal|Receipt')
    } | Select-Object -First 30 Name, DeviceID, PNPClass, Status, Manufacturer)

    foreach ($d in $rawWmi) {
      $pnpList += [ordered]@{
        FriendlyName = if ($d.Name) { [string]$d.Name } else { 'Dispositivo USB sin nombre' }
        InstanceId = [string]$d.DeviceID
        Class = [string]$d.PNPClass
        Status = [string]$d.Status
        Manufacturer = [string]$d.Manufacturer
      }
    }
  }
  $result.pnpDevices = @($pnpList)
} catch {
  $result.pnpDevices = @()
}

$result | ConvertTo-Json -Depth 4 -Compress
`;

export async function discoverWindowsPrinters(): Promise<DiscoveryResult> {
  const logs: string[] = [];
  const start = Date.now();
  logs.push('[USB Discovery] Escaneando Spooler Windows, puertos COM y hardware USB (PnP)...');

  try {
    const { stdout } = await runHiddenPowerShell({
      script: DISCOVERY_SCRIPT,
      timeoutMs: 15000,
    });

    const trimmed = stdout.trim();
    const jsonStart = trimmed.indexOf('{');
    const jsonText = jsonStart >= 0 ? trimmed.slice(jsonStart) : '{}';
    const parsed = JSON.parse(jsonText) as RawDiscoveryPayload;

    const spoolerPrinters: DetectedSpoolerPrinter[] = (parsed.printers ?? [])
      .filter((p) => Boolean(p?.Name))
      .map((p) => {
        const name = String(p.Name ?? '');
        const portName = String(p.PortName ?? '');
        const driverName = String(p.DriverName ?? '');
        const statusCode = Number(p.PrinterStatus ?? 2);
        const workOffline = Boolean(p.WorkOffline);
        const isUsbOrSerialPort = USB_OR_COM_PORT_REGEX.test(portName);
        const isLikelyThermal =
          isUsbOrSerialPort ||
          THERMAL_NAME_REGEX.test(name) ||
          THERMAL_NAME_REGEX.test(driverName);

        const statusText = workOffline
          ? 'Sin conexión (WorkOffline)'
          : PRINTER_STATUS_MAP[statusCode] ?? `Estado ${statusCode}`;

        return {
          name,
          portName,
          driverName,
          statusCode,
          statusText,
          isDefault: Boolean(p.Default),
          workOffline,
          isLikelyThermal,
          isUsbOrSerialPort,
        };
      })
      .sort((a, b) => {
        // Priorizar térmicas/USB activas arriba
        const score = (x: DetectedSpoolerPrinter) =>
          (x.isLikelyThermal ? 4 : 0) +
          (x.isUsbOrSerialPort ? 2 : 0) +
          (x.workOffline ? -1 : 1) +
          (x.isDefault ? 0.5 : 0);
        return score(b) - score(a);
      });

    const serialPorts: DetectedSerialPort[] = (parsed.serialPorts ?? [])
      .filter((s) => Boolean(s?.Port))
      .map((s) => ({
        port: String(s.Port),
        description: String(s.Description ?? s.Port),
      }));

    const usbPnpDevices: DetectedUsbPnpDevice[] = (parsed.pnpDevices ?? []).map(
      (d) => ({
        friendlyName: String(d.FriendlyName ?? 'Dispositivo USB'),
        instanceId: String(d.InstanceId ?? ''),
        deviceClass: String(d.Class ?? ''),
        status: String(d.Status ?? 'Unknown'),
        manufacturer: String(d.Manufacturer ?? ''),
      }),
    );

    const elapsed = Date.now() - start;
    logs.push(
      `[USB Discovery] Completado en ${elapsed} ms: ${spoolerPrinters.length} impresora(s) Spooler, ${serialPorts.length} puerto(s) COM, ${usbPnpDevices.length} dispositivo(s) PnP.`,
    );

    return {
      spoolerPrinters,
      serialPorts,
      usbPnpDevices,
      detectedAt: new Date().toISOString(),
      logs,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logs.push(`[USB Discovery] Error durante detección: ${message}`);
    return {
      spoolerPrinters: [],
      serialPorts: [],
      usbPnpDevices: [],
      detectedAt: new Date().toISOString(),
      logs,
    };
  }
}
