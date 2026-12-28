#!/usr/bin/env python3
"""Busca alojamientos nuevos en los destinos que están en temporada alta.

Usa Google Places (Text Search, New). Cada página de hasta 20 resultados es una
llamada. Guarda el progreso en SQLite: se corta al llegar al tope y al día
siguiente sigue desde ahí. Sólo biblioteca estándar.

    export GOOGLE_MAPS_API_KEY=...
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


def telefono(valor: str | None) -> tuple[str, str] | None:
    """(E.164, tipo). Sólo Argentina; no se inventa el 9 de los celulares."""
    digitos = re.sub(r"\D", "", valor or "")
    if not (valor or "").strip().startswith("+54"):
        return None
    if len(digitos) == 13 and digitos.startswith("549"):
        return f"+{digitos}", "celular"
    if len(digitos) == 12 and digitos[2] != "9":
        return f"+{digitos}", "fijo"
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


class Progreso:
    def __init__(self, ruta: str | Path):
        self.db = sqlite3.connect(ruta)
        self.db.executescript("""
            create table if not exists llamadas(id integer primary key, dia text not null);
            create table if not exists busquedas(consulta text primary key, pagina int not null, token text, dia text not null);
            create table if not exists hallados(lead_id text primary key, telefono text not null unique, fila text not null);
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
        nuevas = 0
        with self.db:
            for f in filas:
                nuevas += self.db.execute("insert or ignore into hallados values(?,?,?)",
                    (f["lead_id"], nacional(f["phone_e164"]), json.dumps(f, ensure_ascii=False))).rowcount
            self.db.execute("insert or replace into busquedas values(?,?,?,?)", (consulta, pagina, token, dia))
        return nuevas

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


def plan(destinos: list[dict], mes: int, temporadas: set[str], solo: set[str]) -> list[str]:
    """Primero un rubro en todos los destinos, después el siguiente: el cupo se reparte."""
    elegidos = [d for d in destinos if (d["id"] in solo if solo else temporada(d, mes) in temporadas)]
    elegidos.sort(key=lambda d: ORDEN[temporada(d, mes)])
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
        f["temporada"] = temporada(por_nombre.get(f["destino"]), mes)
        # Un nombre que empieza como fórmula se ejecutaría al abrir la planilla.
        salida.append({k: "'" + v if k != "phone_e164" and isinstance(v, str) and v[:1] in "=+-@" and v else v for k, v in f.items()})
    salida.sort(key=lambda f: (ORDEN[f["temporada"]], f["tipo_telefono"] != "celular", -int(f["opiniones"] or 0)))
    with open(ruta, "w", encoding="utf-8-sig", newline="") as archivo:
        escritor = csv.DictWriter(archivo, COLUMNAS)
        escritor.writeheader()
        escritor.writerows(salida)
    return salida


def main(argv: list[str] | None = None, buscar=pedir, ahora: datetime | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--por-dia", type=int, default=30, help="tope de llamadas por día (30)")
    p.add_argument("--por-mes", type=int, default=950, help="tope por mes; Google regala 1.000 de este tipo (950)")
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
    consultas = plan(destinos, mes, temporadas, solo)

    if a.simular:
        print(f"Mes {mes}: {len(consultas)} búsquedas, hasta {len(consultas) * PAGINAS} llamadas "
              f"({-(-len(consultas) * PAGINAS // max(1, a.por_dia))} días a {a.por_dia} por día).")
        print("\n".join(f"  {c}" for c in consultas))
        return 0
    api_key = os.environ.get("GOOGLE_MAPS_API_KEY", "")
    if not api_key:
        raise SystemExit("Falta GOOGLE_MAPS_API_KEY en el entorno.")

    progreso, descartes, nuevas, hechas, codigo = Progreso(a.progreso), Counter(), 0, 0, 0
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
            filas = []
            for lugar in datos.get("places", []):
                fila, motivo = convertir(lugar, destinos, mes, dia)
                if fila is None:
                    descartes[motivo] += 1
                elif nacional(fila["phone_e164"]) in conocidos:
                    descartes["ya estaba en la base"] += 1
                else:
                    filas.append(fila)
            siguiente = datos.get("nextPageToken") if pagina + 1 < PAGINAS else None
            nuevas += progreso.guardar(consulta, pagina + 1, siguiente, dia, filas)
            estado = (pagina + 1, siguiente) if siguiente else None
            if siguiente and buscar is pedir:
                time.sleep(1)
        if estado is not None:
            break

    salida = escribir(a.salida, progreso.filas(), mes, destinos, conocidos)
    print(corte)
    print(f"Llamadas: {hechas} ahora, {progreso.usadas(dia)}/{a.por_dia} hoy, {progreso.usadas(dia[:7])}/{a.por_mes} este mes.")
    print(f"Alojamientos nuevos en esta corrida: {nuevas}. Total en {a.salida}: {len(salida)}.")
    for nombre, cantidad in Counter(f["temporada"] for f in salida).most_common():
        print(f"  {nombre}: {cantidad}")
    if descartes:
        print("Descartados: " + ", ".join(f"{n} {m}" for m, n in descartes.most_common()) + ".")
    return codigo


if __name__ == "__main__":
    sys.exit(main())
