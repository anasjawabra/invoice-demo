"""Close UX-09 with real Chrome evidence; preserve r7 and all product bytes."""
from pathlib import Path, PurePosixPath
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
from collections import Counter
import csv
import hashlib
import html
import json
import re
import zipfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/customer-evidence/2026-12-01'
DEST = OUT / 'recheck-8'
ARCHIVE = OUT / 'IIM-UIUX-evidence-2026-12-01-r8.zip'
sha = lambda data: hashlib.sha256(data).hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def main():
    previous = OUT / 'IIM-UIUX-evidence-2026-12-01-r7.zip'
    with zipfile.ZipFile(previous) as prior:
        assert prior.testzip() is None
        findings = json.loads(prior.read('findings.json'))
        assert Counter(x['result'] for x in findings) == {'Pass': 27, 'Partial': 1}
        snapshot = json.loads(prior.read('prior-r6/checks/source-snapshot.json'))
        product = json.loads(prior.read('prior-r6/checks/r6-product-unchanged.json'))
        for entry in snapshot['files'] + product['files']:
            assert sha((ROOT / entry['path']).read_bytes()) == entry['sha256'], entry['path']
        current = {p.relative_to(ROOT).as_posix(): sha(p.read_bytes())
                   for top in ['src', 'server', 'api', 'public']
                   for p in (ROOT / top).rglob('*') if p.is_file() and '.data' not in p.relative_to(ROOT).parts}
        assert current == {e['path']: e['sha256'] for e in product['files']}
        assert len(current) == 498 and len(snapshot['files']) == 51
        for item in prior.infolist():
            rel = PurePosixPath(item.filename)
            assert not rel.is_absolute() and '..' not in rel.parts and ':' not in item.filename
            target = DEST / 'prior-r7' / item.filename
            target.parent.mkdir(parents=True, exist_ok=True)
            if not item.is_dir(): target.write_bytes(prior.read(item.filename))
    faults = json.loads((DEST / 'controlled-faults.json').read_text(encoding='utf-8'))
    assert faults['restored'] and faults['history'][-1]['action'] == 'restore'
    assert sha((ROOT / 'src/api/investmentContractsClient.js').read_bytes()) == faults['original_sha256']
    checks = json.loads((DEST / 'check-results.json').read_text(encoding='utf-8'))
    assert len(checks) == 3 and all(x['exitCode'] == 0 for x in checks)
    testlog = (DEST / 'audit-tests.log').read_text(encoding='utf-8-sig')
    for text in ['6 audit remediation regression checks passed.', '15 offline acceptance groups passed.', '8 contract error markup cases passed.']:
        assert text in testlog
    assert 'no undefined identifiers' in (DEST / 'source-check.log').read_text(encoding='utf-8-sig')
    shots = json.loads((DEST / 'observations.json').read_text(encoding='utf-8'))
    assert len(shots) == len({x['name'] for x in shots}) == 14
    provenance = []
    for shot in shots:
        path = DEST / 'screenshots' / (shot['name'] + '.jpg')
        assert sha(path.read_bytes()) == shot['sha256']
        assert shot['browser'] == 'Chrome extension' and shot['lang'] == 'ar'
        assert shot['viewport'] == {'height': 765, 'width': 1440}
        text = (DEST / (shot['name'] + '.txt')).read_text(encoding='utf-8')
        if shot['name'].startswith(('06-', '08-')):
            assert shot['retry'] == [{'disabled': False, 'text': 'إعادة المحاولة'}]
            assert 'تعذّر تحميل الصفحة' in text
        else:
            assert not shot['retry'] and 'تعذّر تحميل الصفحة' not in text
        if shot['search']:
            assert shot['search'] == [{'value': 'DEMO-CT-2026-003'}]
            assert 'q=DEMO-CT-2026-003' in shot['url']
        with Image.open(path) as image:
            pixels = dict(width=image.width, height=image.height)
            image.verify()
        provenance.append(dict(**shot, path=path.relative_to(DEST).as_posix(), image_pixels=pixels))
    write_json(DEST / 'image-provenance.json', provenance)
    write_json(DEST / 'source-boundary.json', dict(result='Pass', unchanged_product_files=498,
        unchanged_archived_source_files=51, r6_source_snapshot_sha256=snapshot['snapshot_sha256'],
        previous_archive_sha256=sha(previous.read_bytes()), changed_product_files=[], added_product_files=[], deleted_product_files=[],
        final_contract_client_sha256=faults['original_sha256'], temporary_fault_restored_exactly=True,
        permanent_product_or_test_edits=False, scope='Only evidence and packaging support were added. Approved S1-S5 decisions and all final product/test bytes are unchanged.'))
    for finding in findings:
        finding['evidence_revision'] = 'r7 retained; unchanged source verified'
    ux09 = next(f for f in findings if f['id'] == 'UX-09')
    ux09.update(result='Pass', evidence_revision='r8 fresh actual Chrome',
        evidence=[x['name'] for x in shots],
        observed='Actual Chrome: search DEMO-CT-2026-003 -> click its visible number -> details and 12 payments -> breadcrumb return retains the same query and one result. Browser Back also retains the query. Controlled list and detail load failures show an explanation/Retry; one actual Retry recovers each, and the recovered detail returns to the searched list. The temporary client was restored byte-for-byte and normal search/click/back was repeated successfully.',
        limit='Local Arabic demo flow in actual Chrome at native 1440x765 CSS viewport. Browser version was not exposed. Failures were temporary client exceptions, not a real server/network outage or production test. No source fault remains. Other 27 findings retain r7 results with the same product source. Full npm chain/live Furas/production deployment/customer sign-off are not claimed.')
    assert Counter(f['result'] for f in findings) == {'Pass': 28}
    write_json(DEST / 'findings.json', findings)
    with (DEST / 'finding-register.csv').open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=['id', 'audit_page', 'result', 'evidence_revision', 'title', 'observed', 'limit'])
        writer.writeheader(); writer.writerows({k: f[k] for k in writer.fieldnames} for f in findings)
    build_reports(findings, shots)
    package(previous, shots)


