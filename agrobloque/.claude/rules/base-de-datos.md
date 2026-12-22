---
paths:
  - "supabase/**"
  - "api/**"
  - "scripts/respaldos/**"
  - "src/lib/supabase.js"
  - "src/lib/permissions.js"
  - "src/lib/plataforma.js"
  - "src/lib/errores.js"
---

# Base de datos, permisos y modo soporte

Qué se aplicó, cuándo y qué se encontró: `docs/historial-base-de-datos.md`. Todo lo listado ahí ya está en producción.

## Cómo se cambia la base
1. Respaldo completo, fuera del repo (`docs/respaldos-y-restauracion.md`). El plan de Supabase es Free: no hay respaldos automáticos.
2. Ensayo con `rollback`. Si toca políticas o funciones de permisos, en un proyecto temporal restaurado, con `scripts/respaldos/ensayar-sql.ps1` y las pruebas de `supabase/pruebas/`.
3. Aprobación explícita del usuario. Lo ejecuta quien tenga acceso de Administrator (SQL Editor).
4. Verificar en producción. Cada SQL lleva su `…-deshacer.sql` y sus pruebas.

## No ejecutar
- `facturas-storage-multiempresa-2026-11-03.sql`: cambiaría las políticas reales de facturas (`facturas_archivos_organizacion_*`) por otras más estrictas.
- `inteligencia-operativa-2026-11-05.sql`: esperar a que el front lo use.
- `operaciones-atomicas-plantaciones-2026-11-23.sql`: ya aplicado, y nombra la tabla `fotos_bloque`, que se borró.

## Reglas de permisos
- Toda tabla nueva con `organizacion_id` nace con el patrón completo: guardia dividida (leer = empresa propia o de soporte), `app_write_*` (rol), `app_action_*` (módulo), `soporte_no_*` y trigger `soporte_solo_lectura`. Control: «tablas con `organizacion_id` sin política `soporte_no_insert`» debe devolver vacío.
- `private.current_organization_id()` no se toca. La lectura usa `private.read_organization_id()`.
- No declarar una variable `current_role` en funciones de permisos: bloqueó los guardados una vez, y la migración lo detecta y aborta.
- Los borrados lógicos exigen el permiso `delete` (triggers `proteger_borrado_logico`). Excepción a propósito: el anulado «Reemplazada%» de `fertilizaciones`, para que el operador pueda editar.
- Asistencia, adelantos, contabilidad y cuentas a pagar solo los lee un admin. Costos suma los jornales con `jornales_por_campo`.
- Un operario se desactiva, no se borra: el borrado real elimina en cascada su asistencia y sus adelantos.

## Guardado de operaciones
- Fumigaciones, fertilizaciones y plantaciones guardan con funciones `registrar_*`, `editar_*`, `anular_*` o `eliminar_*`: una sola transacción, `SECURITY INVOKER`. Si la función no existe (`PGRST202`), la pantalla usa el camino anterior; conservar ese respaldo.
- Stock insuficiente: se descuenta lo que hay, queda en 0 y se devuelve la lista de faltantes para avisar.
- Editar una fertilización = anular la vieja, devolver su stock y crear la nueva. La devolución no debe hacerse dos veces.
- Editar el detalle de una fumigación o los abonos de una plantación exige «eliminar»; sin ese permiso falla con un mensaje claro, en vez de duplicar.
- Al borrar una plantación solo sus abonos se borran en cascada; el resto queda con `plantacion_id` en blanco. En `eliminar_plantacion`, `p_con_fotos_y_muertes` hoy solo significa «borrar también las muertes».

## Empresas, plataforma y soporte
- Hay exactamente 2 administradores generales (`private.platform_admins`). Crean empresas (`api/crear-empresa.js`) y no ven datos de otras.
- Un correo pertenece a una sola empresa.
- Modo soporte: el administrador de la empresa aprueba una solicitud (1 a 72 h, solo lectura, con auditoría inmutable). El administrador general no tiene fila de rol en esa empresa: su rol lo arma `AppLayout` y `App.js` no debe bloquearlo por permisos vacíos.
- Las variables `SMTP_*` están solo en Vercel; cambiar una exige redesplegar.
- Las facturas se suben a `organizacion_id/usuario_id/archivo.pdf` en `facturas-contabilidad`. Las lee cualquiera de la empresa; las borra quien las subió o un admin.
- `private.errores_app` usa `empresa_id` y vive en `private` a propósito, para quedar fuera del control de `organizacion_id`. `src/lib/errores.js` limpia correos, tokens y claves antes de enviar: mantenerlo.
