# Demo Tótem Windows — Impresión Térmica USB (ESC/POS)

Aplicación de escritorio mínima, limpia y a pantalla completa (**100% offline**, `.exe` portable para Windows x64) construida con **Electron + React + TypeScript + Vite + Tailwind CSS** para validar en sitio la impresión directa de tickets de turno mediante comandos crudos **ESC/POS por USB**, sin usar `window.print()`, backend ni base de datos.

### Descarga directa (Windows x64 Portable)

- **[Totem-Turnero-USB-Demo-1.0.0-x64-portable.exe](https://github.com/PAMM04/demo-totem-windows/raw/main/release/Totem-Turnero-USB-Demo-1.0.0-x64-portable.exe)** (no requiere instalación ni internet).

---

## Características

- **Pantalla completa y adaptable (`100vw × 100vh`, sin scroll):**
  - Arranca directamente en pantalla completa (`fullscreen: true`, sin barra de menú).
  - Atajos seguros: **F11** alterna pantalla completa, **Esc** sale de pantalla completa, y botones discretos en la barra superior para salir de pantalla completa o cerrar la app.
  - Layout fluido con tipografía `clamp()`: apila los 3 botones en 1 columna en monitores verticales/estrechos y en 3 columnas grandes en monitores horizontales.
- **Detección e impresión real ESC/POS sin `window.print()` ni `node-gyp`:**
  - **Spooler RAW de Windows (`winspool.drv`):** envío directo de bytes crudos ESC/POS mediante PowerShell oculto (`windowsHide: true`, Base64 → `byte[]`).
  - **Fallback Puerto Serie COM:** envío binario crudo vía `.NET System.IO.Ports.SerialPort` a `9600 bps` por defecto.
  - **Formato universal de ticket (32 columnas, ASCII sin acentos):** compatible con rollos de **58 mm** y **80 mm**, encabezado fijo `TURNERO FERRETERIA`, código gigante `GS ! 0x22`, avance de 4 líneas y corte parcial `GS V 66 0`.
- **Emisión de tickets (Evento 1):**
  - 3 categorías: **Retenes** (`R-001`), **RM servicios** (`M-001`) y **Rome Cruz** (`C-001`).
  - Bloqueo anti-rebote de **2 segundos** y correlativos locales persistidos en `localStorage` con botón **Reiniciar contadores**.
  - Aviso claro si no hay impresora seleccionada y confirmación con el resultado real de impresión (éxito o error de Windows/COM sin bloquear la aplicación).

---

## Estructura del proyecto

```text
demo-totem-windows/
├── electron/
│   ├── main.ts                      # Proceso principal Electron (fullscreen + IPC)
│   ├── preload.ts                   # Puente seguro contextBridge (window.printerAPI)
│   ├── types.ts                     # Tipos de Electron
│   └── printer/
│       ├── escpos.ts                # Generador ESC/POS universal (32 cols, ASCII)
│       ├── powershellRunner.ts      # Ejecución oculta de PowerShell (windowsHide: true)
│       ├── usbDiscovery.ts          # Detección de Spooler Windows + puertos COM
│       ├── rawSpoolerWindows.ts     # Envío RAW a winspool.drv
│       └── serialPrinter.ts         # Envío RAW a puertos COM (.NET SerialPort)
├── src/
│   ├── App.tsx                      # Pantalla única simplificada (barra superior + 3 botones)
│   ├── main.tsx
│   ├── index.css                    # Estilos Tailwind CSS + grid adaptable
│   └── types/
│       └── printer.ts               # Tipos del Renderer
├── electron-builder.yml             # Empaquetado portable Windows x64
├── package.json
├── vite.config.ts
└── tailwind.config.js
```

---

## Compilación local (Windows)

```bash
# Instalar dependencias
npm.cmd install

# Desarrollo (Vite + Electron)
npm.cmd run dev

# Verificar tipos y compilar
npm.cmd run typecheck
npm.cmd run build

# Generar ejecutable portable (.exe) en release/
npm.cmd run dist:win
```

---

## Uso rápido en sitio

1. Conecta la impresora térmica por USB y abre `Totem-Turnero-USB-Demo-1.0.0-x64-portable.exe`.
2. En la barra superior, presiona **Detectar impresoras** y selecciona tu impresora en el desplegable (`USB/Windows` o `COM`).
3. Pulsa **Retenes**, **RM servicios** o **Rome Cruz** para imprimir un ticket real y comprobar el formato, tamaño del código y corte automático.
4. Usa **Esc** o **F11** (o los botones superiores) para salir de pantalla completa o cerrar la demo.
