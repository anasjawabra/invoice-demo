from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit
from collections import Counter
import hashlib
import json
import re
import sys
import zipfile
from PIL import Image, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/customer-evidence/2026-12-01'

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = []
        self.ids = set()
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs: self.ids.add(attrs['id'])
        for key in ['src', 'href']:
            if key in attrs: self.targets.append(attrs[key])

p = Links()
p.feed((OUT / 'index.html').read_text(encoding='utf-8'))
targets = p.targets + re.findall(r'\]\(([^)]+)\)', (OUT / 'IIM-UIUX-Acceptance-EN.md').read_text(encoding='utf-8'))
for name in ['SELF-ACCEPTANCE-EN.md','REVISION-6.md','REMAINING-CHECKS-EN.md']:
    targets += re.findall(r'\]\(([^)]+)\)', (OUT / name).read_text(encoding='utf-8'))
for target in targets:
    url = urlsplit(target)
    if url.scheme: continue
    if url.path: assert (OUT / unquote(url.path)).exists(), target
    elif url.fragment: assert url.fragment in p.ids, target
f = json.loads((OUT / 'findings.json').read_text(encoding='utf-8'))
assert Counter(x['status'] for x in f) == {'Pass': 28}
assert len(f) == len({x['id'] for x in f}) == 28
assert all(x['id'].lower() in p.ids for x in f)
manifest = json.loads((OUT / 'package-manifest.json').read_text())
images = [OUT / e['path'] for e in manifest['files'] if Path(e['path']).suffix.lower() in ['.jpg','.png']]
for path in images:
    with Image.open(path) as im: im.verify()
snapshot = json.loads((OUT / 'checks/source-snapshot.json').read_text())
for entry in snapshot['files']:
    for path in [ROOT / entry['path'], OUT / 'implementation' / entry['path']]:
        assert hashlib.sha256(path.read_bytes()).hexdigest() == entry['sha256'], path
provenance = json.loads((OUT / 'checks/r5-image-provenance.json').read_text(encoding='utf-8'))
for entry in provenance['images']:
    path = OUT / entry['path']
    assert hashlib.sha256(path.read_bytes()).hexdigest() == entry['sha256']
    if entry['origin'] == 'r5 real browser capture':
        assert entry['browser'].startswith(('Chrome extension','ChatGPT in-app browser'))
        assert entry['language'] in ['ar','en']
        with Image.open(path) as im:
            assert im.size == (entry['image_pixels']['width'],entry['image_pixels']['height'])
            raster_ratio = im.width / im.height
            css_ratio = entry['viewport']['width'] / entry['viewport']['height']
            assert abs(raster_ratio/css_ratio-1) < .025, (path,im.size,entry['viewport'])
    else:
        assert entry['finding'] in ['UI-13','UI-15','UI-18','UX-01'], entry
faults = json.loads((OUT/'checks/r5-controlled-faults.json').read_text())
assert faults['restored'] and faults['runs'][-1]['current_sha256'] == faults['original_sha256']
assert hashlib.sha256((ROOT/'src/api/investmentContractsClient.js').read_bytes()).hexdigest() == faults['original_sha256']
assert len(json.loads((OUT/'checks/r5-self-acceptance.json').read_text(encoding='utf-8'))['findings']) == 28
assert all(x['exitCode']==0 for x in json.loads((OUT/'checks/r5-results.json').read_text()))
assert 'controlled contract-' not in (OUT/'implementation.diff').read_text(encoding='utf-8')

