"""Prueba local o pública de Final 1994. Requiere Chrome y Playwright."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
local = root / 'dist/Leyenda7.html'
if not local.is_file():
    local = root.parent / 'index.html'
url = sys.argv[1] if len(sys.argv) > 1 else local.as_uri()
with sync_playwright() as driver:
    browser = driver.chromium.launch(channel='chrome', args=['--use-angle=d3d11','--enable-unsafe-swiftshader'])
    page = browser.new_page(offline=url.startswith('file:'))
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)[:180]))
    page.set_default_timeout(60000)
    page.goto(url, wait_until='domcontentloaded')
    if not page.locator('#final65').is_visible():
        page.click('#reto65')
    panel = page.locator('#final65')
    assert panel.locator('canvas').evaluate('c => [c.width,c.height]') == [1280,720]
    for selector in panel.locator('select').all():
        selector.select_option(index=0)
    page.click('#tirar65')
    with page.expect_download() as event:
        panel.locator('a').click()
    assert event.value.path().stat().st_size > 1000
    page.click('#hist65')
    page.wait_for_function("document.querySelector('#final65 output').textContent.includes('Fin de la recreación')")
    page.click('#cerrar65')
    assert not panel.is_visible()
    assert not errors, errors
    browser.close()
    print('OK: 1280x720, penal, descarga, recreación y retorno al menú')
