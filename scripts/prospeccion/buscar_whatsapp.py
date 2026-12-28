#!/usr/bin/env python3
"""Busca el WhatsApp de cada alojamiento en su propia página web.

Lee el CSV de buscar_alojamientos.py, visita la portada y las páginas de
contacto, y deja en phone_e164 el número al que conviene escribir. No le escribe
a nadie. Guarda lo visitado en SQLite: si se corta, sigue desde ahí. Sólo
biblioteca estándar.

    python3 scripts/prospeccion/buscar_whatsapp.py --entrada nuevos.csv --salida con_whatsapp.csv
"""
from __future__ import annotations

import argparse
import csv
import gzip
import html
import ipaddress
import json
import re
import sqlite3
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

from buscar_alojamientos import AQUI, ORDEN, clave, leer_telefonos, nacional, tipo_de_linea

AGENTE = "Mozilla/5.0 (compatible; buscador-de-contacto/1.0)"
MAX_BYTES = 2_000_000
MAX_PAGINAS = 4
COMPARTIDO = 3  # Un número en tantos alojamientos es de una agencia o de quien hizo la web.
# Exigen iniciar sesión o son intermediarios: el número no sería del alojamiento.
AJENOS = ("facebook.com", "fb.com", "instagram.com", "booking.com", "airbnb.", "tripadvisor.", "despegar.",
          "expedia.", "hoteles.com", "maps.google.", "www.google.", "goo.gl", "tiktok.com", "youtube.com", "mercadolibre.")
SEPARADORES = r"[\s().+\-]*"
NUMERO = rf"\+?(?:\d{SEPARADORES}){{8,15}}"
ENLACES = [
    re.compile(r"wa\.me/(?:send/?\?phone=)?(" + NUMERO + ")", re.I),
    re.compile(r"(?:api|web|chat)\.whatsapp\.com/send/?\?[^\"'<>\s]*?phone=(" + NUMERO + ")", re.I),
    re.compile(r"whatsapp://send/?\?[^\"'<>\s]*?phone=(" + NUMERO + ")", re.I),
]
# Botones flotantes de WordPress más comunes: Joinchat y Click to Chat.
BOTONES = [
    re.compile(r"joinchat.{0,1500}?\"telephone\"\s*:\s*\"(\+?[\d\s\-]{8,20})\"", re.I | re.S),
    re.compile(r"ht_ctc.{0,3000}?\"number\"\s*:\s*\"(\+?[\d\s\-]{8,20})\"", re.I | re.S),
]
TEXTO = re.compile(r"(?:whats\s?app|wsp|wpp|\bwa\b)[^\d+]{0,25}(" + NUMERO + ")", re.I)
CONTACTO = re.compile(r"contact|whatsapp|reserv|consult|ubicacion|donde estamos|tarifas")
COLUMNAS_NUEVAS = ["telefono_google", "whatsapp_origen", "whatsapp_nota", "web_estado"]


def normalizar(valor: str) -> tuple[str, str] | None:
    """(E.164, nota) de un número argentino publicado como WhatsApp, o None.

    WhatsApp identifica a los celulares argentinos con 54 9 y sin el 15; un
    WhatsApp Business sobre un fijo va sin el 9.
    """
    d = re.sub(r"\D", "", valor)
    nota = ""
    if d.startswith("00"):
        d = d[2:]
    if d.startswith("54") and len(d) >= 12:
        d = d[2:]
    elif d.startswith("0") or len(d) == 10 or (len(d) == 11 and d.startswith("9")):
        nota = "el sitio lo escribe sin código de país"
    else:
        return None
    con_nueve = len(d) in (11, 13) and d.startswith("9")
    if con_nueve:
        d = d[1:]
    d = d.removeprefix("0")
    if len(d) == 12:  # Característica + 15 + número.
        largos = [n for n in ((2,) if d.startswith("11") else (3, 4)) if d[n:n + 2] == "15"]
        if len(largos) != 1:
            return None
        d, con_nueve = d[:largos[0]] + d[largos[0] + 2:], True
    if len(d) != 10 or d[0] not in "123":
        return None
    if con_nueve or (linea := tipo_de_linea(d)) == "celular":
        return f"+549{d}", nota
    return f"+54{d}", nota or ("" if linea == "fijo" else "confirmar si lleva el 9")