current_results=json.loads((OUT/'checks/r6-results.json').read_text())
assert len(current_results)==9 and all(x['exitCode']==0 for x in current_results)
assert {x['check'] for x in current_results}=={'test:chartint','test:plancross','test:plansconsumers','test:plansserver','test:plansremoved','check','test:audit','build','diff-check'}
storage=json.loads((OUT/'checks/r6-storage-fallback.json').read_text())
assert storage['result']=='Pass' and len(storage['scenarios'])==4
assert [x['mode'] for x in storage['scenarios']]==['memory','tmp','memory','memory']
assert all(x['durable'] is False for x in storage['scenarios'])
assert storage['scenarios'][1]['mutationReadBack']
assert storage['scenarios'][2]['freshInstanceDoesNotRetainMutation']
assert storage['scenarios'][3]['mutationRetainedInMemory'] and storage['scenarios'][3]['blockerUnchanged']
boundary=json.loads((OUT/'checks/r6-product-unchanged.json').read_text())
assert boundary['result']=='Pass' and boundary['files_checked']==len(boundary['files'])==498
assert not boundary['changed_files'] and not boundary['added_files'] and not boundary['deleted_files']
for entry in boundary['files']: assert hashlib.sha256((ROOT/entry['path']).read_bytes()).hexdigest()==entry['sha256'],entry['path']
tests=json.loads((OUT/'checks/r6-test-remediation.json').read_text())['changed_tests']
assert len(tests)==5
assert b'\r\r\n' not in (OUT/'checks/r6-test-fixes.diff').read_bytes()
for entry in tests:
    assert hashlib.sha256((ROOT/entry['path']).read_bytes()).hexdigest()==entry['after_sha256']
    assert any(x['path']==entry['path'] for x in snapshot['files'])
assert len(json.loads((OUT/'checks/r6-self-acceptance.json').read_text(encoding='utf-8'))['findings'])==28

with zipfile.ZipFile(OUT / 'IIM-UIUX-evidence-2026-12-01-r6.zip') as archive:
    assert archive.testzip() is None
    assert len(archive.namelist()) == len(set(archive.namelist()))
    for obsolete in ['upload-size-rejection.jpg','exclusion-upload.jpg','foras-status.jpg','foras-availability-text.jpg','user-menu.jpg','chrome-login-ar.jpg','chrome-login-required-ar.jpg','invoices-table-ar.jpg','collection-en-768-open.jpg','report-scope-generated-en.jpg','new-plan-normal-entry-en.jpg']:
        assert f'evidence/after/{obsolete}' not in archive.namelist(), obsolete
    for entry in manifest['files']:
        assert len(archive.read(entry['path'])) == entry['bytes']
        assert hashlib.sha256(archive.read(entry['path'])).hexdigest() == entry['sha256'], entry['path']
        assert hashlib.sha256((OUT / entry['path']).read_bytes()).hexdigest() == entry['sha256'], entry['path']
        if Path(entry['path']).suffix in ['.md','.json','.log','.html','.csv','.diff','.txt']:
            body=archive.read(entry['path']).decode('utf-8-sig',errors='replace')
            assert not re.search(r'/api/export[^\s"<>]*access_token=[A-Za-z0-9._%-]{20,}',body), entry['path']
# Review sheets are intermediate files, never customer evidence or replacement captures.
shots = sorted(p for p in images if p.parent.name == 'after')
for batch_start in range(0, len(shots), 8):
    batch = shots[batch_start:batch_start + 8]
    sheet = Image.new('RGB', (1600, 1240), '#e8edef')
    draw = ImageDraw.Draw(sheet)
    for i, path in enumerate(batch):
        x, y = (i % 4) * 400, (i // 4) * 620
        im = ImageOps.contain(Image.open(path).convert('RGB'), (388, 580))
        sheet.paste(im, (x + 6, y + 28))
        draw.text((x + 8, y + 8), path.name, fill='#152b32')
    sheet.save(ROOT / f'.test-build/iim-evidence-review-{batch_start // 8 + 1}.jpg', quality=93)
result = dict(result='Pass', revision='r6', findings=28, local_pass=28, partial=0,
              validated_link_references=len(targets), images_checked=len(images),
              source_files_verified=len(snapshot['files']), archive_crc='Pass', manifest_sha256='Pass',
              image_provenance='Pass', controlled_client_restoration='Pass', export_token_leak_check='Pass', historical_failed_suites_resolved=5, storage_fallback_scenarios=4, unchanged_product_files=498)
if '--record' in sys.argv:
    (OUT / 'checks/package-validation.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps(result, indent=2))
