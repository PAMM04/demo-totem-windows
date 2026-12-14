// Generador mínimo y universal de comandos ESC/POS crudos (bytes) para 58mm / 80mm.
// Formato fijo de 32 columnas y texto ASCII sin acentos (compatible con referencia_apk/escpos.ts).

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

const CMD = {
  INIT: [ESC, 0x40], // ESC @ -> reinicia la impresora
  ALIGN_CENTER: [ESC, 0x61, 0x01], // ESC a 1
  ALIGN_LEFT: [ESC, 0x61, 0x00], // ESC a 0
  BOLD_ON: [ESC, 0x45, 0x01], // ESC E 1
  BOLD_OFF: [ESC, 0x45, 0x00], // ESC E 0
  SIZE_NORMAL: [GS, 0x21, 0x00], // GS ! 0
  SIZE_DOUBLE_HEIGHT: [GS, 0x21, 0x01], // GS ! 1 (doble alto)
  SIZE_TRIPLE: [GS, 0x21, 0x22], // GS ! 0x22 (triple ancho + triple alto)
  CUT: [GS, 0x56, 0x42, 0x00], // GS V 66 0 -> avanza y corta (parcial)
} as const;

/** Convierte texto a bytes ASCII sin acentos para máxima compatibilidad térmica. */
function asciiText(str: string): number[] {
  const clean = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i);
    out.push(c >= 0x20 && c < 0x7f ? c : 0x3f);
  }
  return out;
}

const line = (str: string) => [...asciiText(str), LF];

function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}  ${p(
    d.getHours(),
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export interface BuiltEscPosTicket {
  buffer: Uint8Array;
  base64: string;
}

/**
 * Construye el ticket ESC/POS universal de 32 columnas (entra en 58mm y 80mm):
 * - Encabezado fijo: TURNERO FERRETERIA
 * - Código gigante: GS ! 0x22
 * - Avance: 4 líneas
 * - Corte parcial: GS V 66 0
 */
export function buildTicket(
  code: string,
  category: string,
  now: Date = new Date(),
): BuiltEscPosTicket {
  const sep = '--------------------------------'; // 32 cols: entra en 58mm y 80mm
  const bytes: number[] = [
    ...CMD.INIT,
    ...CMD.ALIGN_CENTER,

    ...CMD.BOLD_ON,
    ...CMD.SIZE_DOUBLE_HEIGHT,
    ...line('TURNERO FERRETERIA'),
    ...CMD.SIZE_NORMAL,
    ...CMD.BOLD_OFF,
    ...line(sep),

    ...CMD.SIZE_DOUBLE_HEIGHT,
    ...line(category.trim().toUpperCase()),
    ...CMD.SIZE_NORMAL,
    LF,

    ...CMD.BOLD_ON,
    ...CMD.SIZE_TRIPLE,
    ...line(code),
    ...CMD.SIZE_NORMAL,
    ...CMD.BOLD_OFF,
    LF,

    ...line(formatDate(now)),
    ...line(sep),
    ...line('Aguarde su llamado en pantalla'),

    ...CMD.ALIGN_LEFT,
    LF,
    LF,
    LF,
    LF,
    ...CMD.CUT,
  ];

  const buffer = Uint8Array.from(bytes);
  return {
    buffer,
    base64: Buffer.from(buffer).toString('base64'),
  };
}
