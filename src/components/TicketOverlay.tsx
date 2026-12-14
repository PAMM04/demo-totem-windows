import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MonitorCheck,
  Printer,
} from 'lucide-react';

export type TicketPrintState = 'printing' | 'printed' | 'simulated' | 'error';

interface TicketOverlayProps {
  code: string;
  category: string;
  issuedAt: string;
  printState: TicketPrintState;
  targetLabel: string;
  errorMessage?: string;
}

export function TicketOverlay({
  code,
  category,
  issuedAt,
  printState,
  targetLabel,
  errorMessage,
}: TicketOverlayProps) {
  return (
    <div className="absolute inset-0 z-20 bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center anim-overlay-pop">
      <div className="w-full max-w-[320px] flex flex-col items-center space-y-4">
        {/* Indicador de estado de impresión */}
        {printState === 'printing' && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Imprimiendo ticket...</span>
          </div>
        )}

        {printState === 'printed' && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Ticket impreso por USB</span>
          </div>
        )}

        {printState === 'simulated' && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold">
            <MonitorCheck className="w-3.5 h-3.5" />
            <span>Modo Simulador (Offline)</span>
          </div>
        )}

        {printState === 'error' && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Turno emitido — Error de impresora</span>
          </div>
        )}

        <div className="space-y-1">
          <p className="text-xs font-bold tracking-widest uppercase text-slate-500">
            SU TURNO ES
          </p>
          <div className="text-5xl sm:text-6xl font-black tracking-tight text-blue-700 tabular-nums leading-none py-1">
            {code}
          </div>
          <p className="text-sm font-bold text-slate-800 uppercase tracking-wide">
            {category}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">{issuedAt}</p>
        </div>

        <div className="w-full border-t border-dashed border-slate-300 pt-3">
          {printState === 'error' ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-left">
              <p className="text-[11px] font-bold text-amber-900 mb-0.5">
                Anote su código ({code}) — Impresora no disponible
              </p>
              <p className="text-[11px] text-amber-800 leading-snug break-words">
                {errorMessage || 'Verifique la conexión USB o la configuración.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 text-slate-600">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                <Printer className="w-3.5 h-3.5 text-slate-400" />
                <span className="truncate max-w-[260px]">{targetLabel}</span>
              </div>
              <p className="text-xs text-slate-500">
                Por favor retire su comprobante y aguarde en pantalla
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
