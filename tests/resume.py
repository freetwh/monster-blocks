"""Exercise save/resume across the unlock boundary in an isolated Playwright profile."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from sys import argv
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = 'monster-blocks.worlds.v2'


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, url):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(10000)
    page.set_default_navigation_timeout(60000)

    def saved():
        return page.evaluate('key => JSON.parse(localStorage.getItem(key))', KEY)

    def reload_island():
        before = saved()
        backup = page.evaluate('key => localStorage.getItem(key + ".previous")', KEY)
        page.reload(wait_until='domcontentloaded')
        page.wait_for_selector('#land')
        assert not page.locator('#words .request, #fanfare:not([hidden])').count()
        assert page.evaluate('book.index') == before['index']
        assert page.evaluate('book.islands.map(m => [...m.values()])') == before['islands']
        assert saved() == before
        assert page.evaluate('key => localStorage.getItem(key + ".previous")', KEY) == backup

    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_selector('.request .red')
    page.tap('#box')
    page.tap('.choice[data-id=red]')
    page.tap('#collection .close')
    page.wait_for_selector('.request .blue')
    page.tap('#box')
    for toy in 'blue star ball wheel rocket brick triangle window door wood'.split():
        page.tap(f'.choice[data-id={toy}]')
    page.reload(wait_until='domcontentloaded')
    page.wait_for_selector('.request .tree')
    assert page.inner_text('#count') == '11/12'
    # Refresh during the twelfth toy's animation, before the welcome runs.
    page.tap('.toy[data-id=tree]')
    assert len(saved()['found']) == 12
    reload_island()
    page.tap('#gallery')
    page.tap('.slot:nth-child(3)')
    assert saved()['index'] == 2
    reload_island()
    page.tap('.piece[data-id=blue]')
    page.touchscreen.tap(422, 175)
    assert saved()['islands'][2][0]['id'] == 'blue'
    reload_island()
    print('New game, box, 11 toys, interrupted unlock and third island passed')

    page.tap('#backRoom')
    page.wait_for_selector('.request .flower')
    page.tap('#box')
    for toy in ['light', 'ladder', 'flag']:
        page.tap(f'.choice[data-id={toy}]')
    assert len(saved()['found']) == 15
    reload_island()
    page.tap('#backRoom')
    page.wait_for_selector('.request .flower')
    page.tap('.toy[data-id=flower]')
    page.wait_for_selector('.request .green')
    assert len(saved()['found']) == 16
    reload_island()
    page.tap('#backRoom')
    page.wait_for_selector('.request .green')
    page.tap('#box')
    for toy in 'green arch stairs fence water bridge windmill boat'.split():
        page.tap(f'.choice[data-id={toy}]')
    page.tap('#collection .close')
    page.wait_for_selector('#review')
    assert len(saved()['found']) == 24
    reload_island()
    page.tap('#backRoom')
    page.wait_for_selector('#review')
    page.tap('.toy[data-id=red]')
    page.wait_for_selector('#review')
    assert not page.locator('.request').count()
    page.tap('#review')
    page.wait_for_selector('.request')
    page.tap('#go')
    page.wait_for_selector('#land')
    assert len(saved()['islands'][2]) == 1
    print('15, 16 and 24 toys, free play, opt-in review and return to the build passed')

    # The previous save has 23 toys and the same work. Recovery must use
    # its own count and avoid overwriting the backup during startup.
    page.evaluate("key => localStorage.setItem(key, '{')", KEY)
    page.reload(wait_until='domcontentloaded')
    page.wait_for_selector('#land')
    assert page.evaluate('book.found.size === 23 && book.index === 2 && book.islands[2].size === 1')
    page.add_init_script("""
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind.includes('webgl') ? null : getContext.call(this, kind, ...args);
      };
    """)
    page.reload(wait_until='domcontentloaded')
    page.wait_for_selector('.request .boat')
    assert page.is_visible('#go')
    assert page.inner_text('#count') == '23/24'
    assert not errors, errors
    print('Backup recovery and playable room without WebGL passed')


if __name__ == '__main__':
    name = argv[1] if len(argv) > 1 else 'chromium'
    handler = partial(Handler, directory=str(ROOT))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel='chrome') if name == 'chrome' else getattr(pw, name).launch()
        try:
            page = browser.new_page(viewport={'width': 844, 'height': 390}, is_mobile=True,
                                    has_touch=True, reduced_motion='reduce')
            check(page, argv[2] if len(argv) > 2 else f'http://127.0.0.1:{server.server_port}/')
        finally:
            browser.close()
            server.shutdown()
