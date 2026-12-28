#!/usr/bin/env python3
"""Convierte la planilla de Numeración Geográfica de ENACOM en numeracion.csv.

Bajar el xlsx de https://www.enacom.gob.ar/asignaciones-a-la-fecha_p445 y:

    pip install openpyxl
    python3 scripts/prospeccion/actualizar_numeracion.py archivo.xlsx
"""
import sys
from pathlib import Path

import openpyxl

tipos: dict[str, str] = {}
filas = openpyxl.load_workbook(sys.argv[1], read_only=True).active.iter_rows(values_only=True)
titulos = [str(c).strip().upper() for c in next(filas)]
modalidad, indicativo, bloque = (titulos.index(c) for c in ("MODALIDAD", "INDICATIVO", "BLOQUE"))
for fila in filas:
    tipo = {"CPP": "celular", "MPP": "celular", "BASICA": "fijo", "BASICO": "fijo"}.get(str(fila[modalidad]).strip().upper())
    if tipo and fila[indicativo] is not None and fila[bloque] is not None:
        tipos[f"{fila[indicativo]}{fila[bloque]}"] = tipo
# Diez bloques hermanos del mismo tipo se resumen en uno más corto.
for largo in range(max(map(len, tipos)), 3, -1):
    for padre in {p[:-1] for p in tipos if len(p) == largo}:
        hijos = {tipos.get(f"{padre}{n}") for n in range(10)}
        if len(hijos) == 1 and None not in hijos and padre not in tipos:
            tipos[padre] = hijos.pop()
            for n in range(10):
                del tipos[f"{padre}{n}"]
salida = Path(__file__).with_name("numeracion.csv")
salida.write_text("prefijo,tipo\n" + "".join(f"{p},{t}\n" for p, t in sorted(tipos.items())), encoding="utf-8", newline="\n")
print(f"{len(tipos)} bloques en {salida}")
