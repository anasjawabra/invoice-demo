import json
import re
from pathlib import Path
import pdfplumber

source = Path('C:/Users/myhuce/Downloads/IIM_Handbook_Pages_Stories_Calculations_Mappings_EN_v0.2.pdf')
out = Path('tmp/requirements-review')
out.mkdir(parents=True, exist_ok=True)
stories = []
with pdfplumber.open(source) as pdf:
    for page_index, page in enumerate(pdf.pages):
        for table in page.extract_tables():
            for row in table:
                if row and re.fullmatch(r'US-\d{3}', str(row[0] or '').strip()):
                    stories.append({'id': row[0].strip(), 'pdfPage': page_index + 1, 'story': row[1], 'acceptance': row[2], 'draftStatus': row[3], 'extraCells': row[4:]})
ids = [s['id'] for s in stories]
assert len(ids) == len(set(ids)), 'duplicate definition rows'
(out / 'stories.json').write_text(json.dumps(stories, ensure_ascii=False, indent=2), encoding='utf-8')
for story in stories:
    print(story['id'], 'p'+str(story['pdfPage']), re.sub(r'\s+', ' ', story['story'] or ''), '|', re.sub(r'\s+', ' ', story['draftStatus'] or ''))
print('TOTAL', len(stories))
