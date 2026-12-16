"""Prueba local de carreras sintéticas en perfiles efímeros de Chromium, sin red."""
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


BASE = Path(__file__).resolve().parents[1]


def verificar(browser, url, modo):
    contexto = browser.new_context(offline=True, viewport={"width": 320, "height": 568})
    pagina = contexto.new_page()
    pagina.set_default_timeout(6000)
    errores = []
    pagina.on("pageerror", lambda e: errores.append(str(e)))
    pagina.on("request", lambda r: errores.append(r.url) if r.url.startswith("http") else None)
    pagina.goto(url, wait_until="networkidle")
    clave = "leyenda7.carrera.v1." + modo
    otra = "leyenda7.carrera.v1." + ("manager" if modo == "leyenda" else "leyenda")

    def leer(nombre=clave):
        return pagina.evaluate("key => localStorage.getItem(key)", nombre)

    def escribir(texto, nombre=clave):
        pagina.evaluate("([key, value]) => localStorage.setItem(key, value)", [nombre, texto])

    def abrir():
        pagina.evaluate("modo => carrera.abrir(modo)", modo)

    # Generar una partida válida jugando una fecha con el módulo real.
    escribir("otra partida", otra)
    abrir()
    pagina.click("#jugar7")
    pagina.evaluate("carrera.final(op, [3, 1], {})")
    valida = leer()
    assert json.loads(valida)["fecha"] == 1
    pagina.reload()
    abrir()
    assert "fecha 2" in pagina.inner_text("#jugar7")
    assert leer() == valida
    pagina.click("#cerrar7")

    # Tanto el JSON truncado como un formato incompatible deben seguir intactos.
    for roto in ('{"nombre":"Perú","fecha":', '{"version":99}', ""):
        escribir(roto)
        abrir()
        panel = pagina.locator("#recuperar7[open]")
        assert panel.is_visible() and not pagina.is_visible("#carrera7")
        assert panel.evaluate("p => p.scrollWidth <= p.clientWidth")
        assert leer() == roto
        with pagina.expect_download() as descarga:
            panel.locator("#copia7").click()
        assert descarga.value.path().read_bytes() == roto.encode("utf-8")
        panel.locator("#reiniciar7").click()
        assert leer() == roto
        panel.locator("#volver7").click()
        assert leer() == roto
        pagina.reload()
        abrir()
        pagina.keyboard.press("Escape")
        assert not panel.is_visible() and leer() == roto

    # Simular que otra pestaña recuperó la carrera mientras se pedía confirmación.
    abrir()
    pagina.click("#reiniciar7")
    escribir(valida)
    pagina.click("#reemplazar7")
    assert leer() == valida and pagina.is_disabled("#reemplazar7")
    pagina.click("#volver7")
    abrir()
    assert "fecha 2" in pagina.inner_text("#jugar7")
    pagina.click("#cerrar7")

    escribir("dañada")
    abrir()
    pagina.click("#reiniciar7")
    assert leer() == "dañada"
    pagina.click("#reemplazar7")
    nueva = json.loads(leer())
    assert nueva["modo"] == modo and nueva["fecha"] == 0
    assert "fecha 1" in pagina.inner_text("#jugar7")
    assert leer(otra) == "otra partida"
    assert not errores, errores
    contexto.close()
    print(f"{modo} OK · partida válida, copia exacta, volver, Escape, cambio externo y reinicio confirmado")


with TemporaryDirectory() as carpeta, sync_playwright() as playwright:
    html = Path(carpeta) / "prueba.html"
    estilos = re.search(r"<style>(.*?)</style>", (BASE / "index.html").read_text("utf8"), re.S)[1]
    estilos += "\n".join(css.read_text("utf8") for css in (BASE / "src/ui").glob("*.css"))
    codigo = (BASE / "src/juego/carrera.js").read_text("utf8")
    html.write_text(
        '<!doctype html><meta charset="utf-8"><style>' + estilos + '</style><body class="menu">'
        '<script type="module">' + codigo + '\nwindow.carrera=crearCarrera(op=>window.op=op);</script>',
        encoding="utf8",
    )
    # Reutilizar Chromium local como en carrera.py, sin descargar otro navegador.
    instalados = sorted((Path.home() / "AppData/Local/ms-playwright").glob(
        "chromium_headless_shell-*/**/chrome-headless-shell.exe"
    ))
    navegador = playwright.chromium.launch(
        headless=True, executable_path=str(instalados[-1]) if instalados else None,
    )
    try:
        for perfil in ("manager", "leyenda"):
            verificar(navegador, html.as_uri(), perfil)
    finally:
        navegador.close()
