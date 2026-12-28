import csv
import tempfile
import unittest
import urllib.error
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

import buscar_whatsapp as w

FIJO = "+542254490070"


class Numeros(unittest.TestCase):
    def test_formas_de_escribir_el_mismo_celular(self):
        for escrito in ("5492254501234", "+54 9 2254 50-1234", "54 2254 15 501234", "0054 9 2254 501234"):
            self.assertEqual(w.normalizar(escrito), ("+5492254501234", ""), escrito)
        for escrito in ("02254 15 50-1234", "2254501234", "9 2254 501234"):
            self.assertEqual(w.normalizar(escrito)[0], "+5492254501234", escrito)
            self.assertIn("código de país", w.normalizar(escrito)[1])
        self.assertEqual(w.normalizar("542254501234"), ("+5492254501234", ""))
        self.assertEqual(w.normalizar("54 11 15 5853 1000"), ("+5491158531000", ""))

    def test_whatsapp_sobre_fijo_va_sin_el_nueve(self):
        self.assertEqual(w.normalizar("542254490070"), (FIJO, ""))
        self.assertEqual(w.normalizar("5492254490070"), ("+5492254490070", ""))

    def test_el_enlace_vale_mas_que_el_texto(self):
        self.assertEqual(w.elegir_numero([("texto", "02254 490070"), ("enlace", "5491165259000")], FIJO)["numero"], "+5491165259000")

    def test_descarta_extranjeros_y_basura(self):
        for escrito in ("34600123456", "59899123456", "12345678", "549225450", "5555555555"):
            self.assertIsNone(w.normalizar(escrito), escrito)


class Extraccion(unittest.TestCase):
    def numeros(self, contenido):
        return [(o, w.normalizar(n)[0]) for o, n in w.extraer(contenido) if w.normalizar(n)]

    def test_enlaces_y_botones(self):
        esperado = "+5492254501234"
        for origen, contenido in [
            ("enlace", '<a href="https://wa.me/5492254501234?text=Hola">x</a>'),
            ("enlace", '<a href="https://wa.me/+54%209%202254%2050-1234">x</a>'),
            ("enlace", '<a href="https://api.whatsapp.com/send?text=Hola&amp;phone=5492254501234">x</a>'),
            ("enlace", '<script>{"u":"https:\\/\\/api.whatsapp.com\\/send\\/?phone=5492254501234\\u0026text=a"}</script>'),
            ("enlace", '<a href="whatsapp://send?phone=+5492254501234">x</a>'),
            ("botón", '<div class="joinchat" data-settings=\'{"telephone":"5492254501234"}\'></div>'),
            ("botón", '<script>var ht_ctc_chat_var = {"number":"5492254501234"}</script>'),
            ("texto", "<p>WhatsApp: <b>+54 9 2254 50-1234</b></p>"),
        ]:
            self.assertIn((origen, esperado), self.numeros(contenido), contenido)

    def test_no_confunde_otros_numeros(self):
        self.assertEqual(self.numeros("<p>Tel: 02254 40-1234. CUIT 30-12345678-9</p><script>var whatsapp=5492254501234</script>"), [])
        self.assertEqual(self.numeros('<a href="https://wa.me/message/ABC123">x</a>'), [])

    def test_prefiere_el_que_coincide_y_la_misma_zona(self):
        self.assertEqual(w.elegir_numero([("enlace", "5491144445555"), ("enlace", "542254490070")], FIJO)["numero"], FIJO)
        self.assertEqual(w.elegir_numero([("enlace", "5491144445555"), ("enlace", "5492254501234")], FIJO)["numero"], "+5492254501234")
        self.assertIsNone(w.elegir_numero([("enlace", "34600123456")], FIJO))


class Visitas(unittest.TestCase):
    def sitio(self, paginas):
        self.pedidos = []
        def bajar(url):
            self.pedidos.append(url)
            if url not in paginas:
                raise urllib.error.HTTPError(url, 404, "x", {}, None)
            if isinstance(paginas[url], Exception):
                raise paginas[url]
            return url, paginas[url]
        return bajar

    def test_sigue_a_contacto_y_frena_al_encontrar(self):
        bajar = self.sitio({"https://a.com.ar/": '<a href="/fotos">Fotos</a><a href="/tarifas">Tarifas</a><a href="contacto">Contacto</a><a href="https://otro.com/contacto">c</a>',
                            "https://a.com.ar/contacto": '<a href="https://wa.me/5492254501234">w</a>', "https://a.com.ar/tarifas": ""})
        self.assertEqual(w.revisar("https://a.com.ar/", bajar, 0)["hallados"], [("enlace", "5492254501234")])
        self.assertEqual(self.pedidos, ["https://a.com.ar/robots.txt", "https://a.com.ar/", "https://a.com.ar/contacto"])

    def test_respeta_robots(self):
        bajar = self.sitio({"https://a.com.ar/robots.txt": "User-agent: *\nDisallow: /", "https://a.com.ar/": "x"})
        self.assertEqual(w.revisar("https://a.com.ar/", bajar, 0)["estado"], "el sitio no permite robots")
        self.assertEqual(len(self.pedidos), 1)

    def test_certificado_vencido_prueba_http(self):
        bajar = self.sitio({"https://a.com.ar/": urllib.error.URLError("cert"), "http://a.com.ar/": '<a href="https://wa.me/5492254501234">w</a>'})
        self.assertEqual(len(w.revisar("https://a.com.ar/", bajar, 0)["hallados"]), 1)

    def test_no_visita_redes_ni_la_red_local(self):
        bajar = self.sitio({})
        for web in ("https://www.instagram.com/x", "http://192.168.0.1/", "http://localhost/", "ftp://a.com/", "http://127.0.0.1:3000"):
            self.assertNotEqual(w.revisar(web, bajar, 0)["estado"], "ok")
        self.assertEqual(self.pedidos, [])
        self.assertEqual(w.revisar("https://wa.me/5492254501234", bajar, 0)["hallados"], [("enlace", "5492254501234")])