class Pagina(HTMLParser):
    """Texto visible y enlaces, sin scripts ni estilos."""

    def __init__(self, contenido: str):
        super().__init__(convert_charrefs=True)
        self.enlaces: list[list[str]] = []
        self.partes: list[str] = []
        self.oculto, self.en_enlace = 0, False
        self.feed(contenido)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript"):
            self.oculto += tag != "noscript"
        elif tag == "a":
            self.enlaces.append([dict(attrs).get("href") or "", ""])
            self.en_enlace = True

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.oculto = max(0, self.oculto - 1)
        elif tag == "a":
            self.en_enlace = False

    def handle_data(self, data):
        if not self.oculto:
            self.partes.append(data)
            if self.en_enlace:
                self.enlaces[-1][1] += data


def extraer(contenido: str) -> list[tuple[str, str]]:
    """[(origen, número tal como está escrito)], del más al menos confiable."""
    # El enlace puede venir como entidad HTML, escapado en JSON o en la URL.
    crudo = unquote(html.unescape(contenido).replace("\\/", "/").replace("\\u0026", "&").replace("\\u002F", "/"))
    hallados = [("enlace", n) for patron in ENLACES for n in patron.findall(crudo)]
    hallados += [("botón", n) for patron in BOTONES for n in patron.findall(crudo)]
    hallados += [("texto", n) for n in TEXTO.findall(" ".join(" ".join(Pagina(contenido).partes).split()))]
    return hallados


def elegir_numero(hallados: list[tuple[str, str]], conocido: str) -> dict | None:
    """Enlace antes que texto; entre ellos el que coincide con Google, el de la misma zona y más repetido."""
    votos: Counter[str] = Counter()
    datos: dict[str, tuple[int, str, str]] = {}
    jerarquia = {"enlace": 0, "botón": 1, "texto": 2}
    for origen, valor in hallados:
        if (normal := normalizar(valor)) is None:
            continue
        numero, nota = normal
        votos[numero] += 1
        if numero not in datos or (jerarquia[origen], bool(nota)) < (datos[numero][0], bool(datos[numero][2])):
            datos[numero] = (jerarquia[origen], origen, nota)
    if not datos:
        return None
    propio = nacional(conocido) or ""
    numero = min(datos, key=lambda n: (datos[n][1] == "texto", nacional(n) != propio, datos[n][0], (nacional(n) or "")[:3] != propio[:3], -votos[n]))
    return {"numero": numero, "origen": datos[numero][1], "nota": datos[numero][2]}


def visitable(url: str) -> str | None:
    """URL normalizada, o None si no es una web pública propia del alojamiento."""
    url = url.strip().lstrip("'")
    if "://" not in url:
        url = "http://" + url
    try:
        partes = urlsplit(url)
        anfitrion = (partes.hostname or "").lower()
    except ValueError:
        return None
    if partes.scheme not in ("http", "https") or "." not in anfitrion or anfitrion.endswith((".local", ".internal")):
        return None
    try:
        if not ipaddress.ip_address(anfitrion).is_global:
            return None
    except ValueError:
        pass
    return url


def descargar(url: str) -> tuple[str, str]:
    """(URL final, HTML)."""
    pedido = urllib.request.Request(url, headers={"User-Agent": AGENTE, "Accept": "text/html,*/*;q=0.5", "Accept-Language": "es-AR,es"})
    with urllib.request.urlopen(pedido, timeout=15) as r:
        tipo = r.headers.get_content_type()
        if tipo not in ("text/html", "application/xhtml+xml", "text/plain"):
            raise ValueError(f"no es una página ({tipo})")
        datos = r.read(MAX_BYTES)
        if r.headers.get("Content-Encoding") == "gzip":
            datos = gzip.decompress(datos)
        meta = re.search(rb"charset=[\"']?([\w-]+)", datos[:3000], re.I)
        juego = r.headers.get_content_charset() or (meta.group(1).decode() if meta else "utf-8")
        try:
            return r.geturl(), datos.decode(juego, errors="replace")
        except LookupError:
            return r.geturl(), datos.decode("utf-8", errors="replace")


def permitido(url: str, bajar) -> bool:
    partes = urlsplit(url)
    robots = urllib.robotparser.RobotFileParser()
    try:
        robots.parse(bajar(f"{partes.scheme}://{partes.netloc}/robots.txt")[1].splitlines())
    except Exception:  # Sin robots.txt legible no hay restricciones publicadas.
        return True
    return robots.can_fetch(AGENTE, url)


