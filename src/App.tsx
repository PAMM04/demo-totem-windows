import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Printer,
  Settings,
  Wrench,
} from 'lucide-react';
import {
  CATEGORIES,
  DEFAULT_PRINTER_CONFIG,
  type CategoryOption,
  type DiscoveryResult,
  type PrinterConfig,
  type PrintResult,
} from './types/printer';
import { TotemButtons } from './components/TotemButtons';
import { TicketOverlay, type TicketPrintState } from './components/TicketOverlay';
import { PrinterConfigModal } from './components/PrinterConfigModal';

const ANTI_REBOTE_MS = 2000;
const STORAGE_CONFIG_KEY = 'totem_demo_printer_config_v1';
const STORAGE_COUNTERS_KEY = 'totem_demo_counters_v1';

type CategoryCounters = Record<'R' | 'M' | 'C', number>;

interface EmittedTicketView {
  code: string;
  category: string;
  issuedAt: string;
  printState: TicketPrintState;
  targetLabel: string;
  errorMessage?: string;
  key: number;
}

function loadSavedConfig(): PrinterConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return DEFAULT_PRINTER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PrinterConfig>;
    return {
      ...DEFAULT_PRINTER_CONFIG,
      ...parsed,
      headerTitle:
        typeof parsed.headerTitle === 'string' && parsed.headerTitle.trim()
          ? parsed.headerTitle
          : DEFAULT_PRINTER_CONFIG.headerTitle,
    };
  } catch {
    return DEFAULT_PRINTER_CONFIG;
  }
}

function loadSavedCounters(): CategoryCounters {
  try {
    const raw = localStorage.getItem(STORAGE_COUNTERS_KEY);
    if (!raw) return { R: 0, M: 0, C: 0 };
    const parsed = JSON.parse(raw) as Partial<CategoryCounters>;
    return {
      R: Number.isFinite(parsed.R) ? Number(parsed.R) : 0,
      M: Number.isFinite(parsed.M) ? Number(parsed.M) : 0,
      C: Number.isFinite(parsed.C) ? Number(parsed.C) : 0,
    };
  } catch {
    return { R: 0, M: 0, C: 0 };
  }
}

