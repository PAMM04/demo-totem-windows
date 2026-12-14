import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORIES,
  type CategoryOption,
  type DiscoveryResult,
  type PrinterTransport,
} from './types/printer';

const ANTI_REBOTE_MS = 2000;
const STORAGE_COUNTERS_KEY = 'totem_demo_counters_v1';
const STORAGE_SELECTED_KEY = 'totem_demo_selected_printer_v1';

type CategoryCounters = Record<'R' | 'M' | 'C', number>;

interface PrinterOption {
  value: string; // "spooler::<name>" | "serial::<port>"
  transport: PrinterTransport;
  target: string;
  displayName: string;
  optionLabel: string;
}

interface FeedbackMessage {
  kind: 'info' | 'success' | 'warning' | 'error';
  code?: string;
  category?: string;
  text: string;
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

function loadSavedSelection(): string {
  try {
    return localStorage.getItem(STORAGE_SELECTED_KEY) ?? '';
  } catch {
    return '';
  }
}

export default function App() {
  const [discovery, setDiscovery] = useState<DiscoveryResult | null>(null);
  const [selectedValue, setSelectedValue] = useState<string>(loadSavedSelection);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(true);

  const [counters, setCounters] = useState<CategoryCounters>(loadSavedCounters);
  const [isLocked, setIsLocked] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const countersRef = useRef<CategoryCounters>(counters);
  countersRef.current = counters;
  const unlockTimerRef = useRef<number | null>(null);

  const printerOptions = useMemo<PrinterOption[]>(() => {
    const items: PrinterOption[] = [];

    for (const p of discovery?.spoolerPrinters ?? []) {
      const offlineTag = p.workOffline ? ' [Sin conexión]' : '';
      const thermalStar = p.isLikelyThermal ? '★ ' : '';
      items.push({
        value: `spooler::${p.name}`,
        transport: 'spooler',
        target: p.name,
        displayName: p.name,
        optionLabel: `${thermalStar}${p.name} (USB/Windows)${offlineTag}`,
      });
    }

    for (const s of discovery?.serialPorts ?? []) {
      items.push({
        value: `serial::${s.port}`,
        transport: 'serial',
        target: s.port,
        displayName: s.port,
        optionLabel: `${s.description} (COM)`,
      });
    }

    return items;
  }, [discovery]);

  const selectedPrinter = useMemo(
    () => printerOptions.find((opt) => opt.value === selectedValue) ?? null,
    [printerOptions, selectedValue],
  );

  // Persistir contadores y selección
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COUNTERS_KEY, JSON.stringify(counters));
    } catch {
      // Ignorar si almacenamiento no está disponible
    }
  }, [counters]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SELECTED_KEY, selectedValue);
    } catch {
      // Ignorar
    }
  }, [selectedValue]);

  const handleDetectPrinters = useCallback(async () => {
    if (!window.printerAPI) {
      setFeedback({
        kind: 'error',
        text: 'Puente de impresión Electron no disponible.',
      });
      return;
    }

    setIsDetecting(true);
    try {
      const res = await window.printerAPI.listPrinters();
      setDiscovery(res);

      setSelectedValue((current) => {
        const allValues = new Set<string>([
          ...res.spoolerPrinters.map((p) => `spooler::${p.name}`),
          ...res.serialPorts.map((s) => `serial::${s.port}`),
        ]);
        if (current && allValues.has(current)) return current;

        // Autoseleccionar solo si detecta una impresora térmica/USB activa
        const thermal = res.spoolerPrinters.find(
          (p) => p.isLikelyThermal && !p.workOffline,
        );
        return thermal ? `spooler::${thermal.name}` : '';
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? `Error al detectar impresoras: ${err.message}`
            : 'Error al detectar impresoras.',
      });
    } finally {
      setIsDetecting(false);
    }
  }, []);

  // Detección inicial y sincronización de estado fullscreen
  useEffect(() => {
    void handleDetectPrinters();

    let unsubscribe: (() => void) | undefined;
    if (window.printerAPI) {
      void window.printerAPI.getFullscreen().then(setIsFullscreen);
      unsubscribe = window.printerAPI.onFullscreenChange(setIsFullscreen);
    }

    return () => {
      unsubscribe?.();
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
    };
  }, [handleDetectPrinters]);

  const handleResetCounters = () => {
    const zeroed: CategoryCounters = { R: 0, M: 0, C: 0 };
    countersRef.current = zeroed;
    setCounters(zeroed);
    setFeedback({
      kind: 'info',
      text: 'Contadores reiniciados a 000 (R, M, C).',
    });
  };

  const handleToggleFullscreen = async () => {
    if (window.printerAPI) {
      const next = await window.printerAPI.toggleFullscreen();
      setIsFullscreen(next);
    }
  };

  const handleCloseApp = async () => {
    if (window.printerAPI) {
      await window.printerAPI.closeApp();
    }
  };

  const handleSelectCategory = async (cat: CategoryOption) => {
    if (isLocked) return;

    if (!selectedPrinter) {
      setFeedback({
        kind: 'warning',
        text: 'Seleccione una impresora en la barra superior antes de emitir un ticket.',
      });
      return;
    }

    if (!window.printerAPI) {
      setFeedback({
        kind: 'error',
        text: 'No se pudo acceder al módulo de impresión de Electron.',
      });
      return;
    }

    setIsLocked(true);

    const nextNum = (countersRef.current[cat.prefix] ?? 0) + 1;
    const updated: CategoryCounters = {
      ...countersRef.current,
      [cat.prefix]: nextNum,
    };
    countersRef.current = updated;
    setCounters(updated);

    const code = `${cat.prefix}-${String(nextNum).padStart(3, '0')}`;
    const unlockAt = Date.now() + ANTI_REBOTE_MS;

    setFeedback({
      kind: 'info',
      code,
      category: cat.label,
      text: `Enviando ticket a ${selectedPrinter.displayName}...`,
    });

    try {
      const result = await window.printerAPI.printTicket({
        code,
        category: cat.label,
        transport: selectedPrinter.transport,
        target: selectedPrinter.target,
      });

      if (result.ok) {
        setFeedback({
          kind: 'success',
          code,
          category: cat.label,
          text: 'Ticket impreso correctamente',
        });
      } else {
        setFeedback({
          kind: 'error',
          code,
          category: cat.label,
          text: result.error || 'Error desconocido al imprimir el ticket.',
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        code,
        category: cat.label,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      const remaining = Math.max(0, unlockAt - Date.now());
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
      unlockTimerRef.current = window.setTimeout(() => {
        setIsLocked(false);
      }, remaining);
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F5F7FA] text-slate-900 select-none">
      {/* 1. Barra superior compacta */}
      <header className="shrink-0 w-full bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => void handleDetectPrinters()}
            disabled={isDetecting}
            className="px-3 py-1.5 rounded-md border border-blue-600 bg-white text-blue-700 hover:bg-blue-50 disabled:opacity-50 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
          >
            {isDetecting ? 'Detectando...' : 'Detectar impresoras'}
          </button>

          <select
            aria-label="Seleccionar impresora"
            value={selectedValue}
            onChange={(e) => {
              setSelectedValue(e.target.value);
              setFeedback(null);
            }}
            className="min-w-[200px] max-w-full sm:max-w-[340px] flex-1 sm:flex-initial px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm focus:outline-none focus:border-blue-600"
          >
            <option value="">-- Seleccionar impresora --</option>
            {printerOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.optionLabel}
              </option>
            ))}
          </select>

          <span
            className={[
              'text-xs sm:text-sm font-semibold truncate max-w-[260px]',
              selectedPrinter ? 'text-emerald-700' : 'text-red-600',
            ].join(' ')}
            title={
              selectedPrinter
                ? `Conectada: ${selectedPrinter.displayName}`
                : 'Sin impresora seleccionada'
            }
          >
            {selectedPrinter
              ? `Conectada: ${selectedPrinter.displayName}`
              : 'Sin impresora seleccionada'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleResetCounters}
            disabled={isLocked}
            className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50 text-xs font-medium whitespace-nowrap transition-colors"
          >
            Reiniciar contadores
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 text-xs font-medium whitespace-nowrap transition-colors"
            title="Alternar pantalla completa (F11 / Esc)"
          >
            {isFullscreen ? 'Salir pantalla completa' : 'Pantalla completa'}
          </button>

          <button
            type="button"
            onClick={() => void handleCloseApp()}
            className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-300 text-xs font-medium whitespace-nowrap transition-colors"
            title="Cerrar aplicación"
          >
            Cerrar
          </button>
        </div>
      </header>

      {/* 2. Área principal — Evento 1 (Emisión de Tickets) */}
      <main className="flex-1 min-h-0 w-full flex flex-col items-center justify-between px-4 sm:px-8 py-[clamp(1rem,3vh,2.5rem)] gap-[clamp(0.75rem,2.5vh,2rem)]">
        {/* Título */}
        <div className="shrink-0 text-center">
          <h1
            className="font-bold text-slate-900 tracking-tight leading-tight"
            style={{ fontSize: 'clamp(1.25rem, 2.8vw, 2.25rem)' }}
          >
            Demo Tótem - Emisión de Tickets
          </h1>
          <p
            className="text-slate-500 mt-1"
            style={{ fontSize: 'clamp(0.8rem, 1.3vw, 1rem)' }}
          >
            Toque una categoría para imprimir un turno ESC/POS
          </p>
        </div>

        {/* 3 Botones de categoría adaptables */}
        <div className="flex-1 min-h-0 w-full flex items-center justify-center">
          <div className="totem-grid">
            {CATEGORIES.map((cat) => {
              const nextCode = `${cat.prefix}-${String(
                (counters[cat.prefix] ?? 0) + 1,
              ).padStart(3, '0')}`;

              return (
                <button
                  key={cat.prefix}
                  type="button"
                  disabled={isLocked}
                  onClick={() => void handleSelectCategory(cat)}
                  className={[
                    'w-full h-full rounded-xl border-2 px-4 py-3',
                    'flex flex-col items-center justify-center text-center gap-1.5',
                    'transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                    isLocked
                      ? 'bg-slate-200 border-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-blue-600 border-blue-700 text-white hover:bg-blue-700 active:bg-blue-800 cursor-pointer',
                  ].join(' ')}
                >
                  <span
                    className="font-bold uppercase tracking-wide leading-tight"
                    style={{ fontSize: 'clamp(1.15rem, 2.6vw, 2rem)' }}
                  >
                    {cat.label}
                  </span>
                  <span
                    className={
                      isLocked
                        ? 'font-mono text-slate-500'
                        : 'font-mono text-blue-100'
                    }
                    style={{ fontSize: 'clamp(0.85rem, 1.4vw, 1.1rem)' }}
                  >
                    {nextCode}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cuadro de estado / confirmación real (altura fija compacta para evitar saltos ni scroll) */}
        <div className="shrink-0 w-full max-w-3xl min-h-[76px] sm:min-h-[84px] flex items-center justify-center">
          {feedback ? (
            <div
              role="status"
              className={[
                'w-full rounded-lg border px-4 py-3 text-center',
                feedback.kind === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : feedback.kind === 'error'
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : feedback.kind === 'warning'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-blue-50 border-blue-200 text-blue-900',
              ].join(' ')}
            >
              {feedback.code && (
                <div
                  className="font-extrabold tracking-wide tabular-nums leading-snug"
                  style={{ fontSize: 'clamp(1.1rem, 2.2vw, 1.6rem)' }}
                >
                  {feedback.code}
                  {feedback.category ? ` · ${feedback.category}` : ''}
                </div>
              )}
              <div
                className="font-medium break-words"
                style={{ fontSize: 'clamp(0.85rem, 1.3vw, 1rem)' }}
              >
                {feedback.text}
              </div>
            </div>
          ) : (
            <div className="text-xs sm:text-sm text-slate-400 text-center">
              Formato ESC/POS universal (32 columnas · ASCII · corte parcial GS V 66 0) · F11 / Esc para pantalla completa
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
