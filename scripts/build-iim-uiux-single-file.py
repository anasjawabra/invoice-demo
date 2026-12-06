"""Review r8 and create a portable English Markdown with embedded real images.

Only documentary crops are made. Original PDF/browser evidence and all product
source bytes stay unchanged. The forwarding ZIP contains exactly one .md file.
"""
from pathlib import Path
from datetime import datetime, timezone
from html.parser import HTMLParser
from collections import Counter
import base64
import hashlib
import io
import json
import re
import sys
import zipfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'docs/customer-evidence/2026-12-01'
WORK = ROOT / '.test-build/final-review'
OUT = BASE / 'final-delivery'
OUT.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(WORK / 'pythondeps'))
from markdown_it import MarkdownIt

NAME = 'IIM-UIUX-Acceptance-EN'
sha = lambda data: hashlib.sha256(data).hexdigest()
clean = lambda text: str(text).translate(str.maketrans({'→':' > ', '×':' x ', '—':'-', '–':'-', '\u2011':'-', '\u00a0':' '}))

PATHS = {
    'UI-07':'Uncollected invoices and Enforcement orders > regular table data cells.',
    'UI-08':'Enforcement orders > source/review tags; invoice details > review/payment states.',
    'UI-11':'Uncollected invoices > numbered pagination > pages 1, 4 and 7.',
    'UI-17':'Saved default collection plan > Edit plan > Plan details > Scope and Period.',
}