function formatNow(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(
    d.getHours(),
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function timeStampTag(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `[${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}]`;
}

export default function App() {
  const [config, setConfig] = useState<PrinterConfig>(loadSavedConfig);
  const [counters, setCounters] = useState<CategoryCounters>(loadSavedCounters);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastTicket, setLastTicket] = useState<EmittedTicketView | null>(null);
  const [paperVisible, setPaperVisible] = useState(false);

  const [configOpen, setConfigOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [discovery, setDiscovery] = useState<DiscoveryResult | null>(null);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [lastPrintResult, setLastPrintResult] = useState<PrintResult | null>(null);
  const [logs, setLogs] = useState<string[]>([
    `${timeStampTag()} [Sistema] Demo Tótem USB iniciada (100% offline, ESC/POS RAW).`,
  ]);
  const [toastError, setToastError] = useState<string | null>(null);

  const unlockTimerRef = useRef<number | null>(null);
  const countersRef = useRef<CategoryCounters>(counters);
  countersRef.current = counters;

  const appendLogs = useCallback((entries: string[]) => {
    const tag = timeStampTag();
    setLogs((prev) => [
      ...entries.map((e) => `${tag} ${e}`),
      ...prev,
    ].slice(0, 150));
  }, []);

  // Persistir configuración en localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignorar si almacenamiento no está disponible
    }
  }, [config]);

  // Persistir contadores en localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COUNTERS_KEY, JSON.stringify(counters));
    } catch {
      // Ignorar si almacenamiento no está disponible
    }
  }, [counters]);

  const handleDiscoverPrinters = useCallback(async () => {
    if (!window.printerAPI) {
      appendLogs([
        '[USB Discovery] Ejecutando fuera de Electron: detección de hardware deshabilitada.',
      ]);
      return;
    }
    setIsDiscovering(true);
    try {
      const res = await window.printerAPI.listPrinters();
      setDiscovery(res);
      appendLogs(res.logs);

      // Auto-seleccionar si el usuario aún no eligió impresora o COM
      setConfig((prev) => {
        let next = prev;
        if (!prev.printerName && res.spoolerPrinters.length > 0) {
          const preferred =
            res.spoolerPrinters.find((p) => p.isLikelyThermal && !p.workOffline) ??
            res.spoolerPrinters.find((p) => !p.workOffline) ??
            res.spoolerPrinters[0];
          next = { ...next, printerName: preferred.name };
        }
        if (!prev.comPort && res.serialPorts.length > 0) {
          next = { ...next, comPort: res.serialPorts[0].port };
        }
        return next;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendLogs([`[USB Discovery] ERROR: ${msg}`]);
    } finally {
      setIsDiscovering(false);
    }
  }, [appendLogs]);

  // Detección inicial discreta al arrancar
  useEffect(() => {
    void handleDiscoverPrinters();
    return () => {
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
    };
  }, [handleDiscoverPrinters]);

  const handleToggleFullscreen = async () => {
    if (window.printerAPI) {
      const state = await window.printerAPI.toggleFullscreen();
      setIsFullscreen(state);
    }
  };

  const handleResetCounters = () => {
    const zeroed: CategoryCounters = { R: 0, M: 0, C: 0 };
    setCounters(zeroed);
    countersRef.current = zeroed;
    setPaperVisible(false);
    appendLogs(['[Contadores] Correlativos locales reiniciados a R-000, M-000, C-000.']);
  };

  const handlePrintTest = async () => {
    if (!window.printerAPI) {
      appendLogs(['[Prueba] ERROR: API de Electron no disponible en navegador externo.']);
      return;
    }
    setIsTesting(true);
    try {
      const result = await window.printerAPI.printTest(config);
      setLastPrintResult(result);
      appendLogs(result.logs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendLogs([`[Prueba] ERROR inesperado: ${msg}`]);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSelectCategory = async (cat: CategoryOption) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setToastError(null);

    const nextNum = (countersRef.current[cat.prefix] ?? 0) + 1;
    const updatedCounters: CategoryCounters = {
      ...countersRef.current,
      [cat.prefix]: nextNum,
    };
    countersRef.current = updatedCounters;
    setCounters(updatedCounters);

    const code = `${cat.prefix}-${String(nextNum).padStart(3, '0')}`;
    const issuedAt = formatNow();
    const key = Date.now();
    const initialTarget =
      config.mode === 'mock'
        ? 'Simulador Térmico (Offline)'
        : config.mode === 'spooler'
          ? config.printerName || 'Sin impresora seleccionada'
          : config.comPort
            ? `${config.comPort} (${config.baudRate} baud)`
            : 'Sin puerto COM seleccionado';

    setLastTicket({
      code,
      category: cat.name,
      issuedAt,
      printState: 'printing',
      targetLabel: initialTarget,
      key,
    });
    setPaperVisible(true);

    // Iniciar bloqueo anti-rebote de 2 segundos sin bloquear nunca el hilo UI
    const minUnlockAt = Date.now() + ANTI_REBOTE_MS;

    try {
      if (!window.printerAPI) {
        throw new Error('Puente IPC de Electron no disponible.');
      }

      const result = await window.printerAPI.printTicket({
        code,
        category: cat.name,
        config,
      });

      setLastPrintResult(result);
      appendLogs([
        `[Tótem] Turno emitido ${code} (${cat.name}).`,
        ...result.logs,
      ]);

      if (result.ok) {
        setLastTicket((prev) =>
          prev && prev.key === key
            ? {
                ...prev,
                printState: result.mode === 'mock' ? 'simulated' : 'printed',
                targetLabel: result.target,
              }
            : prev,
        );
      } else {
        const errMsg = result.error || 'Error desconocido de impresora.';
        setToastError(`Turno ${code} emitido, pero falló la impresión: ${errMsg}`);
        setLastTicket((prev) =>
          prev && prev.key === key
            ? {
                ...prev,
                printState: 'error',
                targetLabel: result.target,
                errorMessage: errMsg,
              }
            : prev,
        );
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setToastError(`Turno ${code} emitido, pero falló la impresión: ${errMsg}`);
      appendLogs([`[Tótem] ERROR al emitir/imprimir ${code}: ${errMsg}`]);
      setLastTicket((prev) =>
        prev && prev.key === key
          ? {
              ...prev,
              printState: 'error',
              errorMessage: errMsg,
            }
          : prev,
      );
    } finally {
      const remaining = Math.max(0, minUnlockAt - Date.now());
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
      unlockTimerRef.current = window.setTimeout(() => {
        setIsSubmitting(false);
      }, remaining);
    }
  };

  const modeBadgeLabel =
    config.mode === 'mock'
      ? `Simulador · ${config.paperWidth}mm`
      : config.mode === 'spooler'
        ? `${config.printerName || 'USB sin asignar'} · ${config.paperWidth}mm`
        : `${config.comPort || 'COM sin asignar'} · ${config.paperWidth}mm`;

  return (
    <main className="relative h-screen w-screen bg-[#F0F4F8] text-slate-800 antialiased flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden select-none">
      {/* Barra discreta superior derecha para diagnóstico USB y pantalla completa */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white border border-slate-200/90 shadow-sm text-xs font-semibold text-slate-700 transition-colors"
          title="Abrir configuración de impresora USB"
        >
          {config.mode === 'mock' ? (
            <MonitorPlay className="w-3.5 h-3.5 text-indigo-600" />
          ) : (
            <Printer className="w-3.5 h-3.5 text-emerald-600" />
          )}
          <span className="max-w-[220px] truncate">{modeBadgeLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleToggleFullscreen()}
          className="h-9 w-9 rounded-full bg-white/90 hover:bg-white border border-slate-200/90 shadow-sm flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors"
          title="Alternar pantalla completa (F11)"
          aria-label="Alternar pantalla completa"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          className="h-9 w-9 rounded-full bg-white/90 hover:bg-white border border-slate-200/90 shadow-sm flex items-center justify-center text-slate-600 hover:text-blue-600 transition-colors"
          title="Configuración y diagnóstico de impresora USB"
          aria-label="Configuración de impresora"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Aviso no bloqueante si ocurrió un error de impresión */}
      {toastError && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-lg w-[92vw] bg-amber-50 border border-amber-300 shadow-lg rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <p className="text-xs font-medium text-amber-950 truncate">
              {toastError}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setToastError(null);
                setConfigOpen(true);
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
            >
              Diagnóstico
            </button>
            <button
              type="button"
              onClick={() => setToastError(null)}
              className="text-xs font-bold text-amber-700 hover:text-amber-900 px-1"
              aria-label="Cerrar aviso"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Unidad Tótem responsiva fiel a referencia_web/TotemPage.tsx e image.png */}
      <div className="w-full max-w-[420px] sm:max-w-[440px] max-h-[92vh] flex flex-col items-center">
        {/* Muesca superior del kiosco */}
        <div className="w-20 h-3.5 rounded-t-lg bg-slate-200 border border-b-0 border-slate-300 flex items-center justify-center shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        </div>

        {/* Pantalla principal del Tótem */}
        <div className="w-full rounded-t-3xl bg-white p-3.5 border-2 border-slate-300 shadow-sm">
          <div className="relative w-full min-h-[470px] sm:min-h-[540px] max-h-[70vh] rounded-2xl overflow-hidden flex flex-col justify-between p-5 sm:p-7 border border-slate-200 bg-[#EFF6FF]">
            {/* Encabezado */}
            <div className="flex flex-col items-center text-center pt-2 space-y-3">
              <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center text-blue-600">
                <Wrench className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.2} />
              </div>

              <div className="space-y-1">
                <h1 className="text-slate-900 text-base sm:text-xl font-extrabold tracking-wide uppercase leading-snug">
                  SELECCIONE SU
                  <br />
                  MOTIVO DE VISITA
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Toque una opción para emitir su ticket
                </p>
              </div>
            </div>

            {/* 3 Botones grandes táctiles */}
            <div className="my-auto py-4">
              <TotemButtons
                categories={CATEGORIES}
                disabled={isSubmitting}
                onSelect={(c) => void handleSelectCategory(c)}
              />
            </div>

            {/* Pie del Tótem */}
            <div className="text-center pb-1">
              <span className="text-xs font-medium text-slate-500">
                Atención al Cliente
              </span>
            </div>

            {/* Overlay de confirmación visual (2 segundos anti-rebote) */}
            {isSubmitting && lastTicket && (
              <TicketOverlay
                key={lastTicket.key}
                code={lastTicket.code}
                category={lastTicket.category}
                issuedAt={lastTicket.issuedAt}
                printState={lastTicket.printState}
                targetLabel={lastTicket.targetLabel}
                errorMessage={lastTicket.errorMessage}
              />
            )}
          </div>
        </div>

        {/* Base inferior con ranura dispensadora animada */}
        <div className="w-full rounded-b-3xl bg-slate-100 border-x-2 border-b-2 border-slate-300 px-6 py-4 flex items-center justify-between gap-4 shadow-sm shrink-0">
          <div className="flex flex-col items-center gap-1.5">
            <div className="w-24 h-10 rounded-lg bg-slate-300 p-1.5 flex flex-col items-center justify-start relative overflow-visible">
              <div className="w-16 h-1 rounded-full bg-slate-500 mt-1" />
              {paperVisible && lastTicket && (
                <div
                  key={lastTicket.key}
                  className="mt-1 w-16 rounded-b-sm bg-white border border-slate-300 py-1 text-center shadow-sm anim-ticket-out"
                >
                  <div className="text-xs font-black text-slate-800 leading-none tabular-nums">
                    {lastTicket.code}
                  </div>
                </div>
              )}
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              Comprobante
            </span>
          </div>

          <div className="text-right">
            <div className="text-xs font-bold tracking-wider text-slate-700 uppercase">
              KIOSCO LOCAL
            </div>
            <div className="text-[11px] text-slate-500">Emisión inmediata</div>
          </div>
        </div>
      </div>

      {/* Modal de configuración y diagnóstico USB */}
      <PrinterConfigModal
        isOpen={configOpen}
        onClose={() => setConfigOpen(false)}
        config={config}
        onChangeConfig={setConfig}
        discovery={discovery}
        isDiscovering={isDiscovering}
        onDiscover={() => void handleDiscoverPrinters()}
        isTesting={isTesting}
        onPrintTest={() => void handlePrintTest()}
        lastResult={lastPrintResult}
        logs={logs}
        onClearLogs={() => setLogs([])}
        counters={counters}
        onResetCounters={handleResetCounters}
      />
    </main>
  );
}
