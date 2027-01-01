"""Run with python3 tests/creative.py chrome [URL] or use webkit in place of chrome."""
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

    def cells():
        data = saved()
        return data['islands'][data['index']]

    def reload_island():
        before = saved()
        page.reload(wait_until='domcontentloaded')
        page.wait_for_selector('#land')
        assert saved() == before
        assert page.evaluate('book.index') == before['index']
        # Old saves expand in memory without replacing either saved copy on load.
        expected = before['islands'] + [[] for _ in range(12 - len(before['islands']))]
        assert page.evaluate('book.islands.map(m => [...m.values()])') == expected

    def open_island(number):
        page.tap('#gallery')
        expect(page.locator('#slots .slot')).to_have_count(12)
        page.tap(f'#slots .slot:nth-child({number})')
        assert saved()['index'] == number - 1

    def edit(x, y):
        page.tap('#editMode')
        page.touchscreen.tap(x, y)
        page.wait_for_selector('#editBar')

    # Unlock with only the original twelve choices. Presets and the boat task
    # exercise persistence of later pieces absent from this collection.
    page.goto(url)
    page.evaluate("""key => localStorage.setItem(key, JSON.stringify({
        version:2, index:0, found:toys.slice(0, 12).map(t => t.id), islands:[[], [], []]
    }))""", KEY)
    reload_island()
    tap = page.touchscreen.tap
    page.tap('.piece[data-id=arch]')
    tap(422, 179)
    edit(422, 165)
    page.tap('#rotateOne')
    page.tap('#copyOne')
    tap(467, 192)
    original, copy = cells()
    assert original == dict(id='arch', x=0, y=0, z=0, turn=1)
    assert copy == dict(original, x=2)
    edit(467, 176)
    page.tap('#moveOne')
    tap(377, 166)
    moved = dict(original, x=-2)
    assert cells() == [original, moved]
    page.tap('#undo')
    assert cells() == [original, copy]
    page.tap('#redo')
    assert cells() == [original, moved]
    print('Edit mode, rotation, copy, move and edit history passed')

    # Stack a piece, then hold on it. Playwright uses the shared mouse pointer
    # path for sustained presses because its touch API only provides tap.
    tap(422, 157)
    stack = cells()
    assert stack[:2] == [original, moved] and len(stack) == 3 and stack[-1]['y'] == 1
    page.mouse.move(422, 153)
    page.mouse.down()
    try:
        page.wait_for_timeout(300)
        assert cells() == stack
        page.wait_for_timeout(350)
        assert cells() == [original, moved]
        # The lower piece is under the same pointer. A second interval must
        # not erase it while the button is still held down.
        page.wait_for_timeout(550)
        assert cells() == [original, moved]
        expect(page.locator('#editBar')).to_be_hidden()
    finally:
        page.mouse.up()
    assert cells() == [original, moved]
    page.tap('#undo')
    assert cells() == stack
    page.tap('#redo')
    assert cells() == [original, moved]
    page.tap('#undo')
    page.mouse.move(422, 153)
    page.mouse.down()
    page.mouse.move(458, 153)
    page.wait_for_timeout(650)
    page.mouse.up()
    assert cells() == stack
    expect(page.locator('#editBar')).to_be_hidden()
    print('Long press removes once, release, undo, redo and drag cancellation passed')

    existing = cells()
    page.tap('#scenes')
    page.tap('[data-scene=river]')
    combined = cells()
    size = page.evaluate("SCENES.find(s => s.id === 'river').cells.length")
    assert len(combined) == len(existing) + size
    assert all(b in combined for b in existing)
    assert {'water', 'bridge', 'boat'} <= {b['id'] for b in combined}
    assert not saved()['completed']
    page.tap('#undo')
    assert cells() == existing
    page.tap('#redo')
    assert cells() == combined
    reload_island()
    print('Adding a scene beside existing work, undo, redo and reload passed')

    # A preset boat cannot complete the challenge. Build one from scratch.
    page.tap('#tasks')
    page.tap('[data-task=boat]')
    expect(page.locator('#teacher.on-task')).to_be_visible()
    assert not saved()['completed']
    open_island(2)
    page.tap('#tasks')
    page.tap('[data-task=boat]')
    expect(page.locator('.piece[data-id=water]')).to_have_attribute('aria-pressed', 'true')
    tap(422, 179)
    expect(page.locator('.piece[data-id=boat]')).to_have_attribute('aria-pressed', 'true')
    assert not saved()['completed']
    tap(422, 157)
    expect(page.locator('#phrase')).to_have_text('Well done!')
    water, boat = cells()
    assert water == dict(id='water', x=0, y=0, z=0, turn=0)
    assert boat == dict(water, id='boat', y=1)
    assert saved()['completed'] == ['mission-boat']
    reload_island()
    page.tap('#tasks')
    expect(page.locator('[data-task=boat] svg')).to_be_visible()
    page.tap('#taskSheet .close')
    print('Boat mission, automatic tool switch and saved completion passed')

    open_island(3)
    page.tap('#panMode')
    page.mouse.move(662, 180)
    page.mouse.down()
    page.mouse.move(202, 180, steps=8)
    page.mouse.up()
    assert not cells()
    page.tap('#panMode')
    page.tap('#nextPieces')
    page.tap('.piece[data-id=ladder]')
    tap(422, 179)
    first, = cells()
    assert abs(first['x']) > 10, first
    # Repeated taps on the stem should extend its top past the old 24-cell limit.
    for _ in range(26):
        tap(422, 168)
    assert first['id'] == 'ladder'
    assert cells() == [dict(first, y=y) for y in range(27)]
    page.tap('#resetView')
    reload_island()
    assert saved()['islands'][:2] == [combined, [water, boat]]
    print('Meadow expansion, continuous ladder and original three projects passed')

    # Build in the last slot, then check that clearing and undoing affect only it.
    original_islands = saved()['islands'][:3]
    open_island(12)
    assert not cells()
    page.tap('.piece[data-id=blue]')
    tap(422, 179)
    blue, = cells()
    assert blue['id'] == 'blue'
    reload_island()
    page.tap('#gallery')
    expect(page.locator('#slots .slot.current b')).to_have_text('积木岛 12')
    expect(page.locator('#slots .slot.current img')).to_be_visible()
    expect(page.locator('#slots .slot.current')).to_be_in_viewport(ratio=1)
    page.tap('#wipe')
    expect(page.locator('#wipeQuestion')).to_contain_text('积木岛 12')
    expect(page.locator('#doWipe')).to_be_in_viewport(ratio=1)
    page.tap('#doWipe')
    assert not cells()
    open_island(3)
    assert cells() == original_islands[2]
    open_island(12)
    page.tap('#undo')
    assert saved()['islands'] == original_islands + [[] for _ in range(8)] + [[blue]]
    assert saved()['completed'] == ['mission-boat']
    assert not errors, errors
    print('Twelfth island, resume, preview, clear and isolated undo passed')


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
