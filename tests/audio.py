"""Run with Python Playwright and an installed browser, e.g. python3 tests/audio.py chrome."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from sys import argv
from threading import Event, Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
release_red = Event()
release_question = Event()


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == '/assets/voice/red.mp3':
            release_red.wait(8)
        elif self.path.startswith('/assets/voice/request-') and not self.path.endswith('-red.mp3'):
            release_question.wait(8)
        super().do_GET()


# Observe real media events, independent of the game's playback callbacks.
OBSERVE = """
window.trace = [];
const log = event => trace.push([event, performance.now()]);
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function (...args) {
  if (!this.observed) {
    this.observed = true;
    for (const event of ['playing', 'ended']) this.addEventListener(event, () => log(event));
  }
  return play.apply(this, args);
};
document.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(() => {
    if (document.querySelector('#words .request')) log('prompt');
  }).observe(document.querySelector('#words'), {childList:true});
});
"""


def check(page, url):
    errors, requests = [], []
    page.on('request', lambda request: requests.append(request.url))
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)
    page.add_init_script(OBSERVE)
    page.goto(url, wait_until='domcontentloaded')
    page.tap('.request')
    page.wait_for_selector('#actor.speaking', state='attached')
    page.evaluate('trace.length = 0')
    page.tap('.toy[data-id=red]')
    # Hold the recording until *after* the short animation has finished.
    page.wait_for_timeout(1650)
    assert page.is_visible('.response')
    release_red.set()
    page.wait_for_function("trace.some(([e]) => e === 'ended')")
    page.wait_for_function("phase === 'waiting'")
    assert page.is_visible('.response')
    release_question.set()
    page.wait_for_selector('.request')
    events = page.evaluate('trace')
    assert requests.count(url + 'assets/voice/red.mp3') == 1, 'Opening preload was not reused'
    assert [e for e, _ in events[:2]] == ['playing', 'ended'], events
    assert sorted(e for e, _ in events[2:]) == ['playing', 'prompt'], events
    assert events[2][1] - events[1][1] >= 120, events
    skew = abs(events[3][1] - events[2][1])
    assert skew < 100, events
    print(f'Full reply, then prompt within {skew:.1f} ms of playback')

    # A new tap may interrupt a gag. Muting must release the turn with no stale playback.
    page.tap('.toy[data-id=red]')
    page.tap('.toy[data-id=blue]')
    assert 'Blue block' in page.inner_text('.response')
    page.tap('#sound')
    page.wait_for_selector('.request')
    assert not page.locator('#actor.speaking').count()
    page.tap('#sound')
    page.wait_for_selector('#actor.speaking', state='attached')

    # The twelfth item can be collected in the box during a director answer.
    # The old round must not trigger a second celebration or cut off the name.
    page.evaluate('toys.slice(0, 10).forEach(t => book.found.add(t.id))')
    page.tap('#direct')
    page.tap('#later')
    page.tap('.toy[data-id=wood]')
    page.locator('.answer', has_text='Wood').tap()
    page.wait_for_timeout(850)
    page.tap('#box')
    page.evaluate('trace.length = 0')
    page.tap('.choice[data-id=flower]')
    page.wait_for_selector('#land')
    page.wait_for_timeout(600)
    events = page.evaluate('trace')
    assert [e for e, _ in events] == ['playing', 'ended', 'playing', 'ended'], events
    assert not errors, errors
    print('Interruption, mute, director and single welcome passed')


if __name__ == '__main__':
    browser = argv[1] if len(argv) > 1 else 'chromium'
    handler = partial(Handler, directory=str(ROOT))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        engine = pw.chromium.launch(channel='chrome') if browser == 'chrome' else getattr(pw, browser).launch()
        page = engine.new_page(viewport={'width': 844, 'height': 390}, is_mobile=True,
                               has_touch=True, reduced_motion='reduce')
        try:
            check(page, f'http://127.0.0.1:{server.server_port}/')
        finally:
            release_red.set()
            release_question.set()
            engine.close()
            server.shutdown()
