# Operon Reservas: respuestas por alojamiento y temporada

## Pantallas

- `/reservas-prospectos/respuestas`: una entrada por alojamiento con la conversación y su último borrador. Reemplaza la lista de ejecuciones de `AgentReviewPanel`, que cortaba en 20 y ocultaba pendientes viejos.
  - **Por aprobar**: borradores y reuniones que todavía se pueden aprobar.
  - **Necesita atención**: consultas para el equipo, análisis fallidos, borradores desactualizados (llegó otro mensaje) y aprobados que la cola no confirmó.
  - Orden: temporada alta primero y, dentro de cada temporada, el que espera hace más.
- `/reservas-prospectos/temporada`: a quién contactar ahora, cobertura por destino y tasa de respuesta por temporada.

## Cómo se decide la temporada

`reservas_destinations` guarda 46 destinos con sus meses de alta y media. A cada alojamiento se le asigna uno por localidad o, si falta, por característica telefónica; en ese caso la pantalla dice «zona estimada». Los teléfonos de Buenos Aires (11) y las localidades fuera del catálogo quedan «Sin zona».

El mes se calcula 15 días adelante, en hora argentina. Orden de contacto: alta, media, sin zona, baja.

## Tandas de primer contacto

`prepare_reservas_first_contact_batch` elige primero temporada alta y, dentro de cada temporada, celulares y los cargados antes (`20261228020000_reservas_tandas_temporada.sql`). El CRM prepara las tandas en modo automático (`p_mode: "scheduled"`): se aprueban una vez y las despacha el VPS, una cada 12 minutos. El modo manual sigue en la base y necesita `EVOLUTION_*`.

En `/reservas-prospectos/temporada`, «sin contactar» cuenta lo mismo que puede entrar en una tanda: `reservas_first_contact_eligible` y sin un ítem activo.

## Puesta en producción

1. Aplicar, en orden, las que falten: `20261124010000_reservas_first_contact_manual_send.sql`, `20261228010000_reservas_temporada.sql` y `20261228020000_reservas_tandas_temporada.sql`.
2. Publicar el código. Antes de las migraciones las pantallas nuevas muestran un error de carga.
3. En n8n, sumar `localidad` y `provincia` al pedido `kind=prospect`.
