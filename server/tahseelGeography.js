// V1.4 Ownership, FBC Mapping and Municipality Map. Shared by the streaming
// projector and the service. Resolve a charge before grouping its financial facts.
import { TAHSEEL_LOCAL_UNITS, municipalityByRef } from '../src/data/amanahHierarchy.js';
import { MUNICIPALITY_REFS } from './tahseelMunicipalities.js';
import { id } from './tahseelEvidence.js';

export const FBC_ENTITIES = {
  '001': '__HQ__', '002': 'Makkah Amanah', '003': 'Al Madinah Amanah',
  '004': 'Riyadh Amanah', '005': 'Jeddah Amanah', '006': 'Eastern Province Amanah',
  '007': 'Asir Amanah', '008': 'Al-Qassim Amanah', '009': 'Jazan Amanah',
  '010': 'Al Jawf Amanah', '011': 'Tabuk Amanah', '012': "Ha'il Amanah",
  '013': 'Northern Borders Amanah', '014': 'Al Bahah Amanah', '015': 'Najran Amanah',
  '016': 'Taif Amanah', '017': 'Al-Ahsa Amanah', '018': 'Hafr Al-Batin Amanah'
};

export const ownerCode = value => id(value).replace(/^(\d{3})-(\d{3})-(\d{3})-(\d{3})-(\d{3})-(\d{3})$/, '$1$2$3$4$5$6');
const housing = '069000000000000000';
const directory = new Map();
const byRef = new Map();
const fullKey = key => '019' + key + '000000000';

function register(key, status, ref = '', reporting = key) {
  const fbc = reporting.slice(0, 3);
  if (directory.has(key) || !FBC_ENTITIES[fbc] ||
      (ref && municipalityByRef(ref)?.amanahKey !== FBC_ENTITIES[fbc])) {
    throw new Error('Invalid Tahseel municipality mapping: ' + key);
  }
  const entry = {
    sourceKey: '019' + key, reportingKey: '019' + reporting, fbc,
    // Al Safra has only a verified Finance key. Abu Rakah has only an MOF ID.
    owner: key === '008008' ? '' : fullKey(reporting),
    baladyaKey: key === '003708' || status === 'PARENT ONLY' ? '' : reporting,
    municipality: ref, localStatus: status
  };
  directory.set(key, entry);
  directory.set(entry.sourceKey, entry);
  directory.set(fullKey(key), entry);
  if (ref && key === reporting) {
    if (byRef.has(ref)) throw new Error('Duplicate Tahseel municipality: ' + ref);
    byRef.set(ref, entry);
  }
}

for (const fbc of Object.keys(FBC_ENTITIES)) {
  register(fbc + '000', fbc === '001' ? 'DIWAN' : 'PARENT ONLY');
  if (fbc !== '001') register(fbc + '001', 'AMANAH SELF');
}
for (const [key, ref] of Object.entries(MUNICIPALITY_REFS)) register(key, 'MAPPED', ref);
for (const unit of TAHSEEL_LOCAL_UNITS) {
  register(unit.sourceKey.slice(3), unit.historical ? 'HISTORICAL' : 'APPROVED', unit.refId);
}
// Only Arraya is consolidated across parents. Historical Hafr Al Batin
// (006102) stays with 006 even when payment or settlement occurs later.
register('006708', 'MAPPED', directory.get('017706').municipality, '017706');

export function resolveGeography(row) {
  const sourceOwner = ownerCode(row.beneficiary_government_entity);
  const verifiedKey = id(row.verified_baladya_key);
  const localKey = verifiedKey || id(row.baladya_key);
  const suppliedRef = id(row.municipality_ref_id);
  const isHousing = sourceOwner === housing;
  // Only charge-level Finance keys are eligible. Never use the issuer, biller,
  // payer, a partial suffix or the evidence tables to infer a beneficiary.
  const finance = localKey && /^(019)?\d{6}$/.test(localKey) ? directory.get(localKey) : null;
  const verified = verifiedKey && finance?.baladyaKey ? finance : null;
  const match = directory.get(sourceOwner) || (!sourceOwner && verified);
  const owner = match ? (match.owner || (sourceOwner.length === 18 ? sourceOwner : '')) : sourceOwner;
  const ministry = isHousing || !!match || sourceOwner.startsWith('019');
  const fbc = isHousing ? '001' : match?.fbc || sourceOwner.slice(3, 6);
  const known = !!match || (/^\d{18}$/.test(sourceOwner) && !/^0+$/.test(sourceOwner) &&
    (!ministry || Object.hasOwn(FBC_ENTITIES, fbc)));
  // A separately verified allocation can narrow a group, never move it.
  const allocation = match?.localStatus === 'PARENT ONLY' &&
    (verified || byRef.get(suppliedRef));
  const unit = allocation?.municipality && allocation.fbc === fbc ? allocation : match;
  let municipality = unit?.municipality || '';
  const direct = match?.localStatus === 'AMANAH SELF' &&
    directory.get(ownerCode(row.agency_id)) === match;
  // Conflicting lookup evidence cannot move a charge into another grant.
  const conflict = match && ((suppliedRef && suppliedRef !== municipality) ||
    (localKey && (!finance?.baladyaKey || finance.reportingKey !== unit.reportingKey)));
  if (conflict) municipality = '';
  return {
    owner, sourceOwner, sourceKey: match?.sourceKey || '',
    reportingKey: isHousing ? '019001000' : unit?.reportingKey || '',
    baladyaKey: unit?.baladyaKey || '', isHousing, known, ministry,
    fbc: ministry && known ? fbc : '', municipality,
    localStatus: conflict ? 'CONFLICT' : unit?.localStatus || (isHousing ? 'DIWAN' : 'UNLISTED'),
    direct: !!direct && !conflict,
    mappingVersion: '1.4',
    ...(conflict ? { suppliedRef, suppliedFinanceKey: localKey } : {})
  };
}