def build_reports(findings, shots):
    esc = html.escape
    pdf = 'prior-r7/prior-r6/source-audit.pdf'
    intro = f'''# IIM UI/UX PDF acceptance record - revision 8

**1 December 2026 (Asia/Shanghai): 28 local Pass / 0 Partial for the 19 UI + 9 UX findings.** UX-09 is now closed by a fresh actual-Chrome run. The other 27 results are retained from r7 against verified unchanged source; they were not re-exercised in r8.

This is an evidence-only closure. No permanent product or test edits, page-scope expansion, business-data changes or deployment occurred. All 498 product files and all 51 archived source files match the prior snapshot. The temporary fault client was restored byte-for-byte before final browser checks and automated validation. [Boundary proof](source-boundary.json) - [fault/restoration history](controlled-faults.json) - [temporary test patch](controlled-fault.diff).

The original [invoice audit PDF]({pdf}) defines acceptance. The other project's QPG evidence is a format reference only. Local Pass concerns the cited property/scenario, not customer sign-off, production certification or full DGA adoption. The earlier [r7 review](prior-r7/index.html), including its former UX-09 Partial, is preserved verbatim as history and superseded for UX-09 by this record.

## UX-09 - actual Chrome steps completed

1. **Normal original client:** enter Investment contracts, search `DEMO-CT-2026-003` and verify one result; click the visible contract number to reach details and the12-payment section. No direct detail URL was used to substitute for the click.
2. **Return:** use the Contracts breadcrumb, confirm the same search value, query URL and one-result list. Reopen by number and use browser Back; the query remains. Explicit Clear filters is visible.
3. **Controlled list failure:** begin from the unfiltered list and make the named query fail once. The visible error heading and Retry explain the failed load; the query remains. Last successful rows may remain under the error until retry succeeds. Click Retry once; the error disappears and exactly the searched result returns.
4. **Controlled detail failure:** click the searched contract number while its two initial mount calls reject (React StrictMode). The detail route shows the error explanation, Retry and return links. Click Retry once; contract information and all 12 payments return. The breadcrumb again preserves the searched list.
5. **Exact restoration:** restore the original client, reload it, and repeat the real number-click/details/breadcrumb route successfully. Final client SHA-256 is `a308428c4cdd65b2d985beada50a26dc177731a0f7c983fdb8d0faa92635cc52`.

The 14 new frames are original screenshots from actual Chrome via its extension, Arabic RTL, native 1440x765 CSS viewport. The screenshot API returns its own raster dimensions, recorded separately in [capture provenance](image-provenance.json). No UI screenshot was generated, edited or annotated. Independently captured static states can have identical hashes because their pixels are identical; each action/time and DOM state is separately recorded. [Browser observations](observations.json). The temporary audit tab was closed; no viewport override was used.

Failure screenshots are explicitly controlled tests: the existing local contract-data client was temporarily made to throw named exceptions. They are not proof of a live API/network outage. The real page error/Retry handlers were used, without replacing the rendered UI or the Retry action. Only the synthetic target query/detail was affected. No fault, browser setting or changed permission remains in the delivered source.

## Automated checks and scope boundary

After exact restoration: [audit suite](audit-tests.log) passed 6 behavioural groups, 15 offline acceptance groups and 8 contract-error markup cases; [source check](source-check.log) reported no undefined identifiers; [whitespace check](diff-check.log) passed. [Command results](check-results.json). SSR fixtures emit expected layout-effect warnings retained in the log.

All 498 product files and the 51-file archived source snapshot match. The r6 test-remediation/four storage-fallback results remain [historical evidence](prior-r7/prior-r6/REVISION-6.md); neither those suites nor the full npm chain were rerun in r8. S1-S5 remain as approved. No plan, role or exclusions were saved/applied in this round.

## Current 28-item register

| Finding | PDF page | Local result | Evidence basis |
|---|---|---|---|
'''
    md = intro + '\n'.join(f"| [{f['id']}](#{f['id'].lower()}) | {f['audit_page']} | {f['result']} | {f['evidence_revision']} |" for f in findings) + '\n'
    cards = []
    for finding in findings:
        fid = finding['id']
        md += f'\n<a id="{fid.lower()}"></a>\n\n## {fid} - {finding["title"]} - Pass\n\n'
        md += f'**Evidence basis:** {finding["evidence_revision"]}. [Original PDF p.{finding["audit_page"]}]({pdf}#page={finding["audit_page"]}).\n\n**Observed:** {finding["observed"]}\n\n**Limits:** {finding["limit"]}\n\n'
        if fid == 'UX-09':
            selected = finding['evidence']
            prefix = 'screenshots/'
            extra = ''
        else:
            selected = finding['evidence'][:1]
            prefix = 'prior-r7/screenshots/'
            extra = f'<p><a href="prior-r7/index.html#{fid.lower()}">Full r7 screenshots and measurements</a></p>'
            md += f'[Full retained r7 evidence](prior-r7/index.html#{fid.lower()}).\n\n'
        figures = []
        for name in selected:
            path = prefix + name + '.jpg'
            md += f'![{fid}: {name}]({path})\n\n'
            caption = name
            if fid == 'UX-09': caption += ' - fresh actual Chrome'
            figures.append(f'<figure><a href="{path}"><img loading="lazy" src="{path}" alt="{esc(caption)}"></a><figcaption>{esc(caption)}</figcaption></figure>')
        cards.append(f'<article id="{fid.lower()}"><h2>{fid} - {esc(finding["title"])} <small>Pass</small></h2><p><b>{esc(finding["evidence_revision"])}</b> - <a href="{pdf}#page={finding["audit_page"]}">PDF p.{finding["audit_page"]}</a></p><p><b>Observed:</b> {esc(finding["observed"])}</p><p><b>Limits:</b> {esc(finding["limit"])}</p>{extra}<div class="shots">{"".join(figures)}</div></article>')
    (DEST / 'IIM-UIUX-Acceptance-EN.md').write_text(md, encoding='utf-8')
    nav = ' '.join(f'<a href="#{f["id"].lower()}">{f["id"]}</a>' for f in findings)
    # Show the newly closed finding first; preserve the standard ID order below it.
    uxcard = cards.pop()
    body = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IIM UI/UX evidence - revision8</title>