# Context and interaction evidence beyond each primary before/after pair.
# Rectangles, where used, are exact pixels in the decoded original screenshot.
SUPPORT = {
    'UI-01':[('07-dashboard-ar',[15,65,153,130],'Dashboard export action - the second button example named by the audit.')],
    'UI-05':[('09-dashboard-768-ar',None,'Metrics at 768 CSS px.'),('10-dashboard-390-ar',None,'Metrics and touch-sized export at 390 CSS px.')],
    'UI-07':[('17-collection-table-ar',[28,500,1135,905],'The same regular-cell typography in the uncollected-invoice list.')],
    'UI-08':[('25-enforcement-ar',[1057,202,1120,258],'Sanad remains an Outlined category, separate from the Completed status meaning.')],
    'UI-09':[('23-invoice-payments-ar',[32,541,1128,750],'Payments explanation - the other audited information alert.')],
    'UI-10':[('26-enforcement-directions-ar',[27,200,387,354],'Collection uses a vertical disclosure cue because this action expands its payment table.'),('25-enforcement-ar',[48,204,129,259],'The Arabic Open action points left.')],
    'UI-11':[('18-invoice-pagination-first-ar',None,'First page selected; previous boundary disabled.'),('19-invoice-pagination-middle-ar',None,'Middle page 4 selected; bounded page-number range. The last-page primary image shows the full unobstructed result range.')],
    'UI-12':[('29-upload-closed-ar',[33,277,1127,343],'Collapsed upload-instructions header.')],
    'UI-15':[('03-role-modal-off-ar',None,'Complete Create-role frame, including body/footer; the draft was cancelled.')],
    'UI-16':[('31-upload-preview-ar',[33,400,1130,880],'Official sample: 54 accepted and 86 rejected rows, pending explicit Apply; the preview was cancelled.'),('32-upload-row-limit-ar',[31,168,1130,454],'A 2,001-row CSV is rejected at the actual 2,000-row limit.')],
    'UI-18':[('05-role-protected-ar',None,'Protected role: the user/role-management switches are checked and disabled. No permissions were saved.')],
    'UX-01':[('40-login-invalid-ar',[115,172,570,596],'A nonempty synthetic invalid submission gets a distinct incorrect-credentials error; the password is cleared.')],
    'UX-02':[('36-stale-preview-recovery-ar',None,'A stale preview URL returns to the blank creation form and disables Preview until valid inputs are committed.')],
    'UX-03':[('27-source-tahseel-ar',[768,200,1140,430],'Furas source card uses the same available-demo/live-off description.'),('27-source-tahseel-ar',[230,933,1140,984],'The footer repeats the same availability distinction.')],
    'UX-05':[('22-collection-768-open-ar',None,'Expanded 768 CSS-pixel record: one Hide details action; collapse also worked.')],
    'UX-06':[('05-chrome-browser-back-ar',[26,197,1144,580],'Actual Chrome Back also retains the same search and one result.')],
    'UX-07':[('12-report-scope-composer-ar',None,'All permitted entities and a chosen revenue source are visible before submission; typing did not itself generate a report.'),('13-report-confirmed-scope-ar',None,'The generated monthly result confirms the chosen scope/origin. An explicit empty result is valid for the selected 1 December scope.')],
    'UX-08':[('15-invoice-question-reopened-ar',None,'Reopening the conversation retains the explicit limitation and direct search link.'),('16-invoice-search-scoped-ar',None,'The direct search consumes the Riyadh/source/date/unpaid-order scope and explicitly reports no matching invoices in this scope.')],
    'UX-09':[('03-chrome-payments-ar',[24,263,1139,752],'Actual Chrome: contract payment table is reachable after clicking the number.'),('04-chrome-breadcrumb-return-ar',[26,197,1144,580],'Actual Chrome: breadcrumb returns to the single searched contract.'),('06-chrome-list-failure-ar',None,'CONTROLLED FAILURE: the list reports the failed load and offers Retry; the query remains. Cached rows may remain until successful Retry.'),('07-chrome-list-retry-success-ar',None,'AFTER ONE RETRY: list error disappears and the one searched result returns.'),('08-chrome-detail-failure-ar',None,'CONTROLLED FAILURE: the detail route exposes a clear load error, Retry and return links.'),('09-chrome-detail-retry-success-ar',None,'AFTER ONE RETRY: contract details and its 12 payments return.'),('14-chrome-restored-return-ar',None,'AFTER EXACT SOURCE RESTORATION: normal number-click/detail/breadcrumb flow was repeated; the searched result remains.')]
}


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def review_r8():
    archive = BASE / 'IIM-UIUX-evidence-2026-12-01-r8.zip'
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        manifest = json.loads(z.read('package-manifest.json'))
        assert len(z.namelist()) == len(set(z.namelist())) == 402
        for entry in manifest['files']:
            data = z.read(entry['path'])
            assert len(data) == entry['bytes'] and sha(data) == entry['sha256'], entry['path']
        findings = json.loads(z.read('findings.json'))
        expected = [f'UI-{i:02}' for i in range(1,20)] + [f'UX-{i:02}' for i in range(1,10)]
        assert [x['id'] for x in findings] == expected
        assert Counter(x['result'] for x in findings) == {'Pass':28}
        assert [x['audit_page'] for x in findings] == list(range(4,23)) + list(range(24,33))
        old = {x['id']:x for x in json.loads(z.read('prior-r7/prior-r6/findings.json'))}
        snapshot = json.loads(z.read('prior-r7/prior-r6/checks/source-snapshot.json'))
        product = json.loads(z.read('prior-r7/prior-r6/checks/r6-product-unchanged.json'))
        for entry in snapshot['files'] + product['files']:
            assert sha((ROOT / entry['path']).read_bytes()) == entry['sha256'], entry['path']
        current = {p.relative_to(ROOT).as_posix():sha(p.read_bytes())
                   for top in ['src','server','api','public'] for p in (ROOT/top).rglob('*')
                   if p.is_file() and '.data' not in p.relative_to(ROOT).parts}
        assert current == {x['path']:x['sha256'] for x in product['files']}
        assert len(current) == 498 and len(snapshot['files']) == 51
        captures = {}
        for rev, prefix in [('recheck-7','prior-r7/'),('recheck-8','')]:
            observations = json.loads(z.read(prefix+'observations.json'))
            for entry in observations:
                name = entry['name']; path = BASE/rev/'screenshots'/f'{name}.jpg'
                data = z.read(prefix+f'screenshots/{name}.jpg')
                assert sha(data) == entry['sha256'] == sha(path.read_bytes())
                with Image.open(io.BytesIO(data)) as im: im.verify()
                captures[name] = dict(**entry, path=path)
        assert len(captures) == 58
        pdf = z.read('prior-r7/prior-r6/source-audit.pdf')
        assert sha(pdf) == sha((BASE/'source-audit.pdf').read_bytes())
        original = Path('E:/AppData/WeChat/xwechat_files/wxid_wgort6jlrh3122_6a45/msg/file/2026-12/Intelligent Invoice Management - UI-UX-Audit.pdf')
        assert sha(original.read_bytes()) == sha(pdf)
        fault = json.loads(z.read('controlled-faults.json'))
        assert fault['restored'] and fault['history'][-1]['action'] == 'restore'
        assert sha((ROOT/'src/api/investmentContractsClient.js').read_bytes()) == fault['original_sha256']
        checks = json.loads(z.read('check-results.json'))
        assert len(checks) == 3 and all(x['exitCode']==0 for x in checks)
        assert all(x['exitCode']==0 for x in json.loads(z.read('prior-r7/prior-r6/checks/r6-results.json')))
        assert json.loads(z.read('prior-r7/prior-r6/checks/r6-storage-fallback.json'))['result']=='Pass'
        scope = json.loads(z.read('prior-r7/prior-r6/checks/r5-scope-check.json'))
        assert all(x['result']=='Pass' for x in scope['checks'])
    css=(ROOT/'src/styles/variables.css').read_text(encoding='utf-8')
    for required in ['--control-height: 36px','--control-font-size: 13px','--radius-sm: 8px','--control-height: 44px']:
        assert required in css
    dga=(ROOT/'src/styles/dga-components.css').read_text(encoding='utf-8')
    assert '.ds-dialog' not in dga
    policy=(ROOT/'src/data/exclusionUploadLimits.js').read_text(encoding='utf-8')
    assert 'MAX_EXCLUSION_BYTES = null' in policy and 'MAX_EXCLUSION_ROWS = 2000' in policy
    for f in findings:
        f['before']=old[f['id']]['before']; f['change']=old[f['id']]['change']
        f['click_path']=PATHS.get(f['id'],f['click_path'])
        if f['id']=='UX-06':
            f['observed']='Searching DEMO-CT-2026-003 returns one contract. Opening its visible number and returning through the breadcrumb preserves the same query, search value and one result. Actual Chrome breadcrumb return and browser Back also passed in r8. Clear filters remains explicit.'
            f['limit']='The exact PDF search/number-click/breadcrumb scenario is covered in the in-app browser and actual Chrome. Additional combinations of sorting and page/scroll positions retain source/offline coverage rather than a claim of exhaustive browser coverage.'
        if f['id']=='UI-10':
            f['observed']='Arabic forward-navigation cues on the Sanad/Efaa cards and Open links point left with direction applied once. Collection disclosure uses a vertical cue because it expands its payment table. Opening order 4901193 and returning worked.'
    return findings,captures,dict(r8_archive_sha256=sha(archive.read_bytes()),pdf_sha256=sha(pdf),
        snapshot_sha256=snapshot['snapshot_sha256'],source_snapshot_files=51,product_files=498,
        archive_manifest_entries=len(manifest['files']),archive_crc='Pass',capture_files_verified=58,
        finding_ids=28,pass_count=28,partial_count=0,temporary_fault_restored=True,
        documentation_corrections=['UI-11: actual invoice-list pagination path','UI-17: saved-plan Edit path','UX-06: removed superseded UX-09 Partial cross-reference'],
        product_changes_this_final_review=[])


