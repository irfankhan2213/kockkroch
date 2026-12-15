"""Prepare an unpublished Shopify review archive using the merchant's studio assets.

Run with python3 scripts/package-review.py /path/to/new-output-directory
No store access, admin links, product mutations or publication are involved.
"""
from pathlib import Path
import json
import re
import shutil
import sys
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
THEME_DIRS = ('assets', 'blocks', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates')
PIECES = {
    'k001': ('Relaxed Crewneck', 'Relaxed fit', 'origin-studio',
             'The mirrored K sits at the centre of the chest, with “Fearless from origin” printed just below. A relaxed shoulder and ribbed hem give the crewneck its easy shape.'),
    'k002': ('Relaxed Hoodie', 'Relaxed fit', 'ink',
             'A roomy pullover with a kangaroo pocket. Artwork wraps from the hood to the sleeve, with red accents against the larger graphic on the back.'),
    'k003': ('Regular Hoodie', 'Regular fit', 'pocket',
             'A tonal insect graphic fills the back of this regular-fit pullover. The front keeps a low profile with a chest wordmark and a kangaroo pocket.'),
    'k005': ('Regular Zip Hoodie', 'Regular fit', 'zip',
             'A full-length zip, a shield at the chest and a red statement on the upper sleeve. Look for the insect and signature near the hem and the script across the back.'),
}
LAUNCH = tuple(PIECES)


def gallery(code):
    name, fit, film, description = PIECES[code]
    image_root = 'shopify://shop_images/'
    if code == 'k005':
        images = ['k005-studio-' + view + '.jpg' for view in ('front', 'back', 'zipper-detail')]
    else:
        images = [f'kock-kroch-studio-{code}-{view}.webp' for view in ('front', 'back', 'detail')]
    if code == 'k001':
        images[0] = 'kk-k001-origin-front.jpg'
    return dict(name=name, fit=fit, description=description + ' Black · 340 GSM fleece · 60/40 blend.',
                front=image_root + images[0], back=image_root + images[1], detail=image_root + images[2],
                film=f'shopify://files/videos/kk-{code}-{film}.mp4')


def review(output):
    if output == ROOT or ROOT in output.parents:
        raise SystemExit('Use a new directory outside the theme.')
    output.mkdir(parents=True, exist_ok=False)
    theme = output / 'theme'
    for folder in THEME_DIRS:
        shutil.copytree(ROOT / folder, theme / folder, ignore=shutil.ignore_patterns('.*'))

    def read(path):
        source = (theme / path).read_text()
        return json.loads(source[source.index('{'):])

    def write(path, data):
        (theme / path).write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')

    config = read('config/settings_data.json')
    config['current']['launch_studio_review'] = True
    home = read('templates/index.json')
    product = read('templates/product.json')
    sections = home['sections']
    for name in ('styles', 'drop'):
        sections[name].update(blocks={}, block_order=list(LAUNCH))
    for code in PIECES:
        piece = gallery(code)
        product['sections']['main']['settings']['studio_film_' + code] = piece['film']
        write(f'templates/collection.{code}.json', {
            'sections': {'main': {'type': 'launch-review-piece', 'settings': piece}}, 'order': ['main']
        })
        if code in LAUNCH:
            config['current'][f'launch_nav_{code}_photo'] = piece['front']
            for name in ('styles', 'drop'):
                settings = dict(title=code.upper() + ' ' + piece['name'], fit=piece['fit'])
                if name == 'styles':
                    settings.update(image=piece['detail'])
                else:
                    settings.update(image=piece['front'], back=piece['back'])
                sections[name]['blocks'][code] = {'type': 'review_product', 'settings': settings}
    header = read('sections/header-group.json')
    header['sections']['header_section']['blocks']['header-menu']['settings']['menu'] = 'launch-studio-nav'
    footer = read('sections/footer-group.json')
    footer['sections']['footer']['settings']['menu'] = 'launch-studio-nav'
    write('templates/collection.json', {'sections': {'main': sections['drop']}, 'order': ['main']})
    cart = read('templates/cart.json')
    for section_id, item in list(cart['sections'].items()):
        if item['type'] == 'product-list':
            cart['sections'][section_id] = sections['drop']
    write('templates/cart.json', cart)
    write('sections/header-group.json', header)
    write('sections/footer-group.json', footer)
    write('config/settings_data.json', config)
    write('templates/index.json', home)
    write('templates/product.json', product)

    for key in ('drop', 'styles', 'lookbook'):
        if sections[key]['block_order'] != list(LAUNCH):
            raise ValueError(f'Wrong studio lineup in {key}')
    files = sorted(file for file in theme.rglob('*') if file.is_file())
    for file in files:
        if not file.stat().st_size:
            raise ValueError(f'Empty file: {file.name}')
        if re.search(rb'preview_key=|products_preview|preview_theme_id=|shopifypreview[.]com', file.read_bytes()):
            raise ValueError(f'Private preview URL in {file.name}')
    archive = output / 'KOCK-KROCH-Studio-Review.zip'
    with ZipFile(archive, 'w', compression=ZIP_DEFLATED, compresslevel=7) as bundle:
        for file in files:
            bundle.write(file, file.relative_to(theme))
    with ZipFile(archive) as bundle:
        if bundle.testzip():
            raise ValueError('Corrupted review archive')
    print(f'{len(files)} files in {archive}')


if __name__ == '__main__':
    review(Path(sys.argv[1]).resolve())
