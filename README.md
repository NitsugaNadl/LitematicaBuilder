# LitematicaBuilder

Web app para PC diseñada como guía interactiva en 3D y por capas para construir estructuras de Minecraft a partir de archivos `.litematic`.

## Inicio rápido en Windows (1 clic)

1. Descargá el repositorio (`Code -> Download ZIP` y descomprimilo, o clonalo con `git clone https://github.com/NitsugaNadl/LitematicaBuilder.git`).
2. Hacé doble clic en **`Iniciar_LitematicaBuilder.bat`**.

El lanzador se encarga automáticamente de:
- Verificar si tenés **Node.js** instalado (si falta, lo instala con `winget`).
- Descargar e instalar todas las dependencias (`npm install`) la primera vez.
- Iniciar la app y abrirla automáticamente en tu navegador.

## Funcionalidades del prototipo base

- **Carga local de `.litematic`** (botón o arrastrar y soltar) 100% en el navegador: descompresión GZIP nativa + parser binario NBT + decodificador bit-packed de Litematica con soporte multi-región y dimensiones negativas.
- **Casa Medieval de ejemplo integrada** para probar el visor de inmediato sin necesidad de un archivo externo.
- **Visor 3D en vivo (Three.js)** con 4 modos:
  - `3D`: estructura completa.
  - `Hasta Y`: capa activa al 100% y capas inferiores en modo fantasma (opacidad regulable).
  - `Solo Y`: aísla únicamente la capa actual.
  - `Plano 2D`: vista cenital para contar bloques fácilmente.
- **Inspector de bloques**: al pasar el mouse o hacer clic muestra el bloque, sus propiedades exactas (`facing`, `half`, `axis`, etc.) y las coordenadas **F3 de tu mundo** usando un offset configurable `(X, Y, Z)`.
- **Lista de materiales (BOM)** por capa o total de la casa, expresada en **Shulkers / Stacks + unidades**, con checkboxes y **resaltado en vivo en 3D** al hacer clic en cualquier material.
- **Progreso persistente** en `localStorage` por estructura y atajos de teclado (`↑/↓` o `E/Q`, `1-4`, `Espacio`, `G`, `R`, `Esc`).

## Inicio manual (opcional)

```bash
npm install
npm run dev
```

Luego abrí `http://localhost:5173` en tu navegador.
