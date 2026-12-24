// ============================================================================
// Shared catalog (client + server): entities, sources, items, code tables and
// epoch-day helpers. Codes are what the columnar store keeps per invoice.
// ============================================================================

/* ---------- Entities (Amanahs + the Housing sector) ---------- */
export const ENTITIES = [
  { en: 'Riyadh Amanah', ar: 'أمانة منطقة الرياض' },
  { en: 'Jeddah Amanah', ar: 'أمانة محافظة جدة' },
  { en: 'Eastern Province Amanah', ar: 'أمانة المنطقة الشرقية' },
  { en: 'Makkah Amanah', ar: 'أمانة منطقة مكة المكرمة' },
  { en: 'Al Madinah Amanah', ar: 'أمانة المدينة المنورة' },
  { en: 'Asir Amanah', ar: 'أمانة منطقة عسير' },
  { en: 'Taif Amanah', ar: 'أمانة محافظة الطائف' },
  { en: 'Al-Qassim Amanah', ar: 'أمانة منطقة القصيم' },
  { en: 'Al-Ahsa Amanah', ar: 'أمانة محافظة الأحساء' },
  { en: 'Jazan Amanah', ar: 'أمانة منطقة جازان' },
  { en: 'Tabuk Amanah', ar: 'أمانة منطقة تبوك' },
  { en: "Ha'il Amanah", ar: 'أمانة منطقة حائل' },
  { en: 'Northern Borders Amanah', ar: 'أمانة منطقة الحدود الشمالية' },
  { en: 'Najran Amanah', ar: 'أمانة منطقة نجران' },
  { en: 'Hafr Al-Batin Amanah', ar: 'أمانة محافظة حفر الباطن' },
  { en: 'Al Bahah Amanah', ar: 'أمانة منطقة الباحة' },
  { en: 'Al Jawf Amanah', ar: 'أمانة منطقة الجوف' },
  { en: 'Housing Sector', ar: 'قطاع الإسكان' }
];
// HQ remains a parent filter in the demo. Tahseel can also allocate a charge directly to it.
export const LEDGER_ENTITIES = [...ENTITIES, { en:'__HQ__', ar:'ديوان الوزارة' }];
export const N_AMANAH = 17;
export const ENT_HOUSING = 17;
export const ENTITY_INDEX = Object.fromEntries(LEDGER_ENTITIES.map((e, i) => [e.en, i]));
export const AMANAH_CATALOG = ENTITIES.slice(0, N_AMANAH);

// LEGACY demo municipality scheme (three invented directions per Amanah). It is kept ONLY because the optional `mu` component of the invoice composite key reads it (invoiceIdentity.demoMunicipalityId):
// keys must never move. It is NOT shown anywhere and NOT used for filtering any more — the municipality of an invoice is the REFERENCE municipality (src/data/amanahHierarchy.js, src/data/municipalityModel.js).
const MUNI_DIRS = [{ en: 'North', ar: 'الشمالية' }, { en: 'Central', ar: 'المركزية' }, { en: 'South', ar: 'الجنوبية' }];
const shortAr = (s) => s.replace(/^أمانة\s*(منطقة|محافظة)?\s*/, '');
const shortEn = (s) => s.replace(/ Amanah$/, '');
export function municipalityOf(ent, muni) {
  const e = ENTITIES[ent];
  if (!e) return null;
  if (ent === ENT_HOUSING) return muni === 0 ? { key: `${e.en}|Sales`, en: 'Housing sales unit', ar: 'وحدة المبيعات السكنية' } : null; // white-land invoices carry a city (source detail), not a municipality
  if (muni == null || muni > 2) return null;
  const d = MUNI_DIRS[muni];
  return { key: `${e.en}|${d.en}`, en: `${shortEn(e.en)} ${d.en} Municipality`, ar: `بلدية ${shortAr(e.ar)} ${d.ar}` };
}
// The municipalities of an Amanah = its REFERENCE municipalities (the Amanah's own row excluded): [{ refId, key: '<Amanah key>|<MREF-…>', ar, en, … }]
export { municipalitiesOf } from './amanahHierarchy.js';

/* ---------- Revenue sources ---------- */
export const SOURCES = [
  { key: 'investment', platform: 'Foras' },
  { key: 'fines', platform: 'Mumathil' },
  { key: 'municipal_fees', platform: 'Baladi' },
  { key: 'licenses', platform: 'Amanah Internal Reports' },
  { key: 'accommodation', platform: 'Baladi' },
  { key: 'tobacco', platform: 'Baladi' },
  { key: 'white_lands', platform: 'Baladi' },
  { key: 'housing_sales', platform: 'Baladi' },
  { key: 'other_revenue', platform: 'Tahseel' }
];
export const SOURCE_INDEX = Object.fromEntries(SOURCES.map((s, i) => [s.key, i]));

