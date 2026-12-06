"""Package a fresh PDF review separately from the preserved r6 record.

This script never controls a browser or mutates product files. Screenshot bytes
are real captures saved by CUA; r6 is retained verbatim under prior-r6/.
"""
from pathlib import Path, PurePosixPath
from collections import Counter
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import csv
import hashlib
import html
import json
import re
import zipfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/customer-evidence/2026-12-01'
DEST = OUT / 'recheck-7'
ARCHIVE = OUT / 'IIM-UIUX-evidence-2026-12-01-r7.zip'
AUDIT = Path('E:/AppData/WeChat/xwechat_files/wxid_wgort6jlrh3122_6a45/msg/file/2026-12/Intelligent Invoice Management - UI-UX-Audit.pdf')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def main():
    fresh = json.loads((ROOT / 'scripts/iim-uiux-r7-review.json').read_text(encoding='utf-8'))
    shots = json.loads((DEST / 'observations.json').read_text(encoding='utf-8'))
    oldzip = OUT / 'IIM-UIUX-evidence-2026-12-01-r6.zip'
    assert len(fresh) == len({x['id'] for x in fresh}) == 28
    assert Counter(x['result'] for x in fresh) == {'Pass': 27, 'Partial': 1}
    assert next(x for x in fresh if x['id'] == 'UX-09')['result'] == 'Partial'
    with zipfile.ZipFile(oldzip) as prior:
        assert prior.testzip() is None
        old = json.loads(prior.read('findings.json'))
        snapshot = json.loads(prior.read('checks/source-snapshot.json'))
        boundary = json.loads(prior.read('checks/r6-product-unchanged.json'))
        assert len(snapshot['files']) == 51 and len(boundary['files']) == 498
        for entry in snapshot['files'] + boundary['files']:
            assert digest(ROOT / entry['path']) == entry['sha256'], entry['path']
        current = {}
        for top in ['src', 'server', 'api', 'public']:
            for path in (ROOT / top).rglob('*'):
                if path.is_file() and '.data' not in path.relative_to(ROOT).parts:
                    current[path.relative_to(ROOT).as_posix()] = digest(path)
        assert current == {x['path']: x['sha256'] for x in boundary['files']}
        assert hashlib.sha256(prior.read('source-audit.pdf')).hexdigest() == digest(AUDIT)
        for entry in prior.infolist():
            rel = PurePosixPath(entry.filename)
            assert not rel.is_absolute() and '..' not in rel.parts and ':' not in entry.filename
            target = DEST / 'prior-r6' / entry.filename
            target.parent.mkdir(parents=True, exist_ok=True)
            if not entry.is_dir():
                target.write_bytes(prior.read(entry.filename))
    byid = {x['id']: x for x in old}
    byname = {x['name']: x for x in shots}
    assert len(shots) == len(byname) == 44
    provenance = []
    for shot in shots:
        path = DEST / 'screenshots' / (shot['name'] + '.jpg')
        assert digest(path) == shot['sha256'], path
        with Image.open(path) as im:
            pixels = dict(width=im.width, height=im.height)
            im.verify()
        provenance.append(dict(path=path.relative_to(DEST).as_posix(), sha256=shot['sha256'],
                               image_pixels=pixels, browser=shot['browser'],
                               viewport=shot['viewport'], url=shot['url'], language=shot['lang'], note=shot['note']))
    for row in fresh:
        original = byid[row['id']]
        row.update(title=original['title'], audit_page=original['audit_page'],
                   click_path=original['click_path'], sources=original['sources'])
        assert row['evidence'] and all(x in byname for x in row['evidence'])
    unchanged = dict(result='Pass', compared_to='Preserved r6 package/source manifest',
                     product_files=498, source_snapshot_files=51,
                     changed_product_files=[], added_product_files=[], deleted_product_files=[],
                     r6_archive_sha256=digest(oldzip), r6_source_snapshot_sha256=snapshot['snapshot_sha256'],
                     original_pdf_sha256=digest(AUDIT),
                     source_checks='All 51 archived snapshot files and all 498 product files match; product path set also matches.',
                     checks_reused='Nine successful r6 commands and four storage scenarios are historical retained results, not rerun in r7.',
                     no_implementation_edit_this_review=True)
    write_json(DEST / 'source-boundary.json', unchanged)
    write_json(DEST / 'image-provenance.json', provenance)
    write_json(DEST / 'findings.json', fresh)
    with (DEST / 'finding-register.csv').open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=['id', 'audit_page', 'result', 'title', 'observed', 'limit'])
        writer.writeheader()
        writer.writerows({k: r[k] for k in writer.fieldnames} for r in fresh)
    intro = '''# IIM PDF self-review - revision 7

**1 December 2026 (Asia/Shanghai). Fresh local review: 27 Pass / 1 Partial across the PDF's 19 UI and 9 UX findings. No new implementation omission or unapproved scope expansion was confirmed. UX-09 is a fresh Chrome verification gap, not a proven new application defect.**

This revision adds 44 real screenshot frames and the current review only. All 498 product source/asset files and all 51 files in the r6 source snapshot match the preserved r6 package. No product code or tests were edited, no controlled source faults were introduced, and no deployment was performed. [Boundary proof](source-boundary.json).

The original [invoice PDF](prior-r6/source-audit.pdf) defines the scope. The other project's QPG package is only a formatting reference. The PDF appendix's adoption/scoring description is not a request for a new platform-wide redesign or a claim of DGA certification.

**Read this revision first.** The [prior r6 report](prior-r6/index.html) is retained verbatim as a historical record. Its 28-Pass conclusion belongs to that earlier evidence run. It does not turn the incomplete current Chrome retest into a fresh Pass. Historical r5 Chrome navigation/Retry and r6 test/storage evidence remain available there.

## Fresh flow review

1. **Login:** actual Chrome Arabic desktop fields/button, blank required messages and distinct invalid-credentials error; English 390 px geometry. English blank-submit was attempted but not established, so that frame is dimensions-only.
2. **Dashboard:** selected navigation, labelled source, metric typography at 1440/768/390 px, Map/Table switch and restore.
3. **Invoices and enforcement:** regular-cell text, tags, both named alerts, left-pointing Arabic navigation, actual seven-page invoice first/middle/last navigation, and 768 px row expand/collapse.
4. **Roles and saved plan:** the exact Create-role and Edit-plan examples from the PDF; switch off/on/Space/protected-disabled states and radio selected/unselected dimensions. Forms were cancelled without saving.
5. **Sources and upload:** consistent Furas available-demo/live-off description; upload instructions closed/open using Enter; actual format/row guidance; official sample preview then Cancel; 2,001-row rejection. No exclusions were applied.
6. **New plan:** creation opens directly, explicit preview after committed valid inputs, achieved-target hypotheses for SAR1 million, discarded preview and stale-preview recovery. No plan was created.
7. **Smart reports:** inherited Housing Sector scope visible before Send, all-entity/source editing, scope/origin confirmation, exact Arabic specific-invoice question, explicit limitation/direct-search alternative and conversation reopening. A synthetic demo conversation was saved as part of the authorised report-flow check; no external communication occurred.
8. **Contracts:** in-app search for DEMO-CT-2026-003 -> visible number click -> details -> breadcrumb back preserves the one-result query. Fresh Chrome post-login navigation could not be completed reliably; see UX-09.

Fresh captures use the in-app browser and actual Chrome as identified per image. Arabic is the main acceptance language specified by the PDF; selected English geometry is additional coverage. The native Chrome desktop viewport was 1440x765, its mobile check390x844, and in-app responsive widths1440/768/390. The initial saved-plan English frame used the original502x713 viewport. All temporary viewport overrides were reset and the audit-created Chrome tab was closed. The original in-app tab was returned to the saved default plan.

## Scope decisions and checks

- **S1/S2:** unrelated controls retain the original36 px/13 px density and8 px small-panel token; the specifically named login/dashboard controls use40/16/4. The fresh contract search measures36/13/8.
- **S3:** the original44 px narrow/coarse-pointer touch minimum remains. Fresh mobile login/export checks support it.
- **S4:** Create-role uses the required8 px/24 px frame. The independent source dialog retains its original12 px frame. The plan side editor is not the PDF modal example.
- **S5:** guidance matches the current .xlsx/.csv and2,000-row upload policy, explicitly stating that no independent byte cap is configured. No2 MB or15 MB cap was invented.
- Approved shared-component corrections remain: selected sidebar, same-kind buttons/tables/cards/admin modals/radios/switches/pagination/switcher. No additional page redesign, backend/API/business dataset, financial formula, permission record or persistence change was made in this review.

The [nine successful r6 commands](prior-r6/checks/r6-results.json) and [four real-filesystem fallback scenarios](prior-r6/checks/r6-storage-fallback.json) are retained and source-matched. They were **not rerun in r7**. The full npm chain is not claimed green. OS ACL/chmod behaviour, production durability and live Furas connectivity are not certified.

## Acceptance evidence

Pass is limited to the named property and observed scenario, with the limits below. Partial means a required fresh browser-specific verification remains. Neither status is customer sign-off, complete DGA adoption, arbitrary language-answer accuracy or comprehensive device/accessibility coverage.

[Full DOM measurements](observations.json) - [capture hashes/provenance](image-provenance.json) - [CSV register](finding-register.csv) - [machine-readable review](findings.json).

Capture33 is an intermediate animation frame; use stable34 for UX-02. Capture41 retains the earlier invalid-credentials message; it is **not** evidence of English empty-field validation. Screenshots are original saved browser bytes, not generated, annotated or altered UI images. CSS measurements and raster dimensions are recorded independently.

| Finding | PDF page | Fresh result | Current observed scenario |
|---|---|---|---|
'''
    md = intro + '\n'.join(f"| [{r['id']}](#{r['id'].lower()}) | {r['audit_page']} | {r['result']} | {r['title']} |" for r in fresh) + '\n'
    esc = html.escape
    articles = []
    for row in fresh:
        md += f"\n<a id=\"{row['id'].lower()}\"></a>\n\n## {row['id']} - {row['title']} - {row['result']}\n\n"
        md += f"[Original PDF p.{row['audit_page']}](prior-r6/source-audit.pdf#page={row['audit_page']}).\n\n**Observed:** {row['observed']}\n\n**Limits / follow-up:** {row['limit']}\n\n"
        source_links = ', '.join(f'[{p}](prior-r6/implementation/{p})' for p in row['sources'])
        md += '**Unchanged implementation:** ' + source_links + '.\n\n'
        figures = []
        for name in row['evidence']:
            shot = byname[name]
            caption = f"{name} | {shot['browser']} | {shot['viewport']['width']}x{shot['viewport']['height']} CSS px"
            md += f'![{caption}](screenshots/{name}.jpg)\n\n'
            figures.append(f'<figure><a href="screenshots/{name}.jpg"><img loading="lazy" src="screenshots/{name}.jpg" alt="{esc(caption)}"></a><figcaption>{esc(caption)}</figcaption></figure>')
        articles.append(f'<article id="{row["id"].lower()}"><h2>{row["id"]} - {esc(row["title"])} <span class="{row["result"].lower()}">{row["result"]}</span></h2><p><a href="prior-r6/source-audit.pdf#page={row["audit_page"]}">Original PDF p.{row["audit_page"]}</a></p><p><b>Observed:</b> {esc(row["observed"])}</p><p><b>Limits / follow-up:</b> {esc(row["limit"])}</p><div class="shots">{"".join(figures)}</div></article>')
    (DEST / 'RECHECK-EN.md').write_text(md, encoding='utf-8')
    paragraphs = '''<p><b>1 December 2026 (Asia/Shanghai).</b> This fresh review covers all 19 UI and 9 UX findings against the original PDF. Pass is limited to the observed property and scenario; it is not customer sign-off or DGA certification.</p>
<p>The package contains 44 new real screenshot frames. The original PDF defines scope; the other project's QPG evidence is only a format reference.</p>
<p><b>Read this revision first.</b> The prior-r6 directory preserves the earlier record verbatim. Its 28-Pass conclusion belongs to that historical run and does not close the current Chrome retest gap.</p>'''
    nav = ' '.join(f'<a href="#{r["id"].lower()}">{r["id"]}: {r["result"]}</a>' for r in fresh)
    report = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>IIM PDF recheck - revision7</title>
