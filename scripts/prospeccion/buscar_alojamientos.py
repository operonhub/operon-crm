#!/usr/bin/env python3
"""Busca alojamientos nuevos en los destinos que están en temporada alta.

Usa Apify (actor Google Maps Scraper) o, con --fuente google, la API de Google
Places. Guarda el progreso en SQLite: se corta al llegar al tope y al día
siguiente sigue desde ahí. Sólo biblioteca estándar.

    export APIFY_TOKEN=...
    python3 scripts/prospeccion/buscar_alojamientos.py --simular
    python3 scripts/prospeccion/buscar_alojamientos.py --existentes base.csv --salida nuevos.csv
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import sqlite3
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone
from functools import cache
from pathlib import Path

AQUI = Path(__file__).resolve().parent
URL = "https://places.googleapis.com/v1/places:searchText"
# Teléfono y web son campos Enterprise. No sumar reseñas ni servicios: pasan
# toda la llamada a una tarifa más cara.
CAMPOS = ",".join(
    ["nextPageToken"]
    + [f"places.{c}" for c in (
        "id", "displayName", "addressComponents", "formattedAddress", "types", "businessStatus",
        "googleMapsUri", "internationalPhoneNumber", "websiteUri", "rating", "userRatingCount",
    )]
)
RUBROS = ["cabañas", "apart hotel", "hostería", "complejo turístico", "hotel", "posada", "hostel", "bungalows"]
PAGINAS = 3  # Google entrega como máximo 60 resultados por búsqueda.
APIFY = "https://api.apify.com/v2"
ACTOR = "compass~crawler-google-places"
# Lugares por rubro y destino. En el plan gratis USD 0,50 alcanza para 125: así
# el primer rubro no se lleva todo. No se pide "skipClosedPlaces" porque Apify
# cobra cada filtro aparte; los cerrados se descartan acá.
POR_RUBRO = 16
FINALES = {"SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"}
RUBRO_ALOJAMIENTO = re.compile(
    r"hotel|hostel|hostal|hosteria|posada|cabana|bungalow|alojamiento|resort|lodge|motel|vacacional|albergue|casa rural|bed breakfast"
    r"|(complejo|departamento|apartamento)s? turistico")
ARGENTINA = timezone(timedelta(hours=-3))
ORDEN = {"alta": 0, "media": 1, "sin_zona": 2, "baja": 3}
COLUMNAS = ["lead_id", "empresa", "phone_e164", "tipo_telefono", "localidad", "provincia", "destino", "region",
            "temporada", "web", "puntaje", "opiniones", "direccion", "google_maps", "encontrado"]


def clave(texto: str | None) -> str:
    """Misma normalización que public.reservas_place_key."""
    plano = "".join(c for c in unicodedata.normalize("NFD", (texto or "").lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", plano).strip()


def temporada(destino: dict | None, mes: int) -> str:
    if destino is None:
        return "sin_zona"
    return "alta" if mes in destino["meses_alta"] else "media" if mes in destino["meses_media"] else "baja"


@cache
def numeracion() -> dict[str, str]:
    """Bloques de numeración de ENACOM: prefijo nacional -> celular o fijo."""
    with open(AQUI / "numeracion.csv", encoding="utf-8", newline="") as archivo:
        return {f["prefijo"]: f["tipo"] for f in csv.DictReader(archivo)}


def tipo_de_linea(diez: str) -> str | None:
    """Google y muchos sitios omiten el 9: el formato no distingue celular de fijo, el bloque sí."""
    return next((t for n in range(len(diez), 2, -1) if (t := numeracion().get(diez[:n]))), None)


def telefono(valor: str | None) -> tuple[str, str] | None:
    """(E.164, tipo). Sólo Argentina."""
    digitos = re.sub(r"\D", "", valor or "")
    if not (valor or "").strip().startswith("+54"):
        return None
    if len(digitos) == 13 and digitos.startswith("549"):
        return f"+{digitos}", "celular"
    if len(digitos) == 12 and digitos[2] != "9":
        diez = digitos[2:]
        return (f"+549{diez}", "celular") if tipo_de_linea(diez) == "celular" else (f"+{digitos}", "fijo")
    return None


def nacional(valor: str | None) -> str | None:
    """Últimos 10 dígitos: compara +54 9 2254…, 02254… y 2254… como iguales."""
    digitos = re.sub(r"\D", "", valor or "")
    return digitos[-10:] if len(digitos) >= 10 else None


def ubicar(localidad: str, provincia: str, destinos: list[dict]) -> dict | None:
    lugar, prov = clave(localidad), clave(provincia)
    for d in destinos:
        if lugar in {clave(d["nombre"]), *map(clave, d["localidades"])}:
            esperado = clave(d["provincia"])
            if prov.startswith(esperado) or prov == f"provincia de {esperado}" or (not prov and not d["exige_provincia"]):
                return d
    return None


def componente(lugar: dict, *tipos: str) -> str:
    for tipo in tipos:
        for c in lugar.get("addressComponents", []):
            if tipo in c.get("types", []):
                return c.get("longText", "")
    return ""


def convertir(lugar: dict, destinos: list[dict], mes: int, hoy: str) -> tuple[dict | None, str]:
    """Fila lista para la planilla, o el motivo por el que se descarta."""
    if lugar.get("businessStatus", "OPERATIONAL") != "OPERATIONAL":
        return None, "cerrado"
    if "lodging" not in lugar.get("types", []):
        return None, "no es alojamiento"
    tel = telefono(lugar.get("internationalPhoneNumber"))
    if tel is None:
        return None, "sin teléfono argentino"
    localidad = componente(lugar, "locality", "sublocality", "administrative_area_level_2")
    provincia = componente(lugar, "administrative_area_level_1")
    destino = ubicar(localidad, provincia, destinos)
    return {
        "lead_id": "gp_" + hashlib.sha256(lugar["id"].encode()).hexdigest()[:24],
        "empresa": lugar.get("displayName", {}).get("text", "").strip(),
        "phone_e164": tel[0], "tipo_telefono": tel[1], "localidad": localidad, "provincia": provincia,
        "destino": destino["nombre"] if destino else "", "region": destino["region"] if destino else "",
        "temporada": temporada(destino, mes), "web": lugar.get("websiteUri", ""),
        "puntaje": lugar.get("rating", ""), "opiniones": lugar.get("userRatingCount", 0),
        "direccion": lugar.get("formattedAddress", ""), "google_maps": lugar.get("googleMapsUri", ""), "encontrado": hoy,
    }, ""


def desde_apify(item: dict) -> dict:
    """Lleva un resultado de Apify a la forma de Google Places, que usa convertir()."""
    categorias = " | ".join(clave(c) for c in [item.get("categoryName"), *(item.get("categories") or [])] if c)
    numeros = [item.get("phoneUnformatted") or "", item.get("phone") or ""]
    return {
        "id": item["placeId"], "displayName": {"text": item.get("title") or ""},
        "types": ["lodging"] if RUBRO_ALOJAMIENTO.search(categorias) else [],
        "businessStatus": "CLOSED" if item.get("permanentlyClosed") or item.get("temporarilyClosed") else "OPERATIONAL",
        "internationalPhoneNumber": next((n for n in numeros if n.startswith("+")), ""),
        "addressComponents": [{"longText": item.get("city") or "", "types": ["locality"]},
                              {"longText": item.get("state") or "", "types": ["administrative_area_level_1"]}],
        "websiteUri": item.get("website") or "", "rating": item.get("totalScore") or "",
        "userRatingCount": item.get("reviewsCount") or 0, "formattedAddress": item.get("address") or "",
        "googleMapsUri": item.get("url") or "",
    }


class Progreso:
    def __init__(self, ruta: str | Path):
        self.db = sqlite3.connect(ruta)
        self.db.executescript("""
            create table if not exists llamadas(id integer primary key, dia text not null);
            create table if not exists busquedas(consulta text primary key, pagina int not null, token text, dia text not null);
            create table if not exists hallados(lead_id text primary key, telefono text not null unique, fila text not null);
            create table if not exists corridas(id integer primary key, destino text not null, dia text not null,
                tope real not null, run_id text, estado text not null);
        """)

    def usadas(self, prefijo: str) -> int:
        return self.db.execute("select count(*) from llamadas where dia like ?", (prefijo + "%",)).fetchone()[0]

    def contar(self, dia: str) -> None:
        # Antes de llamar: una respuesta perdida también consume cupo.
        self.db.execute("insert into llamadas(dia) values(?)", (dia,))
        self.db.commit()

    def pendiente(self, consulta: str, dia: str, repetir_dias: int) -> tuple[int, str | None] | None:
        fila = self.db.execute("select pagina,token,dia from busquedas where consulta=?", (consulta,)).fetchone()
        if fila is None:
            return 0, None
        edad = (datetime.fromisoformat(dia) - datetime.fromisoformat(fila[2])).days
        if edad >= repetir_dias:
            return 0, None
        if fila[1] is None:
            return None
        # El token de página dura poco: si es de otro día se empieza de nuevo.
        return (fila[0], fila[1]) if edad == 0 else (0, None)

    def guardar(self, consulta: str, pagina: int, token: str | None, dia: str, filas: list[dict]) -> int:
        nuevas = self.sumar(filas)
        with self.db:
            self.db.execute("insert or replace into busquedas values(?,?,?,?)", (consulta, pagina, token, dia))
        return nuevas

    def gastado(self, prefijo: str) -> float:
        """Lo cobrado en las corridas terminadas y el tope de las que siguen abiertas."""
        return self.db.execute("select coalesce(sum(tope),0) from corridas where dia like ?", (prefijo + "%",)).fetchone()[0]

    def abierta(self) -> tuple[int, str, str] | None:
        return self.db.execute("select id,destino,run_id from corridas where estado='abierta' and run_id is not null order by id limit 1").fetchone()

    def buscado(self, destino: str, dia: str, repetir_dias: int) -> bool:
        ultimo = self.db.execute("select max(dia) from corridas where destino=? and estado='lista'", (destino,)).fetchone()[0]
        return ultimo is not None and (datetime.fromisoformat(dia) - datetime.fromisoformat(ultimo)).days < repetir_dias

    def abrir(self, destino: str, dia: str, tope: float) -> int:
        with self.db:
            return self.db.execute("insert into corridas(destino,dia,tope,estado) values(?,?,?,'abierta')", (destino, dia, tope)).lastrowid

    def anotar(self, corrida: int, **campos: object) -> None:
        with self.db:
            for campo, valor in campos.items():
                self.db.execute(f"update corridas set {campo}=? where id=?", (valor, corrida))

    def sumar(self, filas: list[dict]) -> int:
        with self.db:
            return sum(self.db.execute("insert or ignore into hallados values(?,?,?)",
                (f["lead_id"], nacional(f["phone_e164"]), json.dumps(f, ensure_ascii=False))).rowcount for f in filas)

    def filas(self) -> list[dict]:
        return [json.loads(f) for (f,) in self.db.execute("select fila from hallados")]


def pedir(consulta: str, token: str | None, api_key: str) -> dict:
    cuerpo = {"textQuery": consulta, "languageCode": "es", "regionCode": "AR", "pageSize": 20}
    if token:
        cuerpo["pageToken"] = token
    pedido = urllib.request.Request(URL, json.dumps(cuerpo).encode(), {
        "Content-Type": "application/json", "X-Goog-Api-Key": api_key, "X-Goog-FieldMask": CAMPOS})
    with urllib.request.urlopen(pedido, timeout=30) as respuesta:
        return json.load(respuesta)


def pedir_apify(metodo: str, ruta: str, token: str, cuerpo: dict | None = None):
    pedido = urllib.request.Request(APIFY + ruta, json.dumps(cuerpo).encode() if cuerpo is not None else None,
        {"Content-Type": "application/json", "Authorization": f"Bearer {token}"}, method=metodo)
    with urllib.request.urlopen(pedido, timeout=120) as respuesta:
        return json.load(respuesta)


def buscar_con_apify(elegidos, progreso, a, dia, token, api, guardar) -> tuple[str, int, int]:
    """Una corrida por destino. Devuelve (mensaje, nuevos, código de salida)."""
    nuevos, por_id = 0, {d["id"]: d for d in elegidos}
    pendientes = [d["id"] for d in elegidos if not progreso.buscado(d["id"], dia, a.repetir_dias)]
    while True:
        # Una corrida que quedó a medias ya está paga: se retoma antes de abrir otra.
        abierta = progreso.abierta()
        if abierta:
            corrida, destino, run_id = abierta
        else:
            if not pendientes:
                return "Se completaron todos los destinos.", nuevos, 0
            if progreso.gastado(dia) + a.usd_por_destino > a.usd_por_dia + 1e-9 or progreso.gastado(dia[:7]) + a.usd_por_destino > a.usd_por_mes + 1e-9:
                return "Se llegó al tope de gasto. Volvé a correrlo mañana y sigue desde acá.", nuevos, 0
            destino = pendientes[0]
            d = por_id[destino]
            corrida = progreso.abrir(destino, dia, a.usd_por_destino)
            try:
                run_id = api("POST", f"/acts/{ACTOR}/runs?maxTotalChargeUsd={a.usd_por_destino:g}", token, {
                    "searchStringsArray": RUBROS, "locationQuery": f"{d['nombre']}, {d['provincia']}, Argentina",
                    "maxCrawledPlacesPerSearch": POR_RUBRO, "language": "es"})["data"]["id"]
            except urllib.error.HTTPError as error:
                if error.code < 500:  # Rechazada: no arrancó, no consume tope.
                    progreso.anotar(corrida, tope=0, estado="rechazada")
                raise
            progreso.anotar(corrida, run_id=run_id)
        while (run := api("GET", f"/actor-runs/{run_id}?waitForFinish=60", token)["data"])["status"] not in FINALES:
            pass
        # Aunque termine por tope o por tiempo, lo encontrado hasta ahí ya se pagó.
        items = api("GET", f"/datasets/{run['defaultDatasetId']}/items?format=json&clean=1", token)
        nuevos += guardar([desde_apify(i) for i in items if i.get("placeId")])
        if isinstance(run.get("usageTotalUsd"), (int, float)):
            progreso.anotar(corrida, tope=run["usageTotalUsd"])
        progreso.anotar(corrida, estado="lista" if items or run["status"] == "SUCCEEDED" else "fallida")
        pendientes = [p for p in pendientes if p != destino]
        print(f"  {destino}: {len(items)} lugares ({run['status']})", flush=True)
        if not items and run["status"] != "SUCCEEDED":
            return f"Apify no pudo completar {destino} ({run['status']}).", nuevos, 1


def elegir(destinos: list[dict], mes: int, temporadas: set[str], solo: set[str]) -> list[dict]:
    elegidos = [d for d in destinos if (d["id"] in solo if solo else temporada(d, mes) in temporadas)]
    return sorted(elegidos, key=lambda d: ORDEN[temporada(d, mes)])


def plan(elegidos: list[dict]) -> list[str]:
    """Primero un rubro en todos los destinos, después el siguiente: el cupo se reparte."""
    return [f"{rubro} en {d['nombre']}, {d['provincia']}, Argentina" for rubro in RUBROS for d in elegidos]


def leer_telefonos(rutas: list[str]) -> set[str]:
    """Todo lo que parezca teléfono en columnas de teléfono de la base actual."""
    vistos: set[str] = set()
    for ruta in rutas:
        with open(ruta, encoding="utf-8-sig", newline="") as archivo:
            muestra = archivo.read(4096)
            archivo.seek(0)
            separador = ";" if muestra.split("\n")[0].count(";") > muestra.split("\n")[0].count(",") else ","
            lector = csv.DictReader(archivo, delimiter=separador)
            columnas = [c for c in lector.fieldnames or [] if re.search(r"phone|tel|cel|whats|movil", clave(c))]
            if not columnas:
                raise SystemExit(f"{ruta}: no encontré una columna de teléfono. Columnas: {', '.join(lector.fieldnames or [])}")
            for fila in lector:
                vistos.update(n for c in columnas if (n := nacional(fila[c])))
    return vistos


def escribir(ruta: str, filas: list[dict], mes: int, destinos: list[dict], conocidos: set[str]) -> list[dict]:
    por_nombre = {d["nombre"]: d for d in destinos}
    salida = []
    for f in filas:
        if nacional(f["phone_e164"]) in conocidos:
            continue
        # La temporada se recalcula: el hallazgo pudo ser de otro mes.
        f["phone_e164"], f["tipo_telefono"] = telefono(f["phone_e164"])
        f["temporada"] = temporada(por_nombre.get(f["destino"]), mes)
        # Un nombre que empieza como fórmula se ejecutaría al abrir la planilla.
        salida.append({k: "'" + v if k != "phone_e164" and isinstance(v, str) and v[:1] in "=+-@" and v else v for k, v in f.items()})
    salida.sort(key=lambda f: (ORDEN[f["temporada"]], f["tipo_telefono"] != "celular", -int(f["opiniones"] or 0)))
    with open(ruta, "w", encoding="utf-8-sig", newline="") as archivo:
        escritor = csv.DictWriter(archivo, COLUMNAS)
        escritor.writeheader()
        escritor.writerows(salida)
    return salida


def main(argv: list[str] | None = None, buscar=pedir, api=pedir_apify, ahora: datetime | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--fuente", choices=["apify", "google"], default="apify")
    p.add_argument("--usd-por-destino", type=float, default=0.5, help="Apify: gasto máximo por destino (0.50)")
    p.add_argument("--usd-por-dia", type=float, default=2, help="Apify: gasto máximo por día (2)")
    p.add_argument("--usd-por-mes", type=float, default=5, help="Apify: gasto máximo por mes (5)")
    p.add_argument("--por-dia", type=int, default=30, help="Google: llamadas por día (30)")
    p.add_argument("--por-mes", type=int, default=950, help="Google: llamadas por mes; regala 1.000 (950)")
    p.add_argument("--mes", type=int, choices=range(1, 13), help="mes a priorizar; por defecto, el de acá a 15 días")
    p.add_argument("--temporada", default="alta", help="temporadas a buscar, separadas por coma: alta,media,baja")
    p.add_argument("--destinos", default="", help="ids de destinos.json separados por coma; ignora --temporada")
    p.add_argument("--existentes", action="append", default=[], help="CSV de la base actual, para no repetir (repetible)")
    p.add_argument("--salida", default="alojamientos_nuevos.csv")
    p.add_argument("--progreso", default=str(AQUI / "progreso.sqlite"))
    p.add_argument("--repetir-dias", type=int, default=90, help="cada cuánto volver a hacer la misma búsqueda (90)")
    p.add_argument("--simular", action="store_true", help="muestra el plan sin llamar a Google")
    a = p.parse_args(argv)

    ahora = ahora or datetime.now(ARGENTINA)
    dia, mes = ahora.date().isoformat(), a.mes or (ahora + timedelta(days=15)).month
    destinos = json.loads((AQUI / "destinos.json").read_text(encoding="utf-8"))
    temporadas, solo = set(filter(None, a.temporada.split(","))), set(filter(None, a.destinos.split(",")))
    if temporadas - {"alta", "media", "baja"}:
        p.error("--temporada admite alta, media y baja")
    if desconocidos := solo - {d["id"] for d in destinos}:
        p.error(f"destinos desconocidos: {', '.join(sorted(desconocidos))}")
    conocidos = leer_telefonos(a.existentes)
    elegidos = elegir(destinos, mes, temporadas, solo)
    consultas = plan(elegidos)

    if a.simular and a.fuente == "apify":
        print(f"Mes {mes}: {len(elegidos)} destinos, como máximo USD {len(elegidos) * a.usd_por_destino:.2f} en total.")
        print("\n".join(f"  {d['nombre']}, {d['provincia']}" for d in elegidos))
        return 0
    if a.simular:
        print(f"Mes {mes}: {len(consultas)} búsquedas, hasta {len(consultas) * PAGINAS} llamadas "
              f"({-(-len(consultas) * PAGINAS // max(1, a.por_dia))} días a {a.por_dia} por día).")
        print("\n".join(f"  {c}" for c in consultas))
        return 0
    variable = "APIFY_TOKEN" if a.fuente == "apify" else "GOOGLE_MAPS_API_KEY"
    api_key = os.environ.get(variable, "").strip()
    if not api_key:
        raise SystemExit(f"Falta {variable} en el entorno.")

    progreso, descartes, nuevas, hechas, codigo = Progreso(a.progreso), Counter(), 0, 0, 0

    def filtrar(lugares: list[dict]) -> list[dict]:
        filas = []
        for lugar in lugares:
            fila, motivo = convertir(lugar, destinos, mes, dia)
            if fila is None:
                descartes[motivo] += 1
            elif nacional(fila["phone_e164"]) in conocidos:
                descartes["ya estaba en la base"] += 1
            else:
                filas.append(fila)
        return filas

    if a.fuente == "apify":
        def guardar(lugares: list[dict]) -> int:
            nonlocal nuevas
            cantidad = progreso.sumar(filtrar(lugares))
            nuevas += cantidad
            return cantidad
        try:
            corte, _, codigo = buscar_con_apify(elegidos, progreso, a, dia, api_key, api, guardar)
        except urllib.error.HTTPError as error:
            corte, codigo = f"Apify respondió {error.code}: {error.read().decode(errors='replace')[:300]}", 1
        except (OSError, ValueError, KeyError) as error:
            corte, codigo = f"No se pudo consultar a Apify: {error}. Si había una corrida en curso, la próxima vez se retoma.", 1
        consultas = []
        uso = f"Gasto en Apify: USD {progreso.gastado(dia):.2f}/{a.usd_por_dia:g} hoy, {progreso.gastado(dia[:7]):.2f}/{a.usd_por_mes:g} este mes."
    else:
        corte = "Se completaron todas las búsquedas."
    for consulta in consultas:
        estado = progreso.pendiente(consulta, dia, a.repetir_dias)
        while estado is not None:
            if progreso.usadas(dia) >= a.por_dia or progreso.usadas(dia[:7]) >= a.por_mes:
                corte = "Se llegó al tope de llamadas. Volvé a correrlo mañana y sigue desde acá."
                break
            pagina, token = estado
            progreso.contar(dia)
            hechas += 1
            try:
                datos = buscar(consulta, token, api_key)
            except urllib.error.HTTPError as error:
                corte, codigo = f"Google respondió {error.code}: {error.read().decode(errors='replace')[:300]}", 1
                break
            except (OSError, ValueError) as error:
                corte, codigo = f"No se pudo consultar a Google: {error}", 1
                break
            siguiente = datos.get("nextPageToken") if pagina + 1 < PAGINAS else None
            nuevas += progreso.guardar(consulta, pagina + 1, siguiente, dia, filtrar(datos.get("places", [])))
            estado = (pagina + 1, siguiente) if siguiente else None
            if siguiente and buscar is pedir:
                time.sleep(1)
        if estado is not None:
            break

    if a.fuente == "google":
        uso = (f"Llamadas: {hechas} ahora, {progreso.usadas(dia)}/{a.por_dia} hoy, "
               f"{progreso.usadas(dia[:7])}/{a.por_mes} este mes.")
    hallados = progreso.filas()
    progreso.db.close()
    salida = escribir(a.salida, hallados, mes, destinos, conocidos)
    print(corte)
    print(uso)
    print(f"Alojamientos nuevos en esta corrida: {nuevas}. Total en {a.salida}: {len(salida)}.")
    for nombre, cantidad in Counter(f["temporada"] for f in salida).most_common():
        print(f"  {nombre}: {cantidad}")
    if descartes:
        print("Descartados: " + ", ".join(f"{n} {m}" for m, n in descartes.most_common()) + ".")
    return codigo


if __name__ == "__main__":
    sys.exit(main())
