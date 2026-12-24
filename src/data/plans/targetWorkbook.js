import { MINISTRY_TARGET_KEY, orderedKeys, parseTarget, targetEntityName } from './monthlyTargets.js';
import { entityUniverse } from './planAccess.js';
import { ENTITIES } from '../catalog.js';

// FBC revenue workbook, target worksheet. Cadence chooses which monthly cells
// may change, never how an annual or quarterly amount should be spread.
export const SHEET = 'Dashboard Data المستهدف';
export const MONTHS = ['يناير','فبراير','مارس','ابريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
export const ITEMS = ['رسوم الأراضي البيضاء','بيع المخططات','بيع الوحدات','رسوم الاستثمار','رسوم البلدية','الجزاءات','الضيافة','التبغ','إيرادات أخرى'];
const clean = value => String(value ?? '').replace(/[أإآ]/g, 'ا').replace(/[\u064b-\u0652\u0640]/g, '').replace(/\s+/g, ' ').trim();
const aliases = new Map();
for (const e of ENTITIES) {
  for (const name of [e.ar, e.en, targetEntityName(e.en)]) aliases.set(clean(name), e.en);
}
aliases.set(clean('أمانة العاصمة المقدسة'), 'Makkah Amanah');
aliases.set(clean('أمانة منطقة المدينة المنورة'), 'Al Madinah Amanah');
// One target regardless of which internal unit recorded a revenue item.
// Retain the reporting unit only while detecting repeated source rows.
const units = new Map();
for (const [unit, names] of Object.entries({
  ministry: ['الوزارة', 'وزارة البلديات والإسكان', 'وزارة الإسكان والبلديات', 'وزارة الشؤون البلدية والقروية والإسكان', '001'],
  diwan: ['الديوان', 'الديوان العام', 'الديوان العام للوزارة', 'ديوان عام الوزارة', 'الوزارة — الديوان العام', 'Ministry headquarters'],
  housing: ['قطاع الإسكان', 'Housing Sector']
})) {
  for (const name of names) {
    units.set(clean(name), unit);
    aliases.set(clean(name), MINISTRY_TARGET_KEY);
  }
}
const templateName = key => {
  if (key === MINISTRY_TARGET_KEY) return 'الديوان العام للوزارة';
  if (key === 'Makkah Amanah') return 'أمانة العاصمة المقدسة';
  if (key === 'Al Madinah Amanah') return 'أمانة منطقة المدينة المنورة';
  return targetEntityName(key);
};
export function selectedMonths(year, cadence, slot) {
  const n = { annual:12, quarterly:3, monthly:1 }[cadence];
  if (!n || !Number.isInteger(slot) || slot < 1 || slot * n > 12) throw new Error('period');
  return Array.from({length:n}, (_,i) => year + '-' + String((slot-1)*n+i+1).padStart(2,'0'));
}

export function templateRows(scope, year, cadence, slot) {
  const selected = selectedMonths(year, cadence, slot);
  return [
    [null, null, 'المستهدف ' + year],
    ['الجهة', 'عناصر الإيرادات', ...selected.map(ym => MONTHS[Number(ym.slice(5))-1])],
    ...orderedKeys(scope).flatMap(key => ITEMS.map(item => [templateName(key), item]))
  ];
}

export function readTargetRows(rows, { year, cadence, slot, keys = entityUniverse(), lang = 'ar' }) {
  const fail = (ar,en) => { throw new Error(lang === 'ar' ? ar : en); };
  const headers = rows[1] || [];
  if (clean(headers[0]) !== clean('الجهة') || clean(headers[1]) !== clean('عناصر الإيرادات'))
    fail('راجع عمودي الجهة وعناصر الإيرادات في الصف الثاني.', 'Check the entity and revenue item headings in row two.');
  const starts = [];
  for (const [index, value] of (rows[0] || []).entries()) {
    const match = clean(value).match(/^المستهدف\s*(\d{4})$/);
    if (match) starts.push({index,year:Number(match[1])});
  }
  const found = starts.filter(x => x.year === year);
  if (found.length !== 1) fail('يلزم عنوان واحد للمستهدف لسنة ' + year, 'Expected one target heading for ' + year);
  const start = found[0].index;
  const end = starts.find(x => x.index > start)?.index ?? headers.length;
  const months = selectedMonths(year,cadence,slot);
  const columns = months.map(ym => {
    const month = MONTHS[Number(ym.slice(5))-1];
    const cols = headers.map((value,i) => i >= start && i < end && clean(value) === clean(month) ? i : -1).filter(i => i >= 0);
    if (cols.length !== 1) fail('راجع عمود ' + month + ' لسنة ' + year, 'Missing or repeated month ' + ym);
    return cols[0];
  });
  const seen = new Set(), sums = new Map(), allowed = new Set(keys);
  let rounded = 0;
  for (let i = 2; i < rows.length; i++) {
    const row = rows[i] || [];
    if (!row.some(v => v != null && v !== '')) continue;
    const source = clean(row[0]);
    const key = aliases.get(source);
    const item = clean(row[1]);
    const at = i + 1;
    if (!key || !allowed.has(key)) fail('جهة غير معروفة أو خارج نطاق الخطة في الصف ' + at, 'Unknown or out-of-scope entity at row ' + at);
    if (!ITEMS.some(name => clean(name) === item)) fail('بند إيراد غير مطابق للقالب في الصف ' + at, 'Check the revenue item in row ' + at);
    const id = (units.get(source) || key) + '|' + item;
    if (seen.has(id)) fail('تكرر بند الجهة في الصف ' + at, 'Duplicate entity and item at row ' + at);
    seen.add(id);
    columns.forEach((col,j) => {
      const v = row[col], h = parseTarget(v, true);
      if (h == null) return;
      if (!Number.isSafeInteger(h)) fail('مبلغ غير صالح في الصف ' + at + ' لشهر ' + months[j], 'Invalid amount at row ' + at + ', ' + months[j]);
      if (typeof v === 'number' && v !== h / 100) rounded++;
      const ym = months[j], cell = key + '|' + ym;
      const value = (sums.get(cell)?.value ?? 0) + h;
      if (!Number.isSafeInteger(value)) fail('المبلغ يتجاوز الحد المدعوم.', 'Amount exceeds the supported range.');
      sums.set(cell, { key, ym, value });
    });
  }
  if (!sums.size) fail('لا توجد مبالغ في الفترة المحددة.', 'No amounts in the selected period.');
  return { changes: [...sums.values()], months, rounded, rows: seen.size };
}

export async function parseTargetFile(file, options) {
  const L = (ar,en) => options.lang === 'en' ? en : ar;
  if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024)
    throw new Error(L('اختر ملف xlsx لا يتجاوز 5 ميجابايت.', 'Choose an .xlsx file no larger than 5 MB.'));
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  let sheet;
  try {
    const book = XLSX.read(buffer, { type:'array', sheets:[SHEET], cellHTML:false, cellFormula:true, sheetRows:30001 });
    sheet = book.Sheets[SHEET];
  } catch {
    throw new Error(L('تعذر قراءة ملف Excel.', 'Could not read the Excel file.'));
  }
  if (!sheet?.['!ref']) throw new Error(L('ورقة المستهدف المطلوبة هي ', 'Missing sheet ') + SHEET);
  const range = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref']);
  if (range.e.r >= 30000 || range.e.c >= 256) throw new Error(L('حجم الورقة يتجاوز حدود القالب.', 'The worksheet exceeds the template limits.'));
  for (const [addr, cell] of Object.entries(sheet)) {
    if (cell?.t === 'e' || (cell?.f && cell.v == null)) throw new Error(L('راجع قيمة الخلية ', 'Check cell ') + addr);
  }
  return readTargetRows(XLSX.utils.sheet_to_json(sheet, { header:1, raw:true, defval:null, range:0, blankrows:true }), options);
}

export async function downloadTargetTemplate(scope, year, cadence, slot) {
  const XLSX = await import('xlsx');
  const rows = templateRows(scope, year, cadence, slot);
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = rows[1].map((_,i) => ({wch:i === 0 ? 35 : i === 1 ? 28 : 19}));
  if (rows[1].length > 3) sheet['!merges'] = [{s:{r:0,c:2},e:{r:0,c:rows[1].length - 1}}];
  const book = XLSX.utils.book_new();
  book.Workbook = { Views:[{ RTL:true }] };
  XLSX.utils.book_append_sheet(book,sheet,SHEET);
  XLSX.writeFile(book, 'revenue-targets-' + year + '-' + cadence + '-' + slot + '.xlsx', { compression:true });
}
