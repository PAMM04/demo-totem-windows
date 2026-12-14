import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  MonitorPlay,
  Printer,
  RefreshCw,
  RotateCcw,
  Scissors,
  Terminal,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import type {
  BaudRate,
  DiscoveryResult,
  OutputMode,
  PaperWidth,
  PrinterConfig,
  PrintResult,
  TextEncodingMode,
} from '../types/printer';
import { ThermalPreview } from './ThermalPreview';

interface PrinterConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: PrinterConfig;
  onChangeConfig: (next: PrinterConfig) => void;
  discovery: DiscoveryResult | null;
  isDiscovering: boolean;
  onDiscover: () => void;
  isTesting: boolean;
  onPrintTest: () => void;
  lastResult: PrintResult | null;
  logs: string[];
  onClearLogs: () => void;
  counters: Record<'R' | 'M' | 'C', number>;
  onResetCounters: () => void;
}

const BAUD_RATES: BaudRate[] = [9600, 19200, 38400, 115200];

export function PrinterConfigModal({
  isOpen,
  onClose,
  config,
  onChangeConfig,
  discovery,
  isDiscovering,
  onDiscover,
  isTesting,
  onPrintTest,
  lastResult,
  logs,
  onClearLogs,
  counters,
  onResetCounters,
}: PrinterConfigModalProps) {
  const [rightTab, setRightTab] = useState<'preview' | 'hex' | 'logs'>('preview');
  const [showPnpDetails, setShowPnpDetails] = useState(false);

  if (!isOpen) return null;

  const update = <K extends keyof PrinterConfig>(
    key: K,
    value: PrinterConfig[K],
  ) => {
    onChangeConfig({ ...config, [key]: value });
  };

  const spoolerPrinters = discovery?.spoolerPrinters ?? [];
  const serialPorts = discovery?.serialPorts ?? [];
  const usbPnpDevices = discovery?.usbPnpDevices ?? [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Configuración y diagnóstico de impresora térmica USB"
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Usb className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                Configuración y Diagnóstico — Impresión Térmica USB (ESC/POS)
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Envío directo RAW sin window.print() · 100% Offline
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
            title="Cerrar configuración"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body 2 columnas */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Columna izquierda: Configuración */}
          <div className="lg:col-span-6 p-4 sm:p-5 space-y-4 lg:overflow-y-auto border-b lg:border-b-0 lg:border-r border-slate-200">
            {/* Modo de salida */}
            <section className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                1. Modo de salida
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'spooler',
                      label: 'USB Windows',
                      sub: 'Spooler RAW',
                      icon: Printer,
                    },
                    {
                      id: 'serial',
                      label: 'Puerto COM',
                      sub: 'USB-Serial',
                      icon: Cpu,
                    },
                    {
                      id: 'mock',
                      label: 'Simulador',
                      sub: 'Sin impresora',
                      icon: MonitorPlay,
                    },
                  ] as Array<{
                    id: OutputMode;
                    label: string;
                    sub: string;
                    icon: typeof Printer;
                  }>
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = config.mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update('mode', opt.id)}
                      className={[
                        'flex flex-col items-center text-center p-2.5 rounded-xl border text-xs transition-all',
                        active
                          ? 'bg-blue-50 border-blue-600 text-blue-800 shadow-sm ring-1 ring-blue-600/30'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50',
                      ].join(' ')}
                    >
                      <Icon className="w-4 h-4 mb-1" />
                      <span className="font-bold leading-tight">{opt.label}</span>
                      <span className="text-[10px] opacity-75 mt-0.5">
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Detección USB en vivo */}
            <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  2. Detección de dispositivos
                </span>
                <button
                  type="button"
                  onClick={onDiscover}
                  disabled={isDiscovering}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isDiscovering ? 'Detectando...' : 'Detectar impresoras USB'}
                  </span>
                </button>
              </div>

              {config.mode === 'spooler' && (
                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Impresora instalada en Windows ({spoolerPrinters.length})
                  </label>
                  <select
                    value={config.printerName}
                    onChange={(e) => update('printerName', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- Selecciona una impresora --</option>
                    {spoolerPrinters.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.isLikelyThermal ? '★ ' : ''}
                        {p.name} [{p.portName || 'sin puerto'}] — {p.statusText}
                      </option>
                    ))}
                  </select>

                  {spoolerPrinters.length > 0 && (
                    <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                      {spoolerPrinters.map((p) => {
                        const selected = config.printerName === p.name;
                        return (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => update('printerName', p.name)}
                            className={[
                              'w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 transition-colors',
                              selected
                                ? 'bg-blue-50 border-blue-500 text-blue-900'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100',
                            ].join(' ')}
                          >
                            <div className="min-w-0">
                              <div className="font-bold truncate">{p.name}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                Puerto: {p.portName || 'N/A'} · Driver:{' '}
                                {p.driverName || 'N/A'}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {p.isLikelyThermal && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  USB/Térmica
                                </span>
                              )}
                              {p.workOffline && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  Offline
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {config.mode === 'serial' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Puerto COM ({serialPorts.length} detectados)
                    </label>
                    <select
                      value={config.comPort}
                      onChange={(e) => update('comPort', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Selecciona COM --</option>
                      {serialPorts.map((s) => (
                        <option key={s.port} value={s.port}>
                          {s.port} — {s.description}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Velocidad (Baud Rate)
                    </label>
                    <select
                      value={config.baudRate}
                      onChange={(e) =>
                        update('baudRate', Number(e.target.value) as BaudRate)
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {BAUD_RATES.map((rate) => (
                        <option key={rate} value={rate}>
                          {rate} bps {rate === 9600 ? '(Por defecto)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {config.mode === 'mock' && (
                <p className="text-[11px] text-slate-600 bg-white rounded-lg border border-slate-200 p-2.5 leading-relaxed">
                  El <strong>Simulador</strong> genera exactamente el mismo buffer
                  binario ESC/POS que se envía a la impresora física, permitiendo
                  validar formato, ancho (58/80 mm) y comandos sin hardware conectado.
                </p>
              )}

              {/* Diagnóstico Hardware USB (Get-PnpDevice) */}
              <div className="pt-1 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setShowPnpDetails((v) => !v)}
                  className="text-[11px] font-semibold text-blue-700 hover:text-blue-800 flex items-center gap-1"
                >
                  <span>
                    {showPnpDetails ? '▾' : '▸'} Hardware USB clase impresora (PnP):{' '}
                    {usbPnpDevices.length} dispositivo(s)
                  </span>
                </button>
                {showPnpDetails && (
                  <div className="mt-1.5 rounded-lg bg-white border border-slate-200 p-2 max-h-28 overflow-y-auto">
                    {usbPnpDevices.length === 0 ? (
                      <p className="text-[11px] text-slate-500">
                        No se detectaron dispositivos USB de clase impresora (o sin
                        permisos PnP en esta sesión). Conecta la impresora USB y
                        presiona &quot;Detectar impresoras USB&quot;.
                      </p>
                    ) : (
                      <ul className="space-y-1">
                        {usbPnpDevices.map((d, idx) => (
                          <li
                            key={`${d.instanceId}-${idx}`}
                            className="text-[10px] border-b last:border-b-0 border-slate-100 pb-1 last:pb-0"
                          >
                            <div className="font-bold text-slate-800">
                              {d.friendlyName}{' '}
                              <span className="font-normal text-slate-500">
                                ({d.deviceClass} · {d.status})
                              </span>
                            </div>
                            <div className="font-mono text-slate-500 truncate">
                              {d.instanceId}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Formato ESC/POS */}
            <section className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                3. Formato de papel y comandos ESC/POS
              </label>

              {/* Encabezado editable */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Encabezado del ticket (persistido localmente)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={config.headerTitle}
                  onChange={(e) => update('headerTitle', e.target.value)}
                  placeholder="TURNERO FERRETERIA"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {/* Ancho de papel */}
                <div>
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Ancho del rollo
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([80, 58] as PaperWidth[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => update('paperWidth', w)}
                        className={[
                          'py-1.5 px-2 rounded-lg border text-xs font-bold transition-colors',
                          config.paperWidth === w
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50',
                        ].join(' ')}
                      >
                        {w}mm
                        <span className="block text-[10px] font-normal opacity-85">
                          {w === 80 ? '48 cols' : '32 cols'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Codificación */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Codificación texto
                  </label>
                  <select
                    value={config.encoding}
                    onChange={(e) =>
                      update('encoding', e.target.value as TextEncodingMode)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="ascii">ASCII seguro (sin tildes)</option>
                    <option value="cp850">CP850 (ESC t 2 · Español)</option>
                    <option value="cp1252">CP1252 (ESC t 16 · Latin-1)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 items-center">
                {/* Corte automático */}
                <button
                  type="button"
                  onClick={() => update('autoCut', !config.autoCut)}
                  className={[
                    'flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-semibold transition-colors',
                    config.autoCut
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                      : 'bg-white border-slate-300 text-slate-600',
                  ].join(' ')}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5" />
                    Corte auto (GS V)
                  </span>
                  <span className="text-[10px] font-extrabold uppercase">
                    {config.autoCut ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* Feed lines */}
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <span className="text-xs font-semibold text-slate-700">
                    Avance (feed)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        update('feedLines', Math.max(0, config.feedLines - 1))
                      }
                      className="h-6 w-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                    >
                      -
                    </button>
                    <span className="w-5 text-center text-xs font-mono font-bold">
                      {config.feedLines}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        update('feedLines', Math.min(10, config.feedLines + 1))
                      }
                      className="h-6 w-6 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Contadores locales + Botón de prueba */}
            <section className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <div className="text-[11px] text-slate-600">
                  <span className="font-bold text-slate-800">Correlativos: </span>
                  <span className="font-mono">
                    R-{String(counters.R).padStart(3, '0')} · M-
                    {String(counters.M).padStart(3, '0')} · C-
                    {String(counters.C).padStart(3, '0')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onResetCounters}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reiniciar</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onPrintTest}
                disabled={isTesting}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {isTesting
                    ? 'Enviando Ticket de Prueba...'
                    : 'Imprimir Ticket de Prueba (Diagnóstico)'}
                </span>
              </button>
            </section>
          </div>

          {/* Columna derecha: Vista Previa Térmica + Hex + Logs */}
          <div className="lg:col-span-6 p-4 sm:p-5 flex flex-col min-h-[340px] lg:min-h-0 bg-slate-50/40">
            {/* Banner último resultado */}
            {lastResult && (
              <div
                className={[
                  'mb-3 rounded-xl border px-3 py-2 text-xs flex items-start gap-2 shrink-0',
                  lastResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900',
                ].join(' ')}
              >
                {lastResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold">
                    {lastResult.ok
                      ? `Último envío OK (${lastResult.target})`
                      : `Error al imprimir en ${lastResult.target}`}
                  </div>
                  {lastResult.error && (
                    <div className="text-[11px] mt-0.5 break-words opacity-90">
                      {lastResult.error}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Selector Vista Previa / Hex / Logs */}
            <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRightTab('preview')}
                  className={[
                    'px-2.5 py-1 rounded-lg text-xs font-bold transition-colors',
                    rightTab !== 'logs'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200/80 text-slate-700 hover:bg-slate-200',
                  ].join(' ')}
                >
                  Simulador / Bytes
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('logs')}
                  className={[
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors',
                    rightTab === 'logs'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200/80 text-slate-700 hover:bg-slate-200',
                  ].join(' ')}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Logs ({logs.length})</span>
                </button>
              </div>

              {rightTab === 'logs' && logs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Limpiar</span>
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
              {rightTab === 'logs' ? (
                <div className="flex-1 overflow-auto rounded-xl bg-slate-950 border border-slate-800 p-3 font-mono text-[11px] text-slate-200 space-y-1.5">
                  {logs.length === 0 ? (
                    <p className="text-slate-500">Sin eventos registrados.</p>
                  ) : (
                    logs.map((entry, idx) => (
                      <div
                        key={idx}
                        className={
                          entry.includes('ERROR')
                            ? 'text-rose-400 break-words'
                            : entry.includes('[Spooler') ||
                                entry.includes('[Serial')
                              ? 'text-emerald-400 break-words'
                              : 'text-slate-300 break-words'
                        }
                      >
                        {entry}
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <ThermalPreview
                  lastResult={lastResult}
                  paperWidth={config.paperWidth}
                  activeTab={rightTab}
                  onTabChange={(t) => setRightTab(t)}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
