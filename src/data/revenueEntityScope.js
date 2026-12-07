import { ENTITIES, N_AMANAH } from './catalog';
import { HQ_KEY } from './appropriations';

// Ministry/headquarters is the parent of revenue outside Amanah geography.
// Keep the source's Housing Sector key for the breakdown and stable invoice IDs.
export const CENTRAL_REVENUE_KEYS = Object.freeze([HQ_KEY, ...ENTITIES.slice(N_AMANAH).map(e=>e.en)]);
export function selectedRevenueEntities(selection) {
  if (!selection || selection==='all') return null;
  return [...new Set([].concat(selection).flatMap(key=>key===HQ_KEY?CENTRAL_REVENUE_KEYS:[key]))];
}