class Planilla(unittest.TestCase):
    def fila(self, n, web="", tipo="fijo", tel=None):
        return {"lead_id": f"gp_{n}", "empresa": f"Casa {n}", "phone_e164": tel or f"+54225449{n:04d}", "tipo_telefono": tipo,
                "temporada": "alta", "web": web, "opiniones": "3"}

    def correr(self, filas, paginas, *args):
        with tempfile.TemporaryDirectory() as d:
            entrada, salida = Path(d, "e.csv"), Path(d, "s.csv")
            with open(entrada, "w", encoding="utf-8-sig", newline="") as f:
                e = csv.DictWriter(f, list(filas[0])); e.writeheader(); e.writerows(filas)
            self.pedidos = []
            def bajar(url):
                self.pedidos.append(url)
                if url not in paginas:
                    raise urllib.error.URLError("x")
                return url, paginas[url]
            for _ in range(2):
                with redirect_stdout(StringIO()) as texto:
                    self.assertEqual(w.main(["--entrada", str(entrada), "--salida", str(salida), "--progreso", str(Path(d, "p.sqlite")), *args], bajar, 0), 0)
            with open(salida, encoding="utf-8-sig", newline="") as f:
                return {x["lead_id"]: x for x in csv.DictReader(f)}, texto.getvalue()

    def test_reemplaza_el_fijo_y_guarda_el_original(self):
        filas, texto = self.correr([self.fila(1, "https://a.com.ar/"), self.fila(2), self.fila(3, tipo="celular", tel="+5492254600003")],
                                   {"https://a.com.ar/": '<a href="https://wa.me/5492254501234">w</a>'})
        self.assertEqual((filas["gp_1"]["phone_e164"], filas["gp_1"]["telefono_google"], filas["gp_1"]["tipo_telefono"]), ("+5492254501234", "+542254490001", "whatsapp"))
        self.assertEqual(filas["gp_2"]["phone_e164"], "+542254490002")
        self.assertIn("falta confirmar", filas["gp_3"]["whatsapp_nota"])
        self.assertEqual(list(filas), ["gp_1", "gp_3", "gp_2"])
        self.assertIn("1 con WhatsApp en su web, 1 con celular, 1 sólo con fijo", texto)
        self.assertEqual(self.pedidos.count("https://a.com.ar/"), 1)  # La segunda corrida no repite la visita.

    def test_un_whatsapp_no_se_contacta_dos_veces(self):
        paginas = {f"https://{x}.com.ar/": f'<a href="https://wa.me/{n}">w</a>' for x, n in
                   [("a", "5492254501234"), ("b", "5492254501234"), ("c", "5491144445555"), ("d", "5491144445555"), ("e", "5491144445555")]}
        filas, _ = self.correr([self.fila(i, f"https://{x}.com.ar/") for i, x in enumerate("abcde", 1)], paginas)
        self.assertEqual([f["phone_e164"] for f in filas.values()].count("+5492254501234"), 1)
        self.assertNotIn("+5491144445555", [f["phone_e164"] for f in filas.values()])
        self.assertIn("agencia", filas["gp_3"]["whatsapp_nota"])

    def test_la_portada_de_un_portal_no_es_del_alojamiento(self):
        filas, _ = self.correr([self.fila(1, "https://portal.com.ar/"), self.fila(2, "http://www.portal.com.ar")],
                               {"https://portal.com.ar/": '<a href="https://wa.me/5492254501234">w</a>', "https://www.portal.com.ar": '<a href="https://wa.me/5492254501234">w</a>'})
        self.assertEqual({f["phone_e164"] for f in filas.values()}, {"+542254490001", "+542254490002"})
        self.assertIn("web compartida", filas["gp_1"]["whatsapp_nota"])

    def test_saca_los_que_ya_estan_por_whatsapp(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as base:
            base.write("lead_id,telefono\n1,2254 50-1234\n")
        self.addCleanup(Path(base.name).unlink)
        filas, _ = self.correr([self.fila(1, "https://a.com.ar/"), self.fila(2)], {"https://a.com.ar/": '<a href="https://wa.me/5492254501234">w</a>'}, "--existentes", base.name)
        self.assertEqual(list(filas), ["gp_2"])


if __name__ == "__main__":
    unittest.main()