def main():
    findings,captures,proof=review_r8()
    selection=json.loads((WORK/'image-selection.json').read_text(encoding='utf-8'))
    assert [x['id'] for x in selection] == [x['id'] for x in findings]
    selected={x['id']:x for x in selection}
    assets={}; refs={}; uses=[]
    def embed(data, label, source):
        digest=sha(data)
        if digest not in refs:
            key=f'image-{len(refs)+1:03}'
            refs[digest]=key
            with Image.open(io.BytesIO(data)) as im:
                w,h=im.size; fmt=im.format; im.verify()
            mime={'PNG':'image/png','JPEG':'image/jpeg'}[fmt]
            assets[key]=dict(data=data,mime=mime,sha256=digest,width=w,height=h)
        key=refs[digest]
        uses.append(dict(reference=key,label=label,**source))
        return f'![{label}][{key}]'
    def original(name, label, box=None):
        shot=captures[name]; data=shot['path'].read_bytes()
        meta=dict(origin='real browser capture',capture=name,browser=shot['browser'],
                  viewport=shot['viewport'],original_sha256=shot['sha256'],crop_pixels=box)
        if box:
            im=Image.open(io.BytesIO(data)).convert('RGB')
            assert 0<=box[0]<box[2]<=im.width and 0<=box[1]<box[3]<=im.height,(name,box,im.size)
            crop=im.crop(box); buffer=io.BytesIO();crop.save(buffer,format='PNG');data=buffer.getvalue()
        return embed(data,label,meta)
    md=f'''# INTELLIBILL - UI/UX Audit Remediation

## Final before-and-after acceptance evidence

**Review date:** 1 December 2026 (Asia/Shanghai)  
**Acceptance basis:** Intelligent Invoice Management - UI-UX-Audit, 19 UI findings and 9 UX findings.  
**Evidence baseline:** final r8 package, with r7 captures retained for unchanged components.  
**Local self-acceptance:** **28 Pass / 0 Partial**.

This document is ready to submit for customer acceptance review. All 28 original finding IDs have a corresponding change, verification result and before/after comparison. The final review identified no omitted finding or unapproved product-scope expansion. Three superseded path/status descriptions have been aligned in this final record; product behaviour and the 28 results are unchanged.

This is a single self-contained Markdown file: every displayed image is embedded, and no image folder, server, account or network connection is required to view its contents. Use a Markdown reader that permits embedded PNG/JPEG data images. Readers that block data images need the equivalent self-contained HTML edition.

### How to read the evidence

- **Before** images are crops of the original audit's observed platform screenshots, with the original audit markings retained. They are not the DGA reference examples and are not newly generated reconstructions.
- **After** images are exact crops or full frames from the real r7/r8 browser captures. Only cropping/presentation scaling is used; no UI text, colours, states or values have been retouched. Images are not displayed at a common physical pixel scale; numeric sizes below come from the recorded CSS measurements, not visual measurement of this document.
- The report is in English. Screenshots retain the Arabic RTL interface audited by the PDF. Demo values, dates, records and viewport layouts can differ from the original dated audit; such differences are not presented as financial-data corrections.
- Screenshots show states. Behavioural conclusions also use the archived interaction records, DOM/CSS measurements, source review and the listed checks. Pass is limited to the named PDF property/scenario; it is not a claim of full DGA certification or prior customer sign-off.
- The original r8 archive is preserved. This consolidated final record supersedes its three stale documentary references and places the original before images beside the verified after evidence.

### Scope retained as agreed

| Decision | Final boundary checked |
|---|---|
| S1 - control density | Scoped desktop 40 px / 16 px styling for the named login/dashboard controls; unrelated controls retain 36 px / 13 px density. Approved same-kind button corners remain 4 px. |
| S2 - general corners | The general small-panel token remains 8 px; audited controls specify their own 4 px corners. |
| S3 - touch targets | The original 44 px minimum remains for narrow/coarse-pointer controls. |
| S4 - dialog scope | Create-role uses 8 px corners / 24 px padding; the independent source dialog retains its original 12 px frame. The plan side editor is not the PDF's modal comparison. |
| S5 - real upload policy | .xlsx/.csv and the actual 2,000-row limit; the guidance explicitly states that no separate raw-file byte ceiling is configured. No example 2 MB or invented 15 MB cap is imposed. |

Shared corrections for the same approved sidebar, buttons, regular table cells, source cards, admin modal frame, pagination, radios, switches and content switcher remain intentional. No unrelated page redesign, financial formula, backend/API, bundled business dataset, permission record or persistence behaviour was changed for this final review.

### Coverage index

| Finding | PDF page | Result | Area |
|---|---|---|---|
'''
    md+='\n'.join(f"| [{f['id']}](#{f['id'].lower()}) | {f['audit_page']} | Pass | {f['title']} |" for f in findings)+'\n'
    for f in findings:
        fid=f['id']; row=selected[fid]
        before=embed((ROOT/row['before_path']).read_bytes(),f'{fid} before - original audit page {f["audit_page"]}',
                     dict(origin='original PDF observed platform crop',pdf_page=f['audit_page'],pdf_crop_points=row['pdf_crop_points'],original_sha256=proof['pdf_sha256']))
        # Check the crop against the decoded original screenshot, without resizing.
        raw=Image.open(ROOT/row['after_source_path']).convert('RGB')
        afterdata=(ROOT/row['after_path']).read_bytes()
        assert Image.open(io.BytesIO(afterdata)).convert('RGB').tobytes()==raw.crop(row['after_crop_pixels']).tobytes()
        shot=captures[row['after_name']]
        after=embed(afterdata,f'{fid} after - verified implementation',dict(origin='real browser capture crop',capture=row['after_name'],
                    browser=shot['browser'],viewport=shot['viewport'],crop_pixels=row['after_crop_pixels'],original_sha256=shot['sha256']))
        md+=f'\n---\n\n<a id="{fid.lower()}"></a>\n\n## {fid} - {f["title"]}\n\n'
        md+=f'**Local result: Pass. Original audit: page {f["audit_page"]}.**\n\n'
        for heading,key in [('Review path','click_path'),('Original finding','before'),('Change delivered','change'),('Verification result','observed')]:
            md+=f'**{heading}:** {clean(f[key])}\n\n'
        md+=f'| Before remediation - original audit p.{f["audit_page"]} | After remediation - real browser evidence |\n|---|---|\n| {before} | {after} |\n\n'
        if fid=='UX-06': md+='The left image is the original **post-return defect**: the search had cleared and 36 contracts were shown. The right image is the corrected post-return state with the same query and one result.\n\n'
        if fid=='UX-09': md+='The original non-response was established by interaction and user confirmation in the PDF, not inferred from its static image. The after image shows the detail route reached by a real contract-number click in actual Chrome. The controlled-failure frames below are verification scenarios, not unresolved defects.\n\n'
        for name,box,caption in SUPPORT.get(fid,[]):
            md+=f'**Supporting evidence:** {caption}\n\n'+original(name,f'{fid} - {caption}',box)+'\n\n'
        md+=f'**Evidence boundary:** {clean(f["limit"])}\n\n'
    md+=f'''---

<a id="final-verification"></a>

## Final verification and delivery basis

1. **Finding coverage:** exactly 19 UI IDs (UI-01 to UI-19) and 9 UX IDs (UX-01 to UX-09), mapped to the original PDF pages. Every ID has a before/after pair.
2. **Source boundary:** all 498 product source/asset files and all 51 files in the archived source snapshot still match. No product or test file was edited during this final documentary review.
3. **Chrome UX-09:** search for DEMO-CT-2026-003, visible number click, details and 12 payments, breadcrumb return and browser Back all passed. Each return retains the query and one result. Actual list and detail Retry actions recovered controlled local-client failures. The original client was restored exactly before repeating the normal flow.
4. **Checks executed in r8:** audit suite - 6 behavioural regression groups, 15 offline acceptance groups and 8 contract-error markup cases passed; source check - no undefined identifiers; whitespace check - passed. Expected SSR layout-effect warnings remain in the archived logs.
5. **Retained regression evidence:** the five formerly failing suites and the four real-filesystem storage-fallback scenarios passed in r6 against the unchanged source. Those suites and the full npm chain were not rerun in this documentary review. The storage fixtures do not assert production durability or OS ACL/chmod behaviour.
6. **Archive review:** all 402 r8 archive entries passed integrity checks; its manifest hashes and all 58 r7/r8 browser capture files were checked. Embedded images in this document were decoded and verified, and their crops were checked against their original sources.

The observed Furas mode is a local synthetic demo with live integration disabled. No live-connection certification, production deployment, complete device/accessibility matrix or arbitrary natural-language answer coverage is implied. No plan or role was saved and no exclusions were applied in the screenshot flows. An authorised synthetic demo report conversation was saved when checking report scope/reopening.

### Evidence identity

| Source | SHA-256 |
|---|---|
| Original audit PDF | `{proof['pdf_sha256']}` |
| Reviewed r8 archive | `{proof['r8_archive_sha256']}` |
| Unchanged 51-file source snapshot | `{proof['snapshot_sha256']}` |
| Restored contract client | `a308428c4cdd65b2d985beada50a26dc177731a0f7c983fdb8d0faa92635cc52` |

The audit PDF and original technical evidence remain the source records. Their hashes identify the reviewed versions; they are not external dependencies for viewing this single-file report.

### Primary capture provenance

| Finding | Original after capture | Browser | CSS viewport | Original audit page |
|---|---|---|---|---|
'''
    for f in findings:
        row=selected[f['id']]; shot=captures[row['after_name']]
        md+=f"| {f['id']} | {row['after_name']}.jpg | {shot['browser']} | {shot['viewport']['width']} x {shot['viewport']['height']} | {f['audit_page']} |\n"
    md+='\n<!-- Embedded image definitions. These are part of this file; do not remove them when forwarding. -->\n\n'
    for key,asset in assets.items():
        md+=f'[{key}]: data:{asset["mime"]};base64,{base64.b64encode(asset["data"]).decode("ascii")}\n\n'
    mdpath=OUT/(NAME+'.md');mdpath.write_text(md,encoding='utf-8')
    renderer=MarkdownIt('commonmark',{'html':True}).enable('table')
    rendered=renderer.render(md)
    htmltext='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>INTELLIBILL - final before/after acceptance evidence</title>
