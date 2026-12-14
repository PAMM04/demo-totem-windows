import { ArrowRight, Box, CircleDot, Wrench } from 'lucide-react';
import type { CategoryOption } from '../types/printer';

interface TotemButtonsProps {
  categories: CategoryOption[];
  disabled: boolean;
  onSelect: (category: CategoryOption) => void;
}

function CategoryIcon({ id }: { id: CategoryOption['id'] }) {
  if (id === 'R') {
    return <CircleDot className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.2} />;
  }
  if (id === 'M') {
    return <Wrench className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.2} />;
  }
  return <Box className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.2} />;
}

export function TotemButtons({
  categories,
  disabled,
  onSelect,
}: TotemButtonsProps) {
  return (
    <div className="flex flex-col gap-3 sm:gap-3.5 w-full">
      {categories.map((cat) => (
        <button
          key={cat.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(cat)}
          className={[
            'group relative w-full flex items-center justify-between gap-3',
            'bg-white rounded-2xl border border-slate-200/90 shadow-sm',
            'pl-5 pr-4 py-3.5 sm:py-4 text-left overflow-hidden',
            'transition-all duration-150 select-none',
            disabled
              ? 'opacity-60 cursor-not-allowed'
              : 'hover:border-blue-300 hover:shadow-md hover:bg-blue-50/30 active:scale-[0.985] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
          ].join(' ')}
        >
          {/* Barra vertical azul izquierda fiel a referencia_web/image.png */}
          <span
            aria-hidden="true"
            className="absolute left-0 top-0 bottom-0 w-1.5 bg-blue-600 rounded-l-2xl transition-all group-hover:w-2"
          />

          <div className="flex items-center gap-3.5 min-w-0">
            <div className="shrink-0 h-11 w-11 sm:h-12 sm:w-12 rounded-xl bg-blue-50 border border-blue-100/80 flex items-center justify-center text-blue-600 group-hover:bg-blue-100/80 transition-colors">
              <CategoryIcon id={cat.id} />
            </div>

            <div className="min-w-0">
              <div className="text-slate-900 font-extrabold text-base sm:text-lg tracking-wide uppercase truncate">
                {cat.name}
              </div>
              <div className="text-[11px] sm:text-xs text-slate-500 truncate">
                {cat.subtitle}
              </div>
            </div>
          </div>

          <ArrowRight
            className="shrink-0 w-5 h-5 text-blue-500 transition-transform duration-150 group-hover:translate-x-1"
            strokeWidth={2.2}
          />
        </button>
      ))}
    </div>
  );
}
