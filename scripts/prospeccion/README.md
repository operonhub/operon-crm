# Buscador de alojamientos

Suma prospectos nuevos en los destinos que están en temporada alta. Python 3.9 o superior, sin instalar nada.

```bash
export GOOGLE_MAPS_API_KEY=...            # Google Cloud, con Places API (New) habilitada
python3 scripts/prospeccion/buscar_alojamientos.py --simular
python3 scripts/prospeccion/buscar_alojamientos.py --existentes base.csv --salida nuevos.csv
```

- `--existentes` es la planilla actual exportada a CSV: evita traer los que ya están.
- Corta en 30 llamadas por día y 950 por mes. Google regala 1.000 al mes de este tipo y después cobra USD 35 cada 1.000 ([precios](https://developers.google.com/maps/billing-and-pricing/pricing)). El contador sólo ve lo que hace este script: si la misma clave se usa en otro lado, bajar `--por-mes`.
- El progreso queda en `progreso.sqlite`. Correrlo todos los días sigue desde donde quedó.
- A mitad de mes ya prioriza el mes siguiente. `--mes 7` prepara el invierno.

## Pasarlo a la planilla

1. En Google Sheets, Archivo → Importar, agregar al final, con **"Convertir texto en números, fechas y fórmulas" desactivado**. Si no, se pierde el `+` del teléfono y el CRM rechaza la fila.
2. `lead_id` va en la columna A y no cambia entre corridas.
3. En el pedido `kind=prospect` de n8n, agregar `localidad` y `provincia`. Con eso el CRM usa la localidad en lugar de estimar la zona por teléfono.

`tipo_telefono=fijo` puede no tener WhatsApp; esos salen después de los celulares.

## Destinos y meses

`destinos.json` tiene los 46 destinos con sus meses de temporada. El CRM usa el mismo contenido en `reservas_destinations`: si se cambia uno hay que cambiar el otro con una migración (lo controla `reservas-temporada.test.ts`).