<style>*{box-sizing:border-box}body{margin:0;background:#edf2f1;color:#172b32;font:16px/1.65 system-ui,Segoe UI,Arial}main{max-width:1320px;margin:auto;padding:36px;background:white}h1{font-size:32px;color:#124737;line-height:1.25}h2{font-size:25px;color:#124737;line-height:1.35;scroll-margin-top:16px}h3{font-size:19px}a{color:#08704d}table{width:100%;border-collapse:collapse;margin:18px 0;table-layout:fixed}th,td{border:1px solid #cfdcd8;padding:12px;vertical-align:top;overflow-wrap:anywhere}th{background:#edf6f1;text-align:left}td img{max-width:100%;max-height:520px;width:auto;height:auto;cursor:zoom-in}img{max-width:100%;height:auto;border:1px solid #d5dfdc}p>img{max-height:720px;cursor:zoom-in}code{font-size:12px;overflow-wrap:anywhere;white-space:normal}hr{border:0;border-top:3px solid #d6e8df;margin:52px 0}dialog{padding:14px;max-width:96vw;max-height:96vh;border:0;border-radius:8px}dialog::backdrop{background:#172b32bd}dialog img{max-width:90vw;max-height:87vh;object-fit:contain;display:block;cursor:zoom-out}dialog p{margin:4px 0 10px;font-size:14px}.hint{position:sticky;top:0;padding:10px 20px;background:#124737;color:white;z-index:2}@media(max-width:700px){main{padding:16px}table{font-size:13px}td,th{padding:7px}h1{font-size:25px}}@media print{.hint,dialog{display:none}main{padding:0}h2{break-before:page}img{max-height:560px}table{break-inside:avoid}}</style>
<style>a[id]{display:block;scroll-margin-top:80px}</style>
<div class="hint">Single-file edition - all images embedded. Click an image to enlarge; click again or press Escape to close.</div><main>'''+rendered+'''</main><dialog id="zoom" aria-label="Evidence image viewer"><p id="zoom-caption"></p><img id="zoom-image" alt="Enlarged evidence"></dialog><script>const d=document.getElementById('zoom');document.querySelectorAll('main img').forEach(i=>i.addEventListener('click',()=>{document.getElementById('zoom-caption').textContent=i.alt;document.getElementById('zoom-image').src=i.src;d.showModal()}));d.addEventListener('click',()=>d.close());</script></html>'''
    htmlpath=OUT/(NAME+'.html');htmlpath.write_text(htmltext,encoding='utf-8')
    # Independently decode embedded references and check the Markdown-rendered HTML.
    class Content(HTMLParser):
        def __init__(self):super().__init__();self.images=[];self.links=[];self.ids=set()
        def handle_starttag(self,tag,attrs):
            attrs=dict(attrs)
            if tag=='img':self.images.append(attrs.get('src'))
            if tag=='a' and 'href' in attrs:self.links.append(attrs['href'])
            if 'id' in attrs:self.ids.add(attrs['id'])
    parsed=Content();parsed.feed(rendered)
    assert len(parsed.images)==len(uses)
    assert all(target.startswith('#') and target[1:] in parsed.ids for target in parsed.links)
    assert all(img and img.startswith(('data:image/png;base64,','data:image/jpeg;base64,')) for img in parsed.images)
    definitions=re.findall(r'^\[(image-\d+)\]: data:(image/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$',md,re.M)
    assert len(definitions)==len(assets)
    for key,mime,data in definitions:
        raw=base64.b64decode(data,validate=True)
        assert sha(raw)==assets[key]['sha256']
        with Image.open(io.BytesIO(raw)) as im:im.verify()
    assert len(re.findall(r'^## (?:UI|UX)-\d{2} - ',md,re.M))==28
    assert 'separately marked Partial' not in md and '/planning/new > Scope and Period' not in md
    with zipfile.ZipFile(OUT/(NAME+'.zip'),'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:z.write(mdpath,mdpath.name)
    with zipfile.ZipFile(OUT/(NAME+'.zip')) as z:
        assert z.namelist()==[mdpath.name] and z.testzip() is None and z.read(mdpath.name)==mdpath.read_bytes()
    proof.update(final_review='Pass',before_after_pairs=28,embedded_image_definitions=len(assets),
                 rendered_image_uses=len(uses),embedded_image_decode='Pass',external_image_or_file_dependencies=0,
                 markdown_render='Pass',single_markdown_zip='Pass',markdown_bytes=mdpath.stat().st_size,
                 markdown_sha256=sha(mdpath.read_bytes()),html_bytes=htmlpath.stat().st_size,
                 html_sha256=sha(htmlpath.read_bytes()),reviewed_at_utc=datetime.now(timezone.utc).isoformat())
    write_json(OUT/'final-review.json',proof)
    write_json(OUT/'image-provenance.json',[{k:v for k,v in x.items()} for x in uses])
    write_json(OUT/'final-findings.json',findings)
    print(json.dumps(proof,indent=2))


if __name__=='__main__':main()