def revisar(web: str, bajar=descargar, pausa: float = 0.5) -> dict:
    """Visita una web. {"estado": ..., "hallados": [[origen, número]]}"""
    directos = [("enlace", n) for patron in ENLACES for n in patron.findall(unquote(web))]
    if directos:
        return {"estado": "ok", "hallados": directos}
    url = visitable(web)
    if url is None:
        return {"estado": "dirección inválida", "hallados": []}
    if any(a in (urlsplit(url).hostname or "") for a in AJENOS):
        return {"estado": "red social o intermediario", "hallados": []}
    if not permitido(url, bajar):
        return {"estado": "el sitio no permite robots", "hallados": []}
    # Primero https; http queda para los que no lo tienen o con certificado vencido.
    resto = url.split("://", 1)[1]
    for intento in (f"https://{resto}", f"http://{resto}"):
        try:
            final, contenido = bajar(intento)
            break
        except urllib.error.HTTPError as error:
            estado = f"error {error.code}"
        except Exception:
            estado = "no responde"
    else:
        return {"estado": estado, "hallados": []}

    hallados = extraer(contenido)
    anfitrion, vistas, siguientes = urlsplit(final).hostname, {final.split("#")[0].rstrip("/")}, []
    for href, texto in Pagina(contenido).enlaces:
        try:
            destino = urljoin(final, href.strip()).split("#")[0]
            mismo = urlsplit(destino).hostname == anfitrion
        except ValueError:
            continue
        if mismo and destino.rstrip("/") not in vistas and CONTACTO.search(clave(texto) + " " + clave(urlsplit(destino).path)):
            vistas.add(destino.rstrip("/"))
            siguientes.append(destino)
    siguientes.sort(key=lambda u: "contact" not in u.lower())
    for destino in siguientes[:MAX_PAGINAS - 1]:
        # Con un enlace de WhatsApp ya alcanza: no se visitan más páginas.
        if any(o != "texto" and normalizar(n) for o, n in hallados):
            break
        time.sleep(pausa)
        try:
            hallados += extraer(bajar(destino)[1])
        except Exception:
            continue
    return {"estado": "ok", "hallados": hallados}


def portada(web: str) -> str | None:
    """Sitio al que apunta, si es a la portada y no a una página del alojamiento."""
    url = visitable(web) if web else None
    if url is None or urlsplit(url).path.strip("/"):
        return None
    return (urlsplit(url).hostname or "").removeprefix("www.")


def completar(filas: list[dict], visitas: dict[str, dict], conocidos: set[str]) -> list[dict]:
    """Cruza lo hallado con cada alojamiento. phone_e164 pasa a ser el WhatsApp."""
    elegidos = {}
    for f in filas:
        visita = visitas.get(f["web"], {"hallados": []})
        elegidos[f["lead_id"]] = elegir_numero([tuple(h) for h in visita["hallados"]], f["phone_e164"])
    portales = Counter(sitio for f in filas if (sitio := portada(f["web"])))
    usos = Counter(e["numero"] for e in elegidos.values() if e)
    salida, tomados = [], {}
    # Primero los que ya tienen ese número en Google: son los dueños más probables.
    for f in sorted(filas, key=lambda f: not elegidos[f["lead_id"]] or elegidos[f["lead_id"]]["numero"] != f["phone_e164"]):
        e, original = elegidos[f["lead_id"]], f["phone_e164"]
        f = {**f, "telefono_google": original, "whatsapp_origen": "", "whatsapp_nota": "",
             "web_estado": visitas[f["web"]]["estado"] if f["web"] in visitas else "sin web"}
        if e and nacional(e["numero"]) in conocidos:
            continue  # El fijo era nuevo, pero ese WhatsApp ya está en la base.
        if e and usos[e["numero"]] >= COMPARTIDO and nacional(e["numero"]) != nacional(original):
            f["whatsapp_nota"] = f"{e['numero']} figura en {usos[e['numero']]} alojamientos: puede ser de una agencia"
        elif e and portales[portada(f["web"])] > 1 and nacional(e["numero"]) != nacional(original):
            f["whatsapp_nota"] = f"{e['numero']} es de una web compartida con otros alojamientos"
        elif e and tomados.get(e["numero"]):
            f["whatsapp_nota"] = f"mismo WhatsApp que {tomados[e['numero']]}"
        elif e:
            f.update(phone_e164=e["numero"], whatsapp_origen=e["origen"], whatsapp_nota=e["nota"], tipo_telefono="whatsapp")
        elif f["tipo_telefono"] == "celular":
            f["whatsapp_nota"] = "celular, falta confirmar que tenga WhatsApp"
        if (previo := tomados.get(f["phone_e164"])) and f["phone_e164"] == original:
            f["whatsapp_nota"] = f"mismo teléfono que {previo}"
        tomados.setdefault(f["phone_e164"], f["empresa"])
        salida.append(f)
    tipo = {"whatsapp": 0, "celular": 1}
    salida.sort(key=lambda f: (tipo.get(f["tipo_telefono"], 2), ORDEN.get(f["temporada"], 9), bool(f["whatsapp_nota"]), -int(f["opiniones"] or 0)))
    return salida


