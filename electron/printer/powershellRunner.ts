import { execFile } from 'child_process';

export interface PowerShellRunOptions {
  script: string;
  env?: Record<string, string>;
  timeoutMs?: number;
}

export interface PowerShellRunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

function cleanPowerShellError(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // PowerShell con -EncodedCommand emite errores en formato CLIXML; extraer solo el mensaje legible.
  if (trimmed.startsWith('#< CLIXML') || trimmed.includes('<Objs ')) {
    const errorMatches = Array.from(
      trimmed.matchAll(/<S S="Error">([\s\S]*?)<\/S>/g),
    );
    if (errorMatches.length > 0) {
      const joined = errorMatches
        .map((m) =>
          m[1]
            .replace(/_x000D__x000A_/g, '\n')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'"),
        )
        .join('')
        .trim();
      const beforeTrace = joined.split(/\r?\n(?:En línea:|At line:)/i)[0] ?? joined;
      return beforeTrace.replace(/\s+/g, ' ').trim() || joined;
    }
  }

  return trimmed.split(/\r?\n/)[0]?.trim() || trimmed;
}

/**
 * Ejecuta un script de PowerShell de forma completamente oculta (windowsHide: true),
 * usando -EncodedCommand (UTF-16LE Base64) para evitar problemas de escape/comillas
 * y pasando parámetros binarios/texto vía variables de entorno.
 */
export function runHiddenPowerShell(
  options: PowerShellRunOptions,
): Promise<PowerShellRunResult> {
  const { script, env = {}, timeoutMs = 15000 } = options;

  const preamble = [
    '$ProgressPreference = "SilentlyContinue"',
    '$ErrorActionPreference = "Stop"',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$OutputEncoding = [System.Text.Encoding]::UTF8',
  ].join('\n');

  const fullScript = `${preamble}\n${script}`;
  const encodedCommand = Buffer.from(fullScript, 'utf16le').toString('base64');

  return new Promise((resolve, reject) => {
    const child = execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        encodedCommand,
      ],
      {
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        env: {
          ...process.env,
          ...env,
        },
      },
      (error, stdout, stderr) => {
        if (error) {
          const errAny = error as NodeJS.ErrnoException & {
            killed?: boolean;
            code?: number | string;
          };
          if (errAny.killed) {
            reject(
              new Error(
                `Tiempo de espera agotado (${timeoutMs} ms) ejecutando PowerShell.`,
              ),
            );
            return;
          }
          const detail = cleanPowerShellError(stderr || stdout || error.message || '');
          reject(new Error(detail || 'Error al ejecutar comando PowerShell.'));
          return;
        }
        resolve({
          stdout: (stdout ?? '').toString(),
          stderr: (stderr ?? '').toString(),
          exitCode: 0,
        });
      },
    );

    child.stdin?.end();
  });
}
