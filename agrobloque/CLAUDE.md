# AgroBloque

App web de gestión de plantaciones (bloques, inventario, agenda, fumigaciones, fertilizaciones, vivero, cosecha, ventas, contabilidad). Es multiempresa (`organizacion_id` + RLS) y se va a vender a varias empresas; El Sembrador es el primer cliente. Moneda: guaraníes (`Gs.`, `es-PY`).

Este archivo manda sobre cualquier skill de diseño. El detalle está en reglas que se cargan al tocar esos archivos:
- `.claude/rules/pantallas.md`: formularios, estilos, permisos en pantalla y móvil.
- `.claude/rules/base-de-datos.md`: SQL, permisos de la base, empresas y modo soporte.
- `docs/historial-base-de-datos.md`: qué se aplicó en producción y qué se encontró. `docs/plan-de-pruebas.md`: pruebas y pendientes.

## Quién hace qué
- El usuario se encarga del **diseño y del front**; no toca la información cargada.
- Su socio se ocupa de la base (Supabase) y trabaja con Codex: `main` recibe commits suyos en cualquier momento.
- Responder en español con tuteo simple, también en los commits.

## Límites
- **El repositorio es público.** Aquí no van precios de venta, contratos, reparto entre socios, datos de clientes, claves, cadenas de conexión ni respaldos. Eso va en `_privado/`, ignorada localmente.
- El repo sigue público hasta contratar Vercel Pro e invitar al socio al equipo: en el plan Hobby, un repo privado bloquea los despliegues de commits del socio.
- **Commitear y subir solo cuando el usuario lo apruebe.**
- Los `supabase/*.sql` los ejecuta quien tenga acceso de Administrator, después de un respaldo y con aprobación explícita del usuario. Hay tres que no se deben ejecutar: ver `.claude/rules/base-de-datos.md`.
- Nunca escribir contraseñas ni claves al probar: el usuario inicia sesión él mismo.
- Las pruebas visuales simulan Supabase en el navegador (`setSession` con una sesión falsa y `window.fetch` interceptado, con datos de prueba y sin escrituras). No se llama a la red real.

## Git
- La raíz de Git es `agrobloque/`; la app vive en `agrobloque/agrobloque/`. Vercel despliega desde `main`.
- `git fetch` antes de trabajar y antes de subir, para revisar qué subió el socio. Integrar sus commits con merge.
- `diseno/bio-luminescent-glass` se mantiene igual a `main`: subir a ambas y comprobar que los hashes coinciden.

## Comandos
- Solo npm: `npm install` y `npm start` dentro de `agrobloque/agrobloque/`. El único archivo de bloqueo es `package-lock.json`; si cambia `package.json`, va en el mismo commit. En Vercel, «Running install command» debe decir `npm install`.
- `CI=true npm run build` debe compilar antes de subir: trata los avisos de ESLint como errores.
- No hace falta `.env`: la URL y la clave `anon` tienen valor por defecto en `src/lib/supabase.js`.

## Código
- React 18 (Create React App), React Router 6, Tabler Icons, sonner y Supabase.
- CSS puro con tokens en `src/design.css`. Sin Tailwind ni shadcn. No agregar estilos inline nuevos, salvo valores dinámicos (anchos de barras, por ejemplo).
- `src/design.css` usa fin de línea **CRLF**: mantenerlo y escribir el CSS nuevo al final con `\r\n`. Si no, el diff sale como archivo entero.
- Los textos visibles llevan acentos y ñ, y usan voseo. No tocar nombres internos, claves ni valores guardados.
- Hay módulos desactivados (`DISABLED_MODULES` en `src/lib/permissions.js`: cuentas a pagar, reportes, historial y auditoría). No mostrarlos ni ofrecerlos como parte del producto.
- El producto no tiene fotos (decisión del 2026-11-25). La foto de perfil es aparte: vive solo en el navegador.

## Dirección de arte: «Bio-Luminescent Spatial Glass»
Vidrio al estilo visionOS con un color por módulo. Los valores exactos son los tokens de `src/design.css`.
- **Fondo:** `--bl-canvas` con degradados suaves (esmeralda, cian, índigo y ámbar, 5 a 14 %), para que el vidrio refracte color.
- **Paneles:** `.spatial-glass` (`--glass-bg`, `--glass-blur`), con borde superior e izquierdo luminoso y sombra en capas.
- **Contraste**, para que el texto siempre se lea:
  - Sobre vidrio claro (menú lateral, tarjetas, tablas), texto oscuro: `--text-primary` y `--text-secondary`. El menú lateral no lleva fondo oscuro con letras negras.
  - Sobre superficies oscuras (`--grad-hero`), texto blanco y subtarjetas ahumadas (`--smoke-bg`, `--smoke-edge`).
- **Color por módulo:**
  - `--grad-bloques`, esmeralda: Bloques y Cosecha.
  - `--grad-agua`, cian: Vivero, Fertilizaciones y Riego.
  - `--grad-alerta`, ámbar a coral: Fumigaciones y Alertas.
  - `--grad-finanzas`, índigo a violeta: Contabilidad y Finanzas.
- **Tipografía:** Plus Jakarta Sans en títulos, Inter en la interfaz y JetBrains Mono (`tabular-nums`) en códigos de bloque, kilos, días, plantas y dinero.