def main(argv: list[str] | None = None, bajar=descargar, pausa: float = 0.5) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--entrada", required=True, help="CSV de buscar_alojamientos.py")
    p.add_argument("--salida", default="alojamientos_whatsapp.csv")
    p.add_argument("--existentes", action="append", default=[], help="CSV de la base actual, para no repetir (repetible)")
    p.add_argument("--progreso", default=str(AQUI / "whatsapp.sqlite"))
    p.add_argument("--hilos", type=int, default=12, help="sitios a la vez (12); cada sitio se visita de a una página")
    a = p.parse_args(argv)

    with open(a.entrada, encoding="utf-8-sig", newline="") as archivo:
        lector = csv.DictReader(archivo)
        columnas = list(lector.fieldnames or [])
        filas = list(lector)
    if faltan := {"lead_id", "empresa", "phone_e164", "tipo_telefono", "temporada", "web", "opiniones"} - set(columnas):
        p.error(f"a {a.entrada} le faltan columnas: {', '.join(sorted(faltan))}")
    conocidos = leer_telefonos(a.existentes)

    db = sqlite3.connect(a.progreso)
    db.execute("create table if not exists visitas(web text primary key, resultado text not null)")
    visitas = {w: json.loads(r) for w, r in db.execute("select web,resultado from visitas")}
    # Lo que no respondió se vuelve a probar en la próxima corrida.
    pendientes = {f["web"] for f in filas if f["web"]} - {w for w, r in visitas.items() if r["estado"] != "no responde"}
    # Dos alojamientos del mismo sitio van seguidos, no en paralelo.
    grupos: dict[str, list[str]] = {}
    for web in sorted(pendientes):
        url = visitable(web)
        grupos.setdefault((urlsplit(url).hostname if url else None) or web, []).append(web)

    def grupo(webs: list[str]) -> list[tuple[str, dict]]:
        return [(web, revisar(web, bajar, pausa)) for web in webs]

    hechas = 0
    with ThreadPoolExecutor(max(1, a.hilos)) as hilos:
        for tarea in as_completed([hilos.submit(grupo, webs) for webs in grupos.values()]):
            for web, resultado in tarea.result():
                visitas[web] = resultado
                db.execute("insert or replace into visitas values(?,?)", (web, json.dumps(resultado, ensure_ascii=False)))
                hechas += 1
            db.commit()
            if hechas % 50 < 2 and hechas > 1:
                print(f"  {hechas} de {len(pendientes)} webs", flush=True)
    db.close()

    salida = completar(filas, visitas, conocidos)
    with open(a.salida, "w", encoding="utf-8-sig", newline="") as archivo:
        escritor = csv.DictWriter(archivo, columnas + [c for c in COLUMNAS_NUEVAS if c not in columnas])
        escritor.writeheader()
        escritor.writerows(salida)
    tipos, estados = Counter(f["tipo_telefono"] for f in salida), Counter(f["web_estado"] for f in salida)
    print(f"{len(salida)} alojamientos en {a.salida}: {tipos['whatsapp']} con WhatsApp en su web, "
          f"{tipos['celular']} con celular, {tipos['fijo']} sólo con fijo.")
    print("Webs: " + ", ".join(f"{n} {e}" for e, n in estados.most_common()) + ".")
    return 0


if __name__ == "__main__":
    sys.exit(main())