<style>*{{box-sizing:border-box}}body{{margin:0;background:#f3f5f6;color:#172b32;font:16px/1.6 system-ui,Segoe UI,Arial}}header{{background:#124737;color:white;padding:32px max(20px,calc((100vw - 1180px)/2))}}header a{{color:#d7f9e9}}main{{max-width:1220px;margin:auto;padding:20px}}section,article{{background:white;border:1px solid #d6e0e4;border-radius:8px;padding:24px;margin-bottom:24px}}h1{{font-size:32px;line-height:1.3}}h2{{font-size:23px}}a{{color:#096647;overflow-wrap:anywhere}}nav{{display:flex;flex-wrap:wrap;gap:10px 20px}}.shots{{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}}figure{{margin:0}}img{{width:100%;height:auto;border:1px solid #d6e0e4}}figcaption{{font-size:13px}}.pass{{color:#067647}}.partial{{color:#a14305}}@media(max-width:650px){{.shots{{grid-template-columns:1fr}}main{{padding:10px}}article,section{{padding:16px}}}}@media print{{article{{break-before:page}}}}</style>
<header><p>INTELLIBILL - PDF RECHECK - 1 DECEMBER 2026 - REVISION 7</p><h1>27 fresh Pass / 1 Partial</h1><p>No new implementation omission or scope expansion confirmed. Fresh Chrome contract verification remains open.</p><p><a href="RECHECK-EN.md">Full English review and flow steps</a> - <a href="prior-r6/source-audit.pdf">Original PDF</a> - <a href="finding-register.csv">Register</a> - <a href="prior-r6/index.html">Historical r6 evidence</a></p></header>
<main><section><h2>Current conclusion and evidence limits</h2>{paragraphs}<p><b>UX-09:</b> In-app click/back passed; fresh Chrome post-login navigation and Retry were not completed reliably. The native window reported concurrent user input. This is a verification gap, not a confirmed new product defect. Do not reuse the old Chrome Pass as a fresh result.</p><p>All 498 product files and 51 archived source files match r6. No product or test edits were made. S1-S5 remain as approved. Nine r6 checks/four storage scenarios are historical retained results; they were not rerun here. No plan or role saved and no exclusions applied. The authorised synthetic report-flow check saved a demo conversation.</p><p>Read the full English review for individual steps, viewport details and limits. Capture 33 is a transition frame; capture 41 is mobile geometry-only, not a fresh blank-submit validation result.</p><p><a href="source-boundary.json">Source boundary</a> - <a href="observations.json">Measurements</a> - <a href="image-provenance.json">Capture hashes</a> - <a href="findings.json">28 fresh results</a></p><nav>{nav}</nav></section>{''.join(articles)}</main></html>'''
    (DEST / 'index.html').write_text(report, encoding='utf-8')
    (DEST / 'README.txt').write_text('IIM PDF review - revision7 - 1 December2026\nExtract the full ZIP, open index.html and read RECHECK-EN.md.\nFresh conclusion:27 Pass/1 Partial. UX-09 requires a reliable new Chrome contract-navigation/Retry run. No new product defect is asserted.\n44 real screenshot frames, original bytes. No implementation or test edits.\nprior-r6/ is an unchanged historical record, not the current fresh browser conclusion.\nDo not describe the nine retained r6 commands or four storage scenarios as newly run in r7.\n', encoding='utf-8')
    validate(fresh, shots, oldzip)


def validate(fresh, shots, oldzip):
    class Links(HTMLParser):
        def __init__(self):
            super().__init__(); self.links = []; self.ids = set()
        def handle_starttag(self, tag, attrs):
            attrs = dict(attrs)
            if 'id' in attrs: self.ids.add(attrs['id'])
            self.links.extend(attrs[k] for k in ['src', 'href'] if k in attrs)
    parsed = Links(); parsed.feed((DEST / 'index.html').read_text(encoding='utf-8'))
    links = parsed.links + re.findall(r'\]\(([^)]+)\)', (DEST / 'RECHECK-EN.md').read_text(encoding='utf-8'))
    for target in links:
        url = urlsplit(target)
        if url.scheme: continue
        if url.path: assert (DEST / unquote(url.path)).is_file(), target
        elif url.fragment: assert url.fragment in parsed.ids, target
    assert all(row['id'].lower() in parsed.ids for row in fresh)
    result = dict(revision='r7', result='Pass', fresh_pass=27, fresh_partial=1,
                  partial_ids=['UX-09'], screenshot_frames=44,
                  source_snapshot_files_unchanged=51, product_files_unchanged=498,
                  new_product_or_test_changes=False, validated_link_references=len(links),
                  image_hashes='Pass', r6_archive_preserved_sha256=digest(oldzip),
                  limitations='Chrome navigation/Retry not freshly verified; no full npm-chain or live Furas claim.',
                  review_date='2026-12-01', timezone='Asia/Shanghai')
    write_json(DEST / 'validation.json', result)
    paths = sorted(p for p in DEST.rglob('*') if p.is_file() and p != DEST / 'package-manifest.json')
    manifest = dict(revision='r7', created_at_utc=datetime.now(timezone.utc).isoformat(),
                    files=[dict(path=p.relative_to(DEST).as_posix(), bytes=p.stat().st_size, sha256=digest(p)) for p in paths])
    write_json(DEST / 'package-manifest.json', manifest)
    paths.append(DEST / 'package-manifest.json')
    with zipfile.ZipFile(ARCHIVE, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for path in paths:
            body = path.read_bytes()
            if path.suffix.lower() in ['.json', '.txt', '.md', '.log', '.diff', '.html', '.csv']:
                assert not re.search(rb'/api/export[^\s"<>]*access_token=[A-Za-z0-9._%-]{20,}', body), path
            z.writestr(path.relative_to(DEST).as_posix(), body)
    with zipfile.ZipFile(ARCHIVE) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist())) == len(paths)
        for entry in manifest['files']:
            body = z.read(entry['path'])
            assert len(body) == entry['bytes'] and hashlib.sha256(body).hexdigest() == entry['sha256']
    print(json.dumps(dict(**result, archive_files=len(paths), archive_bytes=ARCHIVE.stat().st_size,
                          archive_sha256=digest(ARCHIVE)), indent=2))


if __name__ == '__main__':
    main()
