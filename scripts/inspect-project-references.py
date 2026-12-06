import hashlib
import json
from pathlib import Path
from pypdf import PdfReader
import openpyxl

root = Path('C:/Users/myhuce/Downloads')
out = Path('tmp/project-references')
out.mkdir(parents=True, exist_ok=True)
names = [
    'DRAFT - IIM_Databank_Data_Requirements_Mapping_v0_2.xlsx',
    '20260512 - AI Foundations - Workshop #1 - UX_UI (2).pdf',
    '20260928_Solutions Assessment (1).pdf',
    'IIM_Handbook_Pages_Stories_Calculations_Mappings_EN_v0.2.pdf',
]
manifest = []
for index, name in enumerate(names):
    path = root / name
    record = {'file': str(path), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}
    if path.suffix == '.pdf':
        reader = PdfReader(path)
        record['pages'] = len(reader.pages)
        pages = [{'page': n + 1, 'text': page.extract_text() or ''} for n, page in enumerate(reader.pages)]
        (out / f'{index}-pages.json').write_text(json.dumps(pages, ensure_ascii=False, indent=2), encoding='utf-8')
        (out / f'{index}-text.txt').write_text('\n\n'.join(f"PAGE {p['page']}\n{p['text']}" for p in pages), encoding='utf-8')
        print(name, 'pages:', len(pages), '\n', pages[0]['text'][:1800])
    else:
        wb = openpyxl.load_workbook(path, read_only=True, data_only=False)
        sheets = []
        for sheet in wb:
            rows = [{'row': n + 1, 'cells': list(row)} for n, row in enumerate(sheet.iter_rows(values_only=True)) if any(c is not None for c in row)]
            sheets.append({'name': sheet.title, 'maxRow': max((r['row'] for r in rows), default=0), 'maxColumn': max((len(r['cells']) for r in rows), default=0), 'rows': rows})
            print('SHEET', sheet.title, sheet.max_row, sheet.max_column, json.dumps(rows[:3], ensure_ascii=False, default=str)[:1600])
        record['sheets'] = [{'name': s['name'], 'rows': s['maxRow'], 'columns': s['maxColumn']} for s in sheets]
        (out / 'workbook.json').write_text(json.dumps(sheets, ensure_ascii=False, indent=2, default=str), encoding='utf-8')
        wb.close()
    manifest.append(record)
(out / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
