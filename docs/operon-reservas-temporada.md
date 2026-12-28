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

`prepare_reservas_first_contact_batch` no está en este repositorio, así que todavía no usa la temporada. Al integrarla, el `select` que elige alojamientos necesita:

```sql
join public.reservas_prospect_season s on s.prospect_id = p.id
order by s.season_rank, s.is_mobile desc, <orden actual>
```

## Puesta en producción

1. Integrar esta rama con `feat/jordan-pilot-mode`, que es la que está publicada.
2. Aplicar `20261228010000_reservas_temporada.sql`. Sólo agrega objetos; no invalida borradores pendientes.
3. Publicar el código. Antes de la migración las pantallas nuevas muestran un error de carga.
4. En n8n, sumar `localidad` y `provincia` al pedido `kind=prospect`.
