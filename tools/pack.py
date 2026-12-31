"""Build a single HTML game with the art, fonts and speech embedded."""
from base64 import b64encode
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MEDIA = {'.webp': 'image/webp', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2'}


def data_url(file):
    return 'data:' + MEDIA[file.suffix] + ';base64,' + b64encode(file.read_bytes()).decode('ascii')


def pack():
    page = (ROOT / 'index.html').read_text(encoding='utf-8')
    # Query strings refresh browser caches on a release. The bundle uses local files.
    page = re.sub(r'([.](?:js|css))\?v=[\d.]+"', r'\1"', page)
    license_text = (ROOT / 'assets/fonts/Fredoka-OFL.txt').read_text(encoding='utf-8')
    license_text += "\n" + (ROOT / 'vendor/THREE-LICENSE.txt').read_text(encoding='utf-8')
    for stylesheet in ('style.css', 'island.css'):
        css = (ROOT / stylesheet).read_text(encoding='utf-8')
        page = page.replace(f'<link rel="stylesheet" href="{stylesheet}">', '<style>\n' + css + '\n</style>')
    page = re.sub(r'  <link rel="preload" [^>]+>\n', '', page)
    scripts = re.findall(r'  <script defer src="([\w./-]+)"></script>\n', page)
    resources = {}
    for file in sorted((ROOT / 'assets').rglob('*')):
        if file.suffix not in MEDIA:
            continue
        key = file.relative_to(ROOT).as_posix()
        url = data_url(file)
        if file.parent.name in ('voice', 'toys', 'scenes'):
            resources[key] = url
        page = page.replace(key, url)

    code = ['window.embeddedFiles = ' + json.dumps(resources) + ';']
    for script in scripts:
        page = page.replace(f'  <script defer src="{script}"></script>\n', '')
        code.append((ROOT / script).read_text(encoding='utf-8'))
    if re.search(r'<script\b[^>]*\bsrc=', page):
        raise ValueError('The offline game still references an external script')
    page = page.replace('</body>', '\n'.join('<script>\n' + s + '\n</script>' for s in code) + '\n</body>')
    page = page.replace('</html>', '<!--\n' + license_text + '\n-->\n</html>')
    target = ROOT / 'standalone' / 'index.html'
    target.parent.mkdir(exist_ok=True)
    target.write_text(page, encoding='utf-8')
    return target


if __name__ == '__main__':
    print(pack())
