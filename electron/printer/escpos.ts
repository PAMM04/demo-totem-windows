import type { PaperWidth, PrinterConfig, TextEncodingMode } from '../types';

// Generador de comandos ESC/POS crudos (bytes) para impresoras térmicas 58mm / 80mm.
// Adaptado y ampliado desde referencia_apk/escpos.ts (sin React Native ni Bluetooth).

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export const CMD = {
  INIT: [ESC, 0x40], // ESC @ -> reinicia la impresora
  CODEPAGE_CP850: [ESC, 0x74, 0x02], // ESC t 2 -> Multilingual Latin I (CP850)
  CODEPAGE_CP1252: [ESC, 0x74, 0x10], // ESC t 16 -> WPC1252
  ALIGN_LEFT: [ESC, 0x61, 0x00], // ESC a 0
  ALIGN_CENTER: [ESC, 0x61, 0x01], // ESC a 1
  ALIGN_RIGHT: [ESC, 0x61, 0x02], // ESC a 2
  BOLD_ON: [ESC, 0x45, 0x01], // ESC E 1
  BOLD_OFF: [ESC, 0x45, 0x00], // ESC E 0
  SIZE_NORMAL: [GS, 0x21, 0x00], // GS ! 0x00
  SIZE_DOUBLE_HEIGHT: [GS, 0x21, 0x01], // GS ! 0x01 (doble alto)
  SIZE_DOUBLE: [GS, 0x21, 0x11], // GS ! 0x11 (2x ancho + 2x alto)
  SIZE_TRIPLE: [GS, 0x21, 0x22], // GS ! 0x22 (3x ancho + 3x alto)
  SIZE_QUAD: [GS, 0x21, 0x33], // GS ! 0x33 (4x ancho + 4x alto)
  CUT_PARTIAL: [GS, 0x56, 0x42, 0x00], // GS V 66 0 -> avanza y corta (parcial)
} as const;

const CP850_MAP: Record<string, number> = {
  'á': 0xa0,
  'é': 0x82,
  'í': 0xa1,
  'ó': 0xa2,
  'ú': 0xa3,
  'ñ': 0xa4,
  'Ñ': 0xa5,
  'Á': 0xb5,
  'É': 0x90,
  'Í': 0xd6,
  'Ó': 0xe0,
  'Ú': 0xe9,
  'ü': 0x81,
  'Ü': 0x9a,
  '¡': 0xad,
  '¿': 0xa8,
  '°': 0xf8,
};

export function getColumnsForWidth(paperWidth: PaperWidth): number {
  return paperWidth === 58 ? 32 : 48;
}

export function normalizeTextForDisplay(
  str: string,
  encoding: TextEncodingMode,
): string {
  if (encoding === 'ascii') {
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7e]/g, '?');
  }
  return str;
}

export function encodeTextBytes(
  str: string,
  encoding: TextEncodingMode,
): number[] {
  if (encoding === 'ascii') {
    const clean = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const out: number[] = [];
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      out.push(code >= 0x20 && code < 0x7f ? code : 0x3f);
    }
    return out;
  }

  if (encoding === 'cp850') {
    const out: number[] = [];
    for (const ch of str) {
      const code = ch.charCodeAt(0);
      if (code >= 0x20 && code < 0x7f) {
        out.push(code);
      } else if (CP850_MAP[ch] !== undefined) {
        out.push(CP850_MAP[ch]);
      } else {
        const asciiFallback = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const fc = asciiFallback.charCodeAt(0);
        out.push(fc >= 0x20 && fc < 0x7f ? fc : 0x3f);
      }
    }
    return out;
  }

  // cp1252 (Latin-1 compatible for Spanish accents/symbols)
  const out: number[] = [];
  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff)) {
      out.push(code);
    } else {
      const asciiFallback = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const fc = asciiFallback.charCodeAt(0);
      out.push(fc >= 0x20 && fc < 0x7f ? fc : 0x3f);
    }
  }
  return out;
}

function centerLine(str: string, cols: number): string {
  const trimmed = str.slice(0, cols);
  const pad = Math.max(0, Math.floor((cols - trimmed.length) / 2));
  return ' '.repeat(pad) + trimmed;
}

function rightLine(str: string, cols: number): string {
  const trimmed = str.slice(0, cols);
  const pad = Math.max(0, cols - trimmed.length);
  return ' '.repeat(pad) + trimmed;
}

export function formatLocalDateTime(date: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()}  ${p(
    date.getHours(),
  )}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

