"""Run the touch match in a fresh profile with python3 tests/village.py chrome or webkit."""
from functools import partial
from http.server import ThreadingHTTPServer
from sys import argv
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from resume import Handler, KEY, ROOT


def check(page, url):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(10000)
    page.set_default_navigation_timeout(60000)

    def saved():
        return page.evaluate('key => JSON.parse(localStorage.getItem(key))', KEY)

    def lineup():
        data = saved()
        return sorted((b['x'], b['team'], b.get('gear'))
                      for b in data['islands'][data['index']] if b['id'] == 'light')

    def dress(x, y, team, gear, look):
        page.touchscreen.tap(x, y)
        page.tap(f'#lookList [data-look="{look}"]')
        page.tap(f'#wardrobe [data-team="{team}"]')
        page.tap(f'#gearList [data-gear="{gear}"]')
        page.tap('#wear')
        expect(page.locator('#wardrobe')).to_be_hidden()

    page.goto(url, wait_until='domcontentloaded')
    page.tap('#box')
    page.tap('.choice[data-id=hammer]')
    page.tap('#collection .close')
    page.tap('#bulbTool')
    page.wait_for_selector('#land')
    assert set(saved()['found']) == {'hammer', 'light'}
    # Centers of the two meadow cells at x = -2 and +2 in the default phone view.
    page.touchscreen.tap(377, 166)
    assert lineup() == [(-2, 1, 'hammer')]
    dress(377, 150, 0, 'bow', 'village')
    assert lineup() == [(-2, 0, 'bow')]
    page.touchscreen.tap(467, 192)
    page.tap('#bulbTool.armed')
    assert lineup() == [(-2, 0, 'bow'), (2, 1, 'bow')]
    dress(467, 176, 0, 'shield', 'zombie')
    assert lineup() == [(-2, 0, 'bow'), (2, 0, 'shield')]
    expect(page.locator('#bulbTool')).to_have_attribute('data-play', 'no')
    dress(377, 150, 1, 'bow', 'guard')
    assert lineup() == [(-2, 1, 'bow'), (2, 0, 'shield')]
    before = saved()
    assert [b['look'] for b in before['islands'][0]] == ['guard', 'zombie']
    print('Collected equipment, dressed both bulbs and switched teams')

    # Let the game start on its own. Either team may win.
    page.wait_for_selector('#duel')
    page.tap('#teamRed .jump')
    expect(page.locator('#phrase')).to_have_text('Jump!')
    page.tap('#teamBlue .jump')
    page.tap('#pauseMatch')
    expect(page.locator('#teamRed .jump')).to_be_disabled()
    expect(page.locator('#teamBlue .jump')).to_be_disabled()
    page.tap('#playOn')
    expect(page.locator('#teamBlue .jump')).to_be_enabled()
    page.wait_for_selector('#againMatch', timeout=60000)
    red, blue = (page.locator(f'#team{color} .got').count() for color in ('Red', 'Blue'))
    assert max(red, blue) == 3 and min(red, blue) < 3, (red, blue)
    expect(page.locator('#phrase')).to_have_text('Red wins!' if red == 3 else 'Blue wins!')
    page.tap('#againMatch')
    expect(page.locator('#duel .got')).to_have_count(0)
    page.tap('#stopMatch')
    expect(page.locator('#duel')).to_be_hidden()
    expect(page.locator('.piece[data-id=light]')).to_be_visible()
    assert saved() == before
    print('Auto-start, jumping, pause, victory, rematch and return passed')

    # Early access starts in the room after reload. Unlocked games resume on the island.
    page.tap('#backRoom')
    page.reload(wait_until='domcontentloaded')
    page.tap('#bulbTool')
    page.wait_for_selector('#land')
    assert saved() == before
    expect(page.locator('#bulbTool')).to_have_attribute('data-play', 'yes')
    page.evaluate("""key => {
        const data = JSON.parse(localStorage.getItem(key));
        data.found = toys.map(t => t.id);
        localStorage.setItem(key, JSON.stringify(data));
    }""", KEY)
    page.reload(wait_until='domcontentloaded')
    page.wait_for_selector('#land')
    assert page.evaluate('book.islands.map(m => [...m.values()])') == before['islands']
    expect(page.locator('#duel')).to_be_hidden()
    page.tap('#bulbTool')
    page.wait_for_selector('#duel')
    page.tap('#stopMatch')
    assert saved()['islands'] == before['islands']
    # A regular tap on the first character opens its wardrobe even if the
    # default red block is selected. Undo must preserve the original order.
    dress(377, 150, 1, 'sword', 'light')
    page.tap('#undo')
    assert saved()['islands'] == before['islands']
    assert not errors, errors
    print('Both reload paths retained positions, sides and gear')

    page.tap('#gallery')
    page.tap('.slot:nth-child(2)')
    page.tap('#bulbTool')
    page.touchscreen.tap(535, 140)
    expect(page.locator('#phrase')).to_have_text('Guard!')
    page.touchscreen.tap(422, 179)
    assert saved()['islands'][1][0]['look'] == 'guard'
    page.tap('#undo')
    page.tap('#prevPieces')
    page.tap('.piece[data-id="red"]')
    page.tap('#panMode')
    page.mouse.move(590, 180)
    page.mouse.down()
    page.mouse.move(300, 180, steps=5)
    page.mouse.up()
    page.tap('#panMode')
    page.touchscreen.tap(422, 179)
    expect(page.locator('#phrase')).to_have_text('Mountain!')
    assert not saved()['islands'][1]
    page.touchscreen.tap(338, 204)
    expect(page.locator('#phrase')).to_have_text('River!')
    far = saved()['islands'][1]
    assert len(far) == 1 and far[0]['x'] > 5, far
    page.tap('#undo')
    page.tap('#resetView')
    page.tap('.piece[data-id="ladder"]')
    page.touchscreen.tap(422, 179)
    for _ in range(3):
        page.touchscreen.tap(422, 168)
    tower = saved()['islands'][1]
    assert [b['y'] for b in tower] == [0, 1, 2, 3]
    # Extend a tall test tower, miss it on purpose, then return to its base.
    page.evaluate("""key => {
        const data = JSON.parse(localStorage.getItem(key));
        data.islands[1] = Array.from({length:128}, (_, y)=>({...data.islands[1][0], y}));
        localStorage.setItem(key, JSON.stringify(data));
    }""", KEY)
    page.reload(wait_until='domcontentloaded')
    page.tap('.piece[data-id="ladder"]')
    page.touchscreen.tap(422, 77)
    page.touchscreen.tap(525, 170)
    assert len(saved()['islands'][1]) == 129
    page.tap('#panMode')
    page.tap('#resetView')
    expect(page.locator('#panMode')).to_have_attribute('aria-pressed', 'false')
    page.touchscreen.tap(422, 168)
    assert len(saved()['islands'][1]) == 130
    page.tap('#eraser')
    page.touchscreen.tap(508, 180)
    assert len(saved()['islands'][1]) == 130
    assert not errors, errors
    print('Mountain and river, continuous ladder, sky taps and protected ground passed')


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