<style>*{{box-sizing:border-box}}body{{margin:0;background:#f3f5f6;color:#172b32;font:16px/1.6 system-ui,Segoe UI,Arial}}header{{background:#124737;color:white;padding:32px max(20px,calc((100vw - 1180px)/2))}}header a{{color:#d7f9e9}}main{{max-width:1220px;margin:auto;padding:20px}}article,section{{background:white;border:1px solid #d6e0e4;border-radius:8px;padding:24px;margin-bottom:24px}}h1{{font-size:34px;line-height:1.3}}h2{{font-size:23px}}small{{font-size:16px;color:#067647}}a{{color:#096647;overflow-wrap:anywhere}}nav{{display:flex;flex-wrap:wrap;gap:12px 20px}}.shots{{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}}figure{{margin:0}}img{{width:100%;height:auto;border:1px solid #d6e0e4}}figcaption{{font-size:13px}}@media(max-width:650px){{.shots{{grid-template-columns:1fr}}main{{padding:10px}}article,section{{padding:16px}}}}@media print{{article{{break-before:page}}}}</style>
<header><p>INTELLIBILL - CUSTOMER EVIDENCE - 1 DECEMBER 2026 - REVISION 8</p><h1>28 local Pass / 0 Partial</h1><p>UX-09 closed in actual Chrome: number click, details/payments, return and list/detail failure Retry.</p><p><a href="IIM-UIUX-Acceptance-EN.md">Full English record</a> - <a href="{pdf}">Original PDF</a> - <a href="finding-register.csv">Current register</a></p></header><main>
<section><h2>UX-09 closure and evidence boundary</h2><p>The 14 fresh Chrome frames below complete the former r7 verification gap. The other 27 findings retain their r7 evidence against verified unchanged source; they were not re-exercised in this revision.</p><ol><li>Search DEMO-CT-2026-003: one result. Click its visible number: details and 12 payments open.</li><li>Breadcrumb return and browser Back preserve the query and one-result list.</li><li>Controlled list failure: explanation/Retry visible; one Retry restores the searched result.</li><li>Controlled detail failure: explanation/Retry/return links visible; one Retry restores details and payments. Return still preserves search.</li><li>Temporary client restored byte-for-byte. Original search/click/back repeated successfully.</li></ol>
<p><b>No permanent product or test edits.</b> All 498 product files and all 51 archived source files match. S1-S5 remain as approved. The temporary exceptions exercised existing page handlers; no page or business rule was changed. Failures are controlled local-client tests, not a live server/network outage.</p><p>Fresh screenshots: actual Chrome extension, Arabic RTL, native 1440x765 CSS viewport; no viewport override. Every screenshot has its capture time, URL, state and hash. Original static states can produce identical pixels/hashes. The temporary audit tab was closed.</p><p><a href="source-boundary.json">Final source boundary</a> - <a href="controlled-faults.json">Fault/restoration history</a> - <a href="controlled-fault.diff">Temporary test patch</a> - <a href="observations.json">Browser observations</a> - <a href="image-provenance.json">Image provenance</a></p>
<p>After restoration, audit suite (6 behavioural + 15 offline + 8 error-markup cases), source check and whitespace check passed. <a href="check-results.json">Current command results</a>. Full npm chain and r6 storage suites were not rerun. <a href="prior-r7/index.html">Unmodified r7 history</a> retains the former Partial for traceability; this current record supersedes it for UX-09. Local Pass is not customer sign-off, full DGA adoption, live Furas certification or production deployment.</p><nav>{nav}</nav></section>{uxcard}{''.join(cards)}</main></html>'''
    (DEST / 'index.html').write_text(body, encoding='utf-8')
    (DEST / 'README.txt').write_text('IIM customer evidence - revision8 - 1 December2026\nExtract the full ZIP and open index.html.\nCurrent result:28 local Pass/0 Partial. UX-09 freshly completed in actual Chrome with14 new screenshot frames. Other27 findings retain source-matched r7 results.\nRead IIM-UIUX-Acceptance-EN.md for completed steps, controlled-failure method, restoration and evidence limits.\nNo permanent page/product/test change; no deployment. Prior r7 and nested r6 are preserved historical records.\n', encoding='utf-8')


def package(previous, shots):
    class Links(HTMLParser):
        def __init__(self): super().__init__(); self.links = []; self.ids = set()
        def handle_starttag(self, tag, attrs):
            attrs = dict(attrs)
            if 'id' in attrs: self.ids.add(attrs['id'])
            self.links += [attrs[k] for k in ['href', 'src'] if k in attrs]
    parser = Links(); parser.feed((DEST / 'index.html').read_text(encoding='utf-8'))
    links = parser.links + re.findall(r'\]\(([^)]+)\)', (DEST / 'IIM-UIUX-Acceptance-EN.md').read_text(encoding='utf-8'))
    for link in links:
        url = urlsplit(link)
        if url.scheme: continue
        if url.path: assert (DEST / unquote(url.path)).is_file(), link
        elif url.fragment: assert url.fragment in parser.ids, link
    assert len(parser.ids) == 28
    result = dict(revision='r8', package_validation='Pass', local_finding_pass=28, local_finding_partial=0,
                  newly_closed_finding='UX-09', new_actual_chrome_frames=14,
                  retained_finding_results=27, retained_revision='r7', product_files_unchanged=498,
                  archived_source_files_unchanged=51, temporary_fault_restoration='Pass',
                  current_check_commands_passed=3, validated_link_references=len(links),
                  previous_archive_sha256=sha(previous.read_bytes()),
                  review_date='2026-12-01', timezone='Asia/Shanghai')
    write_json(DEST / 'validation.json', result)
    paths = sorted(p for p in DEST.rglob('*') if p.is_file() and p != DEST / 'package-manifest.json')
    manifest = dict(revision='r8', created_at_utc=datetime.now(timezone.utc).isoformat(),
                    files=[dict(path=p.relative_to(DEST).as_posix(), bytes=p.stat().st_size, sha256=sha(p.read_bytes())) for p in paths])
    write_json(DEST / 'package-manifest.json', manifest)
    paths.append(DEST / 'package-manifest.json')
    with zipfile.ZipFile(ARCHIVE, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for path in paths:
            data = path.read_bytes()
            if path.suffix.lower() in ['.json', '.md', '.txt', '.log', '.html', '.csv', '.diff']:
                assert not re.search(rb'/api/export[^\s"<>]*access_token=[A-Za-z0-9._%-]{20,}', data), path
            archive.writestr(path.relative_to(DEST).as_posix(), data)
    with zipfile.ZipFile(ARCHIVE) as archive, zipfile.ZipFile(previous) as prior:
        assert archive.testzip() is None
        assert len(archive.namelist()) == len(set(archive.namelist())) == len(paths)
        for entry in manifest['files']:
            data = archive.read(entry['path'])
            assert len(data) == entry['bytes'] and sha(data) == entry['sha256']
        assert all(archive.read('prior-r7/' + name) == prior.read(name) for name in prior.namelist())
    print(json.dumps(dict(**result, archive_files=len(paths), archive_bytes=ARCHIVE.stat().st_size,
                          archive_sha256=sha(ARCHIVE.read_bytes())), indent=2))


if __name__ == '__main__':
    main()