export function formatHexDump(bytes: Uint8Array): string {
  const lines: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 16) {
    const chunk = bytes.slice(offset, offset + 16);
    const addr = offset.toString(16).padStart(4, '0').toUpperCase();
    const hexPart = Array.from(chunk)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ')
      .padEnd(16 * 3 - 1, ' ');
    const asciiPart = Array.from(chunk)
      .map((b) => (b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${addr}  ${hexPart}  |${asciiPart}|`);
  }
  return lines.join('\n');
}

export interface BuiltEscPosJob {
  buffer: Uint8Array;
  base64: string;
  previewLines: string[];
  hexDump: string;
  columns: number;
}

function pushCodepage(bytes: number[], encoding: TextEncodingMode): void {
  if (encoding === 'cp850') {
    bytes.push(...CMD.CODEPAGE_CP850);
  } else if (encoding === 'cp1252') {
    bytes.push(...CMD.CODEPAGE_CP1252);
  }
}

function clampFeedLines(feedLines: number): number {
  if (!Number.isFinite(feedLines)) return 4;
  return Math.max(0, Math.min(10, Math.round(feedLines)));
}

/**
 * Construye un ticket de turno ESC/POS completo (bytes + vista previa monoespaciada + volcado hex).
 */
export function buildTurnTicket(
  code: string,
  category: string,
  config: PrinterConfig,
  now: Date = new Date(),
): BuiltEscPosJob {
  const cols = getColumnsForWidth(config.paperWidth);
  const sep = '-'.repeat(cols);
  const encoding = config.encoding ?? 'ascii';
  const headerText = (config.headerTitle || 'TURNERO FERRETERIA').trim() || 'TURNERO FERRETERIA';
  const categoryUpper = category.trim().toUpperCase();
  const dateStr = formatLocalDateTime(now);
  const feedCount = clampFeedLines(config.feedLines);
  const giantSizeCmd = config.paperWidth === 80 ? CMD.SIZE_QUAD : CMD.SIZE_TRIPLE;

  const lineBytes = (str: string) => [...encodeTextBytes(str, encoding), LF];

  const bytes: number[] = [
    ...CMD.INIT,
  ];
  pushCodepage(bytes, encoding);

  bytes.push(
    ...CMD.ALIGN_CENTER,

    ...CMD.BOLD_ON,
    ...CMD.SIZE_DOUBLE_HEIGHT,
    ...lineBytes(headerText),
    ...CMD.SIZE_NORMAL,
    ...CMD.BOLD_OFF,
    ...lineBytes(sep),

    ...lineBytes('SU TURNO ES:'),
    LF,

    ...CMD.BOLD_ON,
    ...giantSizeCmd,
    ...lineBytes(code),
    ...CMD.SIZE_NORMAL,
    ...CMD.BOLD_OFF,
    LF,

    ...CMD.SIZE_DOUBLE_HEIGHT,
    ...lineBytes(`Area: ${categoryUpper}`),
    ...CMD.SIZE_NORMAL,
    LF,

    ...lineBytes(dateStr),
    ...lineBytes(sep),
    ...lineBytes('Aguarde su llamado en pantalla'),

    ...CMD.ALIGN_LEFT,
  );

  for (let i = 0; i < feedCount; i++) {
    bytes.push(LF);
  }

  if (config.autoCut) {
    bytes.push(...CMD.CUT_PARTIAL);
  }

  const buffer = Uint8Array.from(bytes);
  const base64 = Buffer.from(buffer).toString('base64');

  const dHeader = normalizeTextForDisplay(headerText, encoding);
  const dArea = normalizeTextForDisplay(`Area: ${categoryUpper}`, encoding);
  const previewLines: string[] = [
    centerLine(dHeader, cols),
    sep,
    centerLine('SU TURNO ES:', cols),
    '',
    centerLine(`[ ${code} ]`, cols),
    '',
    centerLine(dArea, cols),
    '',
    centerLine(dateStr, cols),
    sep,
    centerLine('Aguarde su llamado en pantalla', cols),
    ...Array.from({ length: Math.min(feedCount, 4) }, () => ''),
    ...(config.autoCut ? [centerLine('--- 8< CORTE AUTOMATICO 8< ---', cols)] : []),
  ];

  return {
    buffer,
    base64,
    previewLines,
    hexDump: formatHexDump(buffer),
    columns: cols,
  };
}

/**
 * Construye un ticket de diagnóstico técnico para verificar ancho de papel,
 * alineación, tamaños nativos ESC/POS, codificación y corte automático.
 */
export function buildDiagnosticTicket(
  config: PrinterConfig,
  now: Date = new Date(),
): BuiltEscPosJob {
  const cols = getColumnsForWidth(config.paperWidth);
  const sep = '-'.repeat(cols);
  const eqSep = '='.repeat(cols);
  const encoding = config.encoding ?? 'ascii';
  const headerText = (config.headerTitle || 'TURNERO FERRETERIA').trim() || 'TURNERO FERRETERIA';
  const dateStr = formatLocalDateTime(now);
  const feedCount = clampFeedLines(config.feedLines);
  const ruler = '1234567890'.repeat(Math.ceil(cols / 10)).slice(0, cols);
  const giantSizeCmd = config.paperWidth === 80 ? CMD.SIZE_QUAD : CMD.SIZE_TRIPLE;

  const lineBytes = (str: string) => [...encodeTextBytes(str, encoding), LF];

  const bytes: number[] = [...CMD.INIT];
  pushCodepage(bytes, encoding);

  bytes.push(
    ...CMD.ALIGN_CENTER,
    ...CMD.BOLD_ON,
    ...CMD.SIZE_DOUBLE_HEIGHT,
    ...lineBytes(headerText),
    ...CMD.SIZE_NORMAL,
    ...lineBytes('PRUEBA DIAGNOSTICA ESC/POS'),
    ...CMD.BOLD_OFF,
    ...lineBytes(eqSep),

    ...CMD.ALIGN_LEFT,
    ...lineBytes(`Ancho: ${config.paperWidth}mm (${cols} cols)`),
    ...lineBytes(`Modo : ${config.mode.toUpperCase()}`),
    ...lineBytes(`Codif: ${encoding.toUpperCase()}`),
    ...lineBytes(`Corte: ${config.autoCut ? 'SI (GS V 66 0)' : 'NO'}`),
    ...lineBytes(`Feed : ${feedCount} lineas`),
    ...lineBytes(`Fecha: ${dateStr}`),
    ...lineBytes(sep),

    ...lineBytes('Regla de columnas:'),
    ...lineBytes(ruler),
    ...lineBytes(sep),

    ...CMD.ALIGN_LEFT,
    ...lineBytes('<< Alineado Izquierda'),
    ...CMD.ALIGN_CENTER,
    ...lineBytes('-- Alineado Centro --'),
    ...CMD.ALIGN_RIGHT,
    ...lineBytes('Alineado Derecha >>'),
    ...CMD.ALIGN_CENTER,
    ...lineBytes(sep),

    ...lineBytes('Texto Normal'),
    ...CMD.BOLD_ON,
    ...lineBytes('Texto Negrita (ESC E 1)'),
    ...CMD.BOLD_OFF,
    ...CMD.SIZE_DOUBLE_HEIGHT,
    ...lineBytes('Doble Alto (GS ! 01)'),
    ...CMD.SIZE_DOUBLE,
    ...lineBytes('DOBLE 2X'),
    ...CMD.BOLD_ON,
    ...giantSizeCmd,
    ...lineBytes('R-001'),
    ...CMD.SIZE_NORMAL,
    ...CMD.BOLD_OFF,
    ...lineBytes(eqSep),
    ...lineBytes('OK - IMPRESION RAW VERIFICADA'),
    ...CMD.ALIGN_LEFT,
  );

  for (let i = 0; i < feedCount; i++) {
    bytes.push(LF);
  }

  if (config.autoCut) {
    bytes.push(...CMD.CUT_PARTIAL);
  }

  const buffer = Uint8Array.from(bytes);
  const base64 = Buffer.from(buffer).toString('base64');

  const dHeader = normalizeTextForDisplay(headerText, encoding);
  const previewLines: string[] = [
    centerLine(dHeader, cols),
    centerLine('PRUEBA DIAGNOSTICA ESC/POS', cols),
    eqSep,
    `Ancho: ${config.paperWidth}mm (${cols} cols)`,
    `Modo : ${config.mode.toUpperCase()}`,
    `Codif: ${encoding.toUpperCase()}`,
    `Corte: ${config.autoCut ? 'SI (GS V 66 0)' : 'NO'}`,
    `Feed : ${feedCount} lineas`,
    `Fecha: ${dateStr}`,
    sep,
    'Regla de columnas:',
    ruler,
    sep,
    '<< Alineado Izquierda',
    centerLine('-- Alineado Centro --', cols),
    rightLine('Alineado Derecha >>', cols),
    sep,
    centerLine('Texto Normal', cols),
    centerLine('Texto Negrita (ESC E 1)', cols),
    centerLine('Doble Alto (GS ! 01)', cols),
    centerLine('DOBLE 2X', cols),
    centerLine('[ R-001 ]', cols),
    eqSep,
    centerLine('OK - IMPRESION RAW VERIFICADA', cols),
    ...Array.from({ length: Math.min(feedCount, 3) }, () => ''),
    ...(config.autoCut ? [centerLine('--- 8< CORTE AUTOMATICO 8< ---', cols)] : []),
  ];

  return {
    buffer,
    base64,
    previewLines,
    hexDump: formatHexDump(buffer),
    columns: cols,
  };
}
