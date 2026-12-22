---
paths:
  - "src/**/*.js"
  - "src/**/*.css"
---

# Pantallas, formularios y estilos

## Estilos
- El sistema vive en `src/design.css`, desde la sección «BIO-LUMINESCENT SPATIAL GLASS»: tokens `--bl-*` (capa 1), `--grad-*`, `--glass-*`, `--smoke-*` y `--text-*` (capa 2), `--mod-*` y `--tone-*` (capa 3). Los tokens heredados (`--forest-*`, `--slate-*`, `--sage-*`) se reasignan ahí.
- Color por módulo: `data-module` en `.ag-app` (`MODULE_BY_PATH` en `src/App.js`) y `data-tone` en íconos y tarjetas (`bloques`, `agua`, `alerta`, `finanzas`, `neutral`).
- `src/design-reference.css` es generado (clases `.ui-xxxxxx`): no agregar nada ahí. Para cambiar una pantalla que lo usa, escribir en `design.css` con prefijo `.ag-app`, que gana prioridad.
- Clases compartidas: `bl-input`, `bl-btn` (`--primary`, `--ghost`, `--danger`), `bl-btn-solid`, `bl-card`, `bl-icon-btn`.
- Modo oscuro (`[data-theme='dark']`, bloques «MODO OSCURO»): superficies interiores con `--dk-soft` y `--dk-line`; estados con `--dk-green|red|amber|blue|violet`. En pantallas nuevas usar tokens (`--text-*`, `--glass-*`), no `#fff`, grises ni oscuros fijos, y revisar el contraste en claro y oscuro.

## Formularios, detalles y confirmaciones
- Todo formulario, detalle o lista en ventana usa `src/components/UnifiedFormModal.js` (clases `.apple-*`, bloque «APPLE SPATIAL GLASS»). No crear hojas propias. Solo quedan fuera las vistas de página completa (detalle de fertilización y de ciclo en `FichaBloque`).
- Uso: `open={…}` y `{() => <>…</>}` como hijos; así se anima la salida y el cuerpo solo se arma abierto.
- Anatomía: ícono con `tone` (bloques, agua, alerta, finanzas), cuerpo con scroll, pie con `resumenPie`, Cancelar y botón principal (Ctrl/Cmd + Enter). Diálogo de 680 px en escritorio, hoja inferior con tirador en móvil.
- Piezas: `ModalSection` (plegable), `ModalGrid`, `ModalField`, `ModalGroup`, `DateQuickField`, `ChoiceChips`, `BlockChips` (`single` para elegir uno). En detalles: `.apple-stats`, `.apple-kv`, `.apple-list`, `.apple-quote`.
- `submitLabel={null}` quita el botón principal; `onCancel` es el «Volver» de una vista interna (la X cierra todo); `secondary` es para Eliminar o Duplicar; `pinned` es una franja fija bajo la cabecera.
- El cuerpo usa `grid-auto-rows:max-content`. No quitarlo: sin eso, los bloques con `overflow:hidden` se aplastan a 2 px con contenido largo.
- Confirmaciones con `src/components/ModalConfirm.js`, nunca `window.confirm` ni `window.alert`: `const [pedir, dialogo] = useConfirmar()`, `if (!(await pedir({…}))) return`, y `{dialogo}` al final del JSX. Tonos: `peligro`, `aviso`, `info`.
- Cada pantalla guarda con su propia lógica y avisa con `toast` de sonner. Los guardados fallidos se muestran con `src/lib/writeGuard.js`.
- Enteros (plantas, semillas, kilos): input de texto con `inputMode="numeric"`, `formatLocaleInteger` al salir y `parseLocaleInteger` al guardar (`src/lib/numbers.js`). Un `<input type="number">` descarta «41.497».

## Permisos en pantalla
- `useCan('modulo')` (`src/lib/RoleContext.js`) devuelve `{ view, create, edit, delete }`. Todo botón que cree, edite, elimine o anule va condicionado; «Eliminar» y «Anular» usan `can.delete`.
- Un borrado lógico (`activo=false`, `anulada=true`) es una edición para la base, por eso el control es de la pantalla. La base sigue decidiendo.

## Móvil y tableta
- Hasta 1099 px: botones de 44×44 como mínimo, campos a 16 px y todo `:hover` dentro de `@media (hover:hover) and (pointer:fine)`. Las hojas inferiores se cierran arrastrando (`src/components/SheetGestures.js`).
- Las cifras de dinero no se parten: la letra escala al ancho de la tarjeta.
- Barra inferior (<768 px, `src/components/NavBar.js`): Inicio, Bloques, «+», Operación y Módulos. El «+» abre las acciones rápidas (`WorkActions`, `quickOptions`), que navegan con `?nuevo=1`; la pantalla de destino abre su formulario con `useAccionNueva`.

## Dónde se agrega cada cosa
- Un módulo nuevo: `src/lib/modulos.js` (menú lateral y hoja Módulos) y `src/lib/permissions.js`.
- Un acceso nuevo en Configuración: su grupo en `GRUPOS`, en `Configuracion.js`.
- Fumigaciones y Costos reciben `?campo=&bloque=` y `?bloque=&plantacion=` desde la ficha del bloque: conservarlos.
- En Fertilizaciones, las cantidades de los productos son **por tanque**.