/* ---------- Revenue items (بند الإيراد) — structure follows the revenue-account taxonomy seen in the sample extract ---------- */
export const ITEMS = [
  { key: 'land_lease', source: 'investment', ar: 'إيجار أراضي', en: 'Land lease' },
  { key: 'ad_sites', source: 'investment', ar: 'استثمار مواقع إعلانية', en: 'Advertising sites' },
  { key: 'commercial_units', source: 'investment', ar: 'إيجار محلات تجارية', en: 'Commercial units rent' },
  { key: 'building_violations', source: 'fines', ar: 'مخالفات البناء', en: 'Building violations' },
  { key: 'signage_violations', source: 'fines', ar: 'مخالفات اللوحات', en: 'Signage violations' },
  { key: 'health_violations', source: 'fines', ar: 'مخالفات الاشتراطات الصحية', en: 'Health-condition violations' },
  { key: 'inspection_fees', source: 'municipal_fees', ar: 'رسوم الكشفية (المعاينة)', en: 'Inspection fees' },
  { key: 'waste_collection', source: 'municipal_fees', ar: 'جمع النفايات', en: 'Waste collection' },
  { key: 'excavation_permits', source: 'municipal_fees', ar: 'تراخيص حفر الشوارع', en: 'Street-excavation permits' },
  { key: 'ad_boards', source: 'municipal_fees', ar: 'اللوحات الإعلانية', en: 'Advertising boards' },
  { key: 'commercial_license', source: 'licenses', ar: 'رخص الأنشطة التجارية', en: 'Commercial-activity licences' },
  { key: 'signboard_license', source: 'licenses', ar: 'لوحات محلات', en: 'Shop signboards' },
  { key: 'building_permit', source: 'licenses', ar: 'تراخيص المباني والأسوار', en: 'Building and fence permits' },
  { key: 'health_certificate', source: 'licenses', ar: 'الشهادات الصحية', en: 'Health certificates' },
  { key: 'hotel_occupancy', source: 'accommodation', ar: 'إشغال مرافق الإيواء', en: 'Accommodation-facility occupancy' },
  { key: 'tobacco_fee', source: 'tobacco', ar: 'رسم تقديم منتجات التبغ', en: 'Tobacco-product service fee' },
  { key: 'white_land_fee', source: 'white_lands', ar: 'رسوم الأراضي البيضاء', en: 'White-land fees' },
  { key: 'misc_revenue', source: 'municipal_fees', ar: 'إيرادات مختلفة', en: 'Miscellaneous revenue' },
  { key: 'housing_sales', source: 'housing_sales', ar: 'المبيعات السكنية', en: 'Residential sales' },
  { key: 'housing_fees', source: 'housing_sales', ar: 'رسوم المبيعات', en: 'Sales fees' },
  { key: 'ad_boards_amanah', source: 'licenses', ar: 'اللوحات الإعلانية (الأمانات)', en: 'Advertising boards (Amanah)' } // same revenue account as «اللوحات الإعلانية» of the central billing: its main class depends on the biller (IIM D6)
];
export const ITEM_INDEX = Object.fromEntries(ITEMS.map((x, i) => [x.key, i]));
export const REVENUE_ITEMS = ITEMS.reduce((m, it) => { (m[it.source] = m[it.source] || []).push(it); return m; }, {});

/* ---------- Code tables ---------- */
export const RULE_IDS = ['DUP-1', 'CR-1', 'STY-1', 'NOC-1', 'INC-1', 'EXE-1', 'EFA-1', 'OBJ-1', 'ENF-1', 'SND-1', 'ATT-1', 'ENC-1']; // bit position = index
export const RULE_BIT = Object.fromEntries(RULE_IDS.map((id, i) => [id, 1 << i]));
export const CR_STATUS = [null, 'Active', 'Deleted', 'Suspended', 'Cancelled'];
export const EFAA_STATUS = [null, 'مسددة', 'قائمة', 'تحت الاعتراض', 'غير مكتملة', 'منفذ ضده'];
export const CSTAT = ['not_applicable', 'linked', 'unmatched', 'confirmed_none', 'unlinked', 'unverified'];
export const CHANNELS = ['sadad', 'voluntary', 'enforcement', 'transfer', 'card', 'wallet']; // 'wallet' = deducted from the facility wallet (tobacco / accommodation platforms)
export const CH_WALLET = 5;

/* ---------- Flag bits ---------- */
export const F = {
  OBJECTION: 1, MISSING_ID: 2, AMT_CONFLICT: 4, EXCEPTIONAL: 8, CONTRACT_INV: 16, FIXTURE: 32, UPLOADED: 64,
  LEGACY_CANCELLED: 128, NOT_CHECKABLE: 256, DUPLICATE_WF: 512, NEEDS_CONTRACT: 1024
};
// Two small bit-fields share the upper flag bits (their meaning depends on the revenue source):
//  GRP (bits 11-13): tobacco / accommodation disclosure replacement  -> 1 = replaced by the next invoice, 2 = replaces the previous one
//                    white-land deeds with several owners            -> 1/2 = first of a 2/3-owner deed, 3/4 = 2nd/3rd owner (deed key = this key - 1 / - 2)
//  EXT (bits 14-15): white-land extension request on the invoice     -> 0 none, 1 approved, 2 refused, 3 pending
export const GRP_SHIFT = 11; export const EXT_SHIFT = 14;
export const grpOf = (flags) => (flags >> GRP_SHIFT) & 7;
export const extOf = (flags) => (flags >> EXT_SHIFT) & 3;
export const GRP = { NONE: 0, TB_REPLACED: 1, TB_REPLACEMENT: 2, WL_HEAD2: 1, WL_HEAD3: 2, WL_OWN2: 3, WL_OWN3: 4 };
export const withGrp = (g) => g << GRP_SHIFT; export const withExt = (e) => e << EXT_SHIFT;

/* ---------- Epoch-day helpers ---------- */
export const dayNum = (iso) => Math.floor(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000);
const isoCache = new Map();
export const isoOf = (day) => { let s = isoCache.get(day); if (!s) { s = new Date(day * 86400000).toISOString().slice(0, 10); if (isoCache.size < 5000) isoCache.set(day, s); } return s; };

// the display name of an Amanah / entity (Arabic or English) from the catalog; an unknown name is returned as it is
export const amanahName = (en, ar) => { const a = LEDGER_ENTITIES.find((x) => x.en === en); return a ? (ar ? a.ar : a.en) : en; };
