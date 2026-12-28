# Buscador de alojamientos

Suma prospectos nuevos en los destinos que están en temporada alta. Python 3.9 o superior, sin instalar nada.

```bash
export APIFY_TOKEN=...      # PowerShell: $env:APIFY_TOKEN="..."
python3 scripts/prospeccion/buscar_alojamientos.py --simular
python3 scripts/prospeccion/buscar_alojamientos.py --existentes base.csv --salida nuevos.csv
```

El token está en Apify, Settings → API & Integrations. No guardarlo en el repositorio.

- `--existentes` es la planilla actual exportada a CSV: evita traer los que ya están.
- Topes de Apify: USD 0,50 por destino (el mínimo que acepta el actor), 2 por día y 5 por mes (`--usd-por-destino`, `--usd-por-dia`, `--usd-por-mes`). El plan gratis da USD 5 por mes y cobra USD 0,004 por lugar: unos 1.250 lugares. Se cuenta lo realmente cobrado; una corrida sin terminar cuenta por su tope.
- `--fuente google` usa Google Places con `GOOGLE_MAPS_API_KEY`: 30 llamadas por día y 950 por mes. Google regala 1.000 y después cobra USD 35 cada 1.000 ([precios](https://developers.google.com/maps/billing-and-pricing/pricing)).
- Los contadores sólo ven lo que gasta este script, no otros usos de la misma cuenta.
- El progreso queda en `progreso.sqlite`. Correrlo todos los días sigue desde donde quedó y, si se cortó la conexión, retoma la corrida ya paga.
- A mitad de mes ya prioriza el mes siguiente. `--mes 7` prepara el invierno.

## Buscar el WhatsApp en las webs

```bash
python3 scripts/prospeccion/buscar_whatsapp.py --entrada nuevos.csv --salida con_whatsapp.csv --existentes base.csv
```

Visita la web de cada alojamiento (portada y hasta 3 páginas de contacto), no cuesta nada y no le escribe a nadie.

- Si encuentra un WhatsApp, lo pone en `phone_e164`, marca `tipo_telefono=whatsapp` y deja el número anterior en `telefono_google`.
- `whatsapp_origen`: `enlace` y `botón` son los más confiables; `texto` conviene mirarlo.
- `whatsapp_nota` avisa cuando el número está escrito incompleto, se repite en otro alojamiento o parece de una agencia o un portal. En esos últimos casos no lo usa.
- No visita Instagram, Facebook ni Booking, y respeta `robots.txt`.
- Primero salen los que tienen WhatsApp, por temporada.

## Pasarlo a la planilla

1. En Google Sheets, Archivo → Importar, agregar al final, con **"Convertir texto en números, fechas y fórmulas" desactivado**. Si no, se pierde el `+` del teléfono y el CRM rechaza la fila.
2. `lead_id` va en la columna A y no cambia entre corridas.
3. En el pedido `kind=prospect` de n8n, agregar `localidad` y `provincia`. Con eso el CRM usa la localidad en lugar de estimar la zona por teléfono.

`tipo_telefono=fijo` puede no tener WhatsApp; esos salen después de los celulares.

Google muestra muchos celulares sin el 9. `numeracion.csv` tiene los bloques oficiales de [ENACOM](https://www.enacom.gob.ar/asignaciones-a-la-fecha_p445) (noviembre de 2026) para distinguirlos; se renueva con `actualizar_numeracion.py`.

## Destinos y meses

`destinos.json` tiene los 46 destinos con sus meses de temporada. El CRM usa el mismo contenido en `reservas_destinations`: si se cambia uno hay que cambiar el otro con una migración (lo controla `reservas-temporada.test.ts`).
