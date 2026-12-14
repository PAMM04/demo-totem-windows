# Tótem Turnero — Demo de Escritorio Windows (Impresión Térmica USB ESC/POS)

Aplicación de escritorio autónoma (**100% offline**, empaquetable en `.exe` portable para Windows x64) construida con **Electron + React + TypeScript + Vite + Tailwind CSS** para validar en sitio la emisión e impresión directa de tickets de turno mediante comandos crudos **ESC/POS por USB**, sin usar `window.print()`, backend ni base de datos.

### Descarga directa (Windows x64 Portable)

- **[Totem-Turnero-USB-Demo-1.0.0-x64-portable.exe](https://github.com/PAMM04/demo-totem-windows/raw/main/release/Totem-Turnero-USB-Demo-1.0.0-x64-portable.exe)** (`~72 MB`, no requiere instalación ni internet).

---

## Características principales

- **Pantalla de Tótem (Evento 1):**
  - 3 categorías táctiles de alto contraste: **Retenes** (`R-001`), **RM Servicios** (`M-001`) y **Rome Cruz** (`C-001`).
  - Bloqueo **anti-rebote de 2 segundos** tras cada emisión y animación de comprobante saliendo por la ranura inferior.
  - Diseño responsivo para ventana normal, maximizada o pantalla completa (**F11**).
  - Correlativos locales por categoría persistidos en `localStorage` con botón de reinicio.
  - **Tolerancia a fallos:** si la impresora está apagada o desconectada, la interfaz nunca se bloquea; muestra el código del turno emitido en pantalla junto a un aviso claro para diagnóstico.

- **Motor ESC/POS e impresión USB en Windows (sin dependencias C++ / `node-gyp`):**
  - **Modo 1 — USB Windows (Spooler RAW):** envío directo de bytes ESC/POS a `winspool.drv` (`datatype: "RAW"`) mediante P/Invoke en PowerShell oculto (`windowsHide: true`).
  - **Modo 2 — Puerto Serie Virtual USB-COM (Fallback):** envío binario crudo vía `.NET System.IO.Ports.SerialPort` con *baud rate* configurable (`9600`, `19200`, `38400`, `115200`).
  - **Modo 3 — Simulador Térmico (Sin impresora):** genera exactamente el mismo buffer binario ESC/POS y muestra la vista previa monoespaciada (32 / 48 columnas) y el volcado hexadecimal (`Hex`).
  - Transferencia binaria segura en Base64 decodificada a `byte[]` para preservar bytes nulos (`0x00`) en comandos como `ESC a 0`, `GS ! 0` y `GS V 66 0`.

- **Panel de Configuración y Diagnóstico (ícono de engranaje en la esquina superior derecha):**
  - Detección en caliente de impresoras instaladas en Windows (`Win32_Printer` + fallback `.NET`/Registro), puertos `COM` y hardware USB clase impresora (`Get-PnpDevice`).
  - Encabezado del ticket editable (`TURNERO FERRETERIA` por defecto, persistido en `localStorage`).
  - Selector de ancho de papel **80 mm (48 cols)** y **58 mm (32 cols)**, codificación (**ASCII seguro**, **CP850**, **CP1252**), corte automático parcial (`GS V 66 0`) y líneas de avance (`feed`).
  - Botón **Imprimir Ticket de Prueba (Diagnóstico)** con regla de columnas, alineaciones y tamaños nativos, además de consola de logs técnicos.

---

## Stack tecnológico

- **Electron** (Main + Preload con `contextBridge`, `contextIsolation: true`, `sandbox: true`)
- **React 18 + TypeScript**
- **Vite 6**
- **Tailwind CSS 3** + **lucide-react** (100% local/offline, sin CDNs)
- **electron-builder** (generación de ejecutable portable Windows x64)

---

## Estructura del proyecto

```text
demo-totem-windows/
├── electron/
│   ├── main.ts                      # Proceso principal Electron y handlers IPC
│   ├── preload.ts                   # Puente seguro contextBridge (window.printerAPI)
│   ├── types.ts                     # Contratos TypeScript de Electron
│   └── printer/
│       ├── escpos.ts                # Generador de buffers ESC/POS (58mm / 80mm)
│       ├── powershellRunner.ts      # Ejecución oculta de PowerShell (windowsHide: true)
│       ├── usbDiscovery.ts          # Detección de Spooler, puertos COM y PnP USB
│       ├── rawSpoolerWindows.ts     # Envío RAW a winspool.drv
│       └── serialPrinter.ts         # Envío RAW a puertos COM (.NET SerialPort)
├── src/
│   ├── App.tsx                      # Pantalla principal del Tótem + estado persistido
│   ├── main.tsx
│   ├── index.css                    # Estilos Tailwind CSS 100% locales
│   ├── types/
│   │   └── printer.ts               # Tipos compartidos en el Renderer
│   └── components/
│       ├── TotemButtons.tsx         # 3 botones táctiles (R, M, C)
│       ├── TicketOverlay.tsx        # Confirmación visual del turno y estado de impresión
│       ├── PrinterConfigModal.tsx   # Panel de configuración, detección USB y logs
│       └── ThermalPreview.tsx       # Simulador visual del rollo térmico y volcado Hex
├── electron-builder.yml             # Empaquetado portable Windows x64
├── package.json
├── vite.config.ts
└── tailwind.config.js
```

---

## Instalación y desarrollo local

### Requisitos
- **Windows 10 / 11 (x64)**
- **Node.js 20+** (probado con Node.js 22)

### Comandos

```bash
# Instalar dependencias
npm install

# Ejecutar en modo desarrollo (Vite + Electron)
npm run dev

# Verificar tipos TypeScript
npm run typecheck

# Compilar renderer y proceso principal Electron
npm run build

# Generar ejecutable portable (.exe) en release/
npm run dist:win
```

> **Nota para PowerShell con política de ejecución restringida:** utiliza `npm.cmd` en lugar de `npm` (por ejemplo, `npm.cmd run dev` o `npm.cmd run dist:win`).

El ejecutable portable se genera en:
`release/Totem-Turnero-USB-Demo-1.0.0-x64-portable.exe`

---

## Guía rápida de uso

### Modo Simulador (sin impresora física)
1. Ejecuta la app (`npm run dev` o el `.exe` portable).
2. Presiona cualquiera de los 3 botones del Tótem (**RETENES**, **RM SERVICIOS**, **ROME CRUZ**).
3. Abre el ícono de **engranaje** (arriba a la derecha) para inspeccionar el **Rollo térmico**, el volcado **Bytes ESC/POS (Hex)** y los **Logs**.

### Con impresora térmica USB real en Windows
1. Conecta la mini impresora térmica por USB y enciéndela.
2. Abre el ícono de **engranaje** y presiona **Detectar impresoras USB**.
3. Elige el modo de salida:
   - **USB Windows (Spooler RAW):** selecciona la impresora instalada (si no tiene driver del fabricante, el driver *Generic / Text Only* de Windows sobre el puerto `USB001` suele ser suficiente).
   - **Puerto COM:** selecciona el puerto serie virtual `COMx` y su velocidad (`9600` bps por defecto).
   - Si no aparece en la lista, revisa **Hardware USB clase impresora (PnP)** para confirmar si Windows reconoce el dispositivo físico.
4. Selecciona el ancho de rollo (**80 mm** o **58 mm**) y presiona **Imprimir Ticket de Prueba (Diagnóstico)** para validar ancho, alineación, tamaño del turno y corte automático.
5. Cierra el panel y prueba los 3 botones del Tótem (usa **F11** para modo pantalla completa).
