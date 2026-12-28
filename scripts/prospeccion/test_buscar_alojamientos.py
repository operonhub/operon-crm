import csv
import json
import os
import tempfile
import unittest
import urllib.error
from contextlib import redirect_stdout
from datetime import datetime
from io import BytesIO, StringIO
from pathlib import Path
from unittest import mock

import buscar_alojamientos as b

DESTINOS = json.loads((b.AQUI / "destinos.json").read_text(encoding="utf-8"))


def lugar(n, tel="+54 9 2254 40-{:04d}", localidad="Pinamar", provincia="Provincia de Buenos Aires", **extra):
    return {"id": f"place-{n}", "displayName": {"text": f"Cabañas {n}"}, "types": ["lodging"], "businessStatus": "OPERATIONAL",
            "internationalPhoneNumber": tel.format(n), "userRatingCount": n,
            "addressComponents": [{"longText": localidad, "types": ["locality"]}, {"longText": provincia, "types": ["administrative_area_level_1"]}], **extra}


class Buscador(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.salida = Path(self.dir.name, "nuevos.csv")
        parche = mock.patch.dict(os.environ, {"GOOGLE_MAPS_API_KEY": "prueba"})
        parche.start()
        self.addCleanup(parche.stop)

    def correr(self, buscar, *args, dia=28):
        with redirect_stdout(StringIO()) as texto:
            codigo = b.main(["--salida", str(self.salida), "--progreso", str(Path(self.dir.name, "p.sqlite")), *args],
                            buscar=buscar, ahora=datetime(2026, 12, dia, 12, tzinfo=b.ARGENTINA))
        with open(self.salida, encoding="utf-8-sig", newline="") as f:
            return codigo, texto.getvalue(), list(csv.DictReader(f))

    def test_telefonos(self):
        self.assertEqual(b.telefono("+54 9 2254 40-1234"), ("+5492254401234", "celular"))
        self.assertEqual(b.telefono("+54 2254 40-1234"), ("+542254401234", "fijo"))
        self.assertIsNone(b.telefono("+598 99 123 456"))
        self.assertIsNone(b.telefono("02254 40-1234"))
        self.assertEqual({b.nacional(t) for t in ("+54 9 2254 40-1234", "02254-401234", "2254401234")}, {"2254401234"})

    def test_ubicacion(self):
        self.assertEqual(b.ubicar("CARILO", "Provincia de Buenos Aires", DESTINOS)["id"], "pinamar")
        self.assertIsNone(b.ubicar("Merlo", "Provincia de Buenos Aires", DESTINOS))
        self.assertIsNone(b.ubicar("Merlo", "", DESTINOS))
        self.assertEqual(b.ubicar("Merlo", "San Luis", DESTINOS)["id"], "merlo")

    def test_a_fin_de_diciembre_busca_enero(self):
        consultas = []
        self.correr(lambda c, t, k: consultas.append(c) or {}, "--por-dia", "500")
        self.assertTrue(consultas[0].startswith("cabañas en Pinamar"))
        self.assertFalse([c for c in consultas if "Salta" in c or "Cafayate" in c])

    def test_respeta_el_tope_y_retoma(self):
        consultas = []
        buscar = lambda c, t, k: consultas.append(c) or {"places": [lugar(len(consultas))]}
        self.correr(buscar, "--por-dia", "5")
        self.assertEqual(len(consultas), 5)
        self.correr(buscar, "--por-dia", "5")
        self.assertEqual(len(consultas), 5)
        _, _, filas = self.correr(buscar, "--por-dia", "5", dia=29)
        self.assertEqual(len(set(consultas)), 10)
        self.assertEqual(len(filas), 10)
        self.correr(buscar, "--por-dia", "50", "--por-mes", "12", dia=30)
        self.assertEqual(len(consultas), 12)

    def test_pagina_sin_repetir_ni_exceder_tres(self):
        tokens = []
        def buscar(c, t, k):
            tokens.append(t)
            return {"places": [lugar(len(tokens))], "nextPageToken": f"t{len(tokens)}"}
        self.correr(buscar, "--por-dia", "3", "--destinos", "pinamar")
        self.assertEqual(tokens, [None, "t1", "t2"])

    def test_descarta_repetidos_cerrados_y_ajenos(self):
        base = Path(self.dir.name, "base.csv")
        base.write_text("lead_id;Teléfono\n1;02254 40-0001\n", encoding="utf-8")
        lugares = [lugar(1), lugar(2), {**lugar(2), "id": "otro"}, lugar(3, businessStatus="CLOSED_PERMANENTLY"), lugar(4, types=["restaurant"]),
                   lugar(5, tel=""), lugar(6, tel="+54 2254 40-{:04d}"), lugar(7, displayName={"text": "=HYPERLINK(1)"})]
        _, texto, filas = self.correr(lambda c, t, k: {"places": lugares}, "--por-dia", "1", "--existentes", str(base))
        self.assertEqual([f["phone_e164"] for f in filas], ["+5492254400007", "+5492254400002", "+542254400006"])
        self.assertEqual(filas[0]["empresa"], "'=HYPERLINK(1)")
        self.assertEqual({f["temporada"] for f in filas}, {"alta"})
        self.assertIn("1 ya estaba en la base", texto)
        self.assertRegex(filas[0]["lead_id"], r"^[A-Za-z0-9_-]{1,60}$")

    def test_un_error_de_google_no_pierde_lo_hallado(self):
        llamadas = []
        def buscar(c, t, k):
            llamadas.append(c)
            if len(llamadas) == 2:
                raise urllib.error.HTTPError("u", 429, "x", {}, BytesIO(b"cuota"))
            return {"places": [lugar(len(llamadas))]}
        codigo, texto, filas = self.correr(buscar)
        self.assertEqual((codigo, len(llamadas), len(filas)), (1, 2, 1))
        self.assertIn("429: cuota", texto)
        self.correr(buscar)
        self.assertEqual(llamadas[1], llamadas[2])


if __name__ == "__main__":
    unittest.main()
