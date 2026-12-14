import { FileCode2, ReceiptText } from 'lucide-react';
import type { PaperWidth, PrintResult } from '../types/printer';

interface ThermalPreviewProps {
  lastResult: PrintResult | null;
  paperWidth: PaperWidth;
  activeTab: 'preview' | 'hex';
  onTabChange: (tab: 'preview' | 'hex') => void;
}

export function ThermalPreview({
  lastResult,
  paperWidth,
  activeTab,
  onTabChange,
}: ThermalPreviewProps) {
  const cols = paperWidth === 58 ? 32 : 48;

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
          <button
            type="button"
            onClick={() => onTabChange('preview')}
            className={[
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors',
              activeTab === 'preview'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900',
            ].join(' ')}
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>Rollo térmico</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('hex')}
            className={[
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors',
              activeTab === 'hex'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900',
            ].join(' ')}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Bytes ESC/POS (Hex)</span>
          </button>
        </div>

        <span className="text-[11px] font-mono text-slate-500">
          {lastResult
            ? `${lastResult.bytesLength} bytes · ${lastResult.durationMs} ms`
            : `${paperWidth}mm (${cols} cols)`}
        </span>
      </div>

      {!lastResult ? (
        <div className="flex-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-6 text-center text-slate-500">
          <ReceiptText className="w-8 h-8 text-slate-300 mb-2" />
          <p className="text-xs font-semibold text-slate-600">
            Sin ticket generado aún
          </p>
          <p className="text-[11px] mt-1 max-w-[260px]">
            Presiona &quot;Imprimir Ticket de Prueba&quot; o emite un turno desde el Tótem para inspeccionar el rollo y los bytes ESC/POS.
          </p>
        </div>
      ) : activeTab === 'preview' ? (
        <div className="flex-1 overflow-auto rounded-xl bg-slate-200/70 border border-slate-300 p-4 flex justify-center items-start">
          <div
            className="bg-white shadow-md border border-slate-300 rounded-sm px-3.5 py-4 text-slate-900"
            style={{
              width: paperWidth === 58 ? '290px' : '390px',
            }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 border-b border-dotted border-slate-300 pb-1.5 mb-2">
              <span>{paperWidth}mm</span>
              <span>{cols} columnas</span>
            </div>
            <pre className="font-mono text-[11px] leading-[1.35] whitespace-pre overflow-x-auto text-slate-900">
              {lastResult.previewLines.join('\n')}
            </pre>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto rounded-xl bg-slate-950 border border-slate-800 p-3 text-emerald-300">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 border-b border-slate-800 pb-1.5 mb-2">
            <span>BUFFER ESC/POS CRUDO ({lastResult.bytesLength} bytes)</span>
            <span>ESC=1B · GS=1D · LF=0A</span>
          </div>
          <pre className="font-mono text-[11px] leading-relaxed whitespace-pre overflow-x-auto">
            {lastResult.hexDump}
          </pre>
        </div>
      )}
    </div>
  );
}
