import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, useAccess } from './AuthContext';
import { DATA_MODULES } from '../data/accessModel';
import { geoScopeAllowsRecord, geoScopeKey } from '../data/geoScope';
import { allowedEntityKeys } from '../data/reportAccess';
import { isForbidden } from '../api/client';
import { displayName } from '../utils/identity';
import { ANCHOR_ENFORCEMENT_SEED, DATA_CUTOFF, DATA_START } from '../data/revenueLedger';
import { checkRange } from '../data/dateRange';
import { PRESETS } from '../data/periodPresets';
import { normalizeConfig, scopeKey, DEFAULT_CONFIG } from '../data/revenueMetrics';
import { viewerTargets, targetsForPeriod } from '../data/viewerTargets';
import { usePlans } from '../data/plans/usePlans';
import { buildEffectiveCases, invoiceStatusMap, orderStatusOf, recordFileRestored, recordDocument, recordSupplementalExtraction, proposeLink, confirmLink, rejectLink, removeLink, dismissReference, reviewContractReference, recordManualReferences, restoreLegacyRecord } from '../data/orderMatching';
import { loadEnforcement, saveEnforcement } from '../data/enforcementStore';
import { createTaskState, runTask } from '../analysis/analysisTasks';
import { loadComparison } from '../data/comparison';
import { addDaysIso, startOfYear, startOfMonth, prevMonthEnd, lastCompleteMonths } from '../data/clock';
import { api, bumpEpoch } from '../api/client';
import { NoPermission } from '../components/access/AccessGuards';
import { useSourceRecords } from './SourceRecordsContext';
import { linkInfoMap } from '../data/relations';
import { amanahOfMuniKey } from '../data/municipalityModel';

const RevenueCtx = createContext(null);

// Presets follow the REAL date (Asia/Riyadh): year to date, month to date, the last complete month, the last three months, everything loaded.
export const SCOPE_PRESETS = Object.fromEntries(PRESETS.map((p) => [p.key, p.range(DATA_CUTOFF)])); // from the shared registry (src/data/periodPresets.js)
const legacyPreset = (p) => (p === 'fytd' ? 'ytd' : p);

const PACE_MS = 0; // no artificial delay between stages: progress shows only work that is really done
const hashOf = (str) => { let h = 5381; for (let i = 0; i < str.length; i += 1) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; return `${str.length}.${h.toString(36)}`; };

function usePersistent(key, initial) {
  const [v, setV] = useState(() => {
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : typeof initial === 'function' ? initial() : initial;
    } catch { return typeof initial === 'function' ? initial() : initial; }
  });
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } }, [key, v]);
  return [v, setV];
}

export function RevenueProvider({ children }) {
  const { user } = useAuth();
  const access = useAccess();
  // MODULE ACCESS (docs/access-control.md «SIMPLIFIED MODEL»): a module enables its own functionality — follow-up flags and notes ← `decisions`, exclusion file + exclusion decisions ← `exclusions`, enforcement links and documents ← `enforcement`,
  // plan / target updates ← `planning`, invoice records ← `data_sources` — and ALL of them are additionally blocked when the role is read-only (the gates in accessModel.ACTIONS). The server enforces the same rules on what it serves.
  // `canReview` is only a DERIVED convenience for code that has not moved to granular checks: true iff the person holds a module with something to change AND the role is not read-only (read-only Auditor: false; Administrator: true).
  const { can } = access;
  const canReview = !!user && access.canReview;
  const hasData = DATA_MODULES.some(can); // a person who holds no data module (e.g. only the administration pages) needs no metric snapshot
  const canDo = useMemo(() => {
    const g = access.gates;
    return {
      followup: g['decision.followup'].allowed, exclusionUpload: g['exclusion.upload'].allowed, exclusionManage: g['exclusion.manage'].allowed, enforcementReview: g['enforcement.review'].allowed, enforcementUpload: g['enforcement.upload'].allowed,
      planningUpdate: g['planning.update'].allowed, dataUpload: g['data.upload'].allowed
    };
  }, [access.gates]);

  const [scopeRaw, setScope] = usePersistent('ib_rev_scope', { preset: 'ytd', ...SCOPE_PRESETS.ytd, amanah: 'all', source: 'all', scopeType: 'all', muni: 'all', status: 'all', product: [], mainClass: 'all' });
  // a stored preset always follows TODAY's date (a new day moves "year to date" / "this month" forward)
  const scope = useMemo(() => {
    const p = legacyPreset(scopeRaw.preset); const base = p && p !== 'custom' && SCOPE_PRESETS[p] ? { ...scopeRaw, preset: p, ...SCOPE_PRESETS[p] } : { ...scopeRaw };
    // a municipality belongs to ONE Amanah and must be a REFERENCE municipality key: a stored value from the retired demo scheme («Jeddah Amanah|North»), another Amanah's municipality or junk becomes «all» (never blank, never silently another filter)
    if (base.muni && base.muni !== 'all' && (amanahOfMuniKey(base.muni) === null || base.amanah !== amanahOfMuniKey(base.muni))) return { ...base, muni: 'all' };
    return base;
  }, [scopeRaw]);
  // …and the stored value is repaired once, with a visible notice (ScopeFilters shows it)
  const [scopeNotice, setScopeNotice] = useState(null);
  useEffect(() => {
    if (scopeRaw.muni && scopeRaw.muni !== 'all' && scope.muni === 'all') {
      setScope((s) => ({ ...s, muni: 'all' }));
      setScopeNotice({ ar: 'أعيد اختيار البلدية إلى «جميع البلديات» لأن القيمة المحفوظة لا تطابق بلديات المرجع أو لا تتبع الأمانة المختارة', en: 'The municipality was reset to “All municipalities”: the stored value does not match the reference municipalities or does not belong to the selected Amanah' });
    }
  }, [scopeRaw.muni, scope.muni]); // eslint-disable-line react-hooks/exhaustive-deps // scopeType = مصدر الفاتورة (all / central / internal): a real filter since the 18 Oct meeting // the central / internal filter no longer exists: a value stored earlier is ignored
  const [cfg, setCfg] = usePersistent('ib_rev_cfg4', { graceDays: DEFAULT_CONFIG.graceDays, collectionsAsOf: DEFAULT_CONFIG.collectionsAsOf, rules: DEFAULT_CONFIG.rules });
  // Resolve the reference for the reporting year. Unsaved plan edits stay inside the editor.
  const plansSnap = usePlans(); // the revenue-plans cache (server-owned): a new in-force version / reference reaches every surface through a NEW targets object
  // the entities the signed-in ACCOUNT may see (its own geographic scope over the data modules; null = every entity) — the only source of the viewer's entity list
  const viewerKeysKey = geoScopeKey(access.geoScope);
  const viewerKeys = useMemo(() => allowedEntityKeys(access.geoScope), [viewerKeysKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const reportingYear = Number(scope.to.slice(0, 4));
  const targets = useMemo(() => viewerTargets(viewerKeys, { year: reportingYear, fresh: true }), [viewerKeys, reportingYear, plansSnap.version]); // eslint-disable-line react-hooks/exhaustive-deps — the CONFIGURED REFERENCE PLAN's target of the viewer's own entities (the plan's own target for an unrestricted viewer) — src/data/viewerTargets.js · referenceTarget.js; `targets.reference` names the source plan + version or the unavailable state
  const [decisions, setDecisions] = usePersistent('ib_rev_decisions', {});
  // the older review state (sessionStorage) is only READ, shown as it was; the enforcement work of this version is kept in ib_enforcement_v1 and written only on a user action
  const casesSaved = useMemo(() => { try { const raw = sessionStorage.getItem('ib_rev_cases'); return raw ? JSON.parse(raw) : null; } catch { return null; } }, []);
  const [enfStore, setEnfStore] = useState(() => loadEnforcement());
  const enfRef = useRef(enfStore);
  const [uploads, setUploads] = usePersistent('ib_rev_uploads', { log: [], count: 0 });
  const [notes, setNotes] = usePersistent('ib_rev_notes', {});
  // R8 / R9 loaded from an Amanah's file (the exclusion upload template): invoice id → { ruleId, file, at, by }; and the log of the files (kept on this device, demo storage only)
  const [fileExclusions, setFileExclusions] = usePersistent('ib_rev_file_exclusions', {});
  const [exclusionUploads, setExclusionUploads] = usePersistent('ib_rev_exclusion_uploads', []);

  const cfgN = useMemo(() => normalizeConfig(cfg), [cfg]);

  /* ---------- the data service ---------- */
  const [meta, setMeta] = useState(null);
  const [serverCases, setServerCases] = useState(null);
  const { importedCases } = useSourceRecords(); // Sanad requests imported from Excel (synthetic demo records): they join the Sanad feed under the key SND-<request no.>
  const [loadError, setLoadError] = useState(null);
  // another person (or a changed access of the same person) never sees the previous person's figures: everything the service gave is dropped and read again
  const [snapshot, setSnapshot] = useState(null);
  const [prevSnapshot, setPrevSnapshot] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0); // «retry» after a failed refresh
  const identityRef = useRef(null);
  const identityKey = user ? `${user.id}|${access.accessKey}` : '';
  useEffect(() => {
    if (identityRef.current === identityKey) return;
    identityRef.current = identityKey;
    bumpEpoch(); setMeta(null); setServerCases(null); setSnapshot(null); setPrevSnapshot(null); setComparison(null); setLoadError(null); setLoading(true); setReloadKey((k) => k + 1);
  }, [identityKey]);
  useEffect(() => {
    if (!user) return undefined; // F-31: nothing is requested (and nothing blocks the page) before sign-in
    let off = false;
    Promise.all([api.meta(), can('enforcement') ? api.sanadCases() : Promise.resolve({ cases: [] })]).then(([m, c]) => { if (!off) { setMeta(m); setServerCases(c.cases); } }).catch((e) => { if (!off) setLoadError(e); });
    return () => { off = true; };
  }, [!!user, access.accessKey]); // eslint-disable-line react-hooks/exhaustive-deps // a change of the person's permissions / scope re-reads what the service shows

  // Enforcement orders: hand-anchored cases + the Sanad feed (demo data), then the person's own work (documents, proposed / confirmed / rejected links) on top.
  const casesBase = useMemo(() => {
    if (!serverCases) return casesSaved || ANCHOR_ENFORCEMENT_SEED;
    const saved = new Map((casesSaved || []).map((c) => [c.enforceNum, c]));
    return [...ANCHOR_ENFORCEMENT_SEED, ...serverCases, ...importedCases].map((c) => saved.get(c.enforceNum) || c);
  }, [casesSaved, serverCases, importedCases]);
  const casesAll = useMemo(() => buildEffectiveCases(casesBase, enfStore), [casesBase, enfStore]);
  // the person's own geographic access can only NARROW the orders (the synthetic seed orders carry an Amanah, no municipality: a municipality-restricted person sees only what their access names as «not specified»)
  const enfScope = access.effectiveScope('enforcement');
  const cases = useMemo(() => casesAll.filter((c) => geoScopeAllowsRecord(enfScope, { amanah: c.amanahEn, municipalityStatus: 'not_specified', municipalityRefId: null })), [casesAll, enfScope]);
  // invoice → the status its confirmed order(s) give it (open / suspended / closed); a merely proposed link is sent as «candidate» and changes nothing
  const links = useMemo(() => invoiceStatusMap(casesAll), [casesAll]);
  const linkInfo = useMemo(() => linkInfoMap(casesAll), [casesAll]); // the evidence behind reviewer-confirmed links (shown on the exclusion; changes no amount)

  const scopeEff = useMemo(() => ({ from: scope.from, to: scope.to, amanah: scope.amanah, source: scope.source, scopeType: scope.scopeType || 'all', muni: scope.muni || 'all', status: scope.status || 'all', product: scope.product || [], mainClass: scope.mainClass || 'all' }), [scope]);
  const currentScopeKey = useMemo(() => scopeKey(scopeEff), [scopeEff]);
  const dataVersion = useMemo(() => `${uploads.count}|${JSON.stringify(decisions).length}|${hashOf(JSON.stringify(links))}|${hashOf(JSON.stringify(fileExclusions))}|${JSON.stringify(cfg)}`, [uploads.count, decisions, links, fileExclusions, cfg]);

  // request body used by every data-service call (the service takes the person's identity and scope from the bearer token, never from the body)
  const requestFor = useCallback((sc, extra = {}) => ({ scope: sc, cfg: cfgN, decisions, links, linkInfo, fileExclusions, ...extra }), [cfgN, decisions, links, linkInfo, fileExclusions]);

  // the same provider the analysis tasks use, for pages that need extra aggregates (series, bridge, contracts, ...)
  const data = useMemo(() => ({
    snapshot: (sc, extra) => api.snapshot(requestFor(sc, extra)),
    bridge: (sc, extra) => api.bridge(requestFor(sc, extra)),
    series: (sc, extra) => api.series(requestFor(sc, extra)),
    worklist: (sc, limit, extra) => api.worklist(requestFor(sc, { limit, ...extra })),
    anomalies: (sc, limit, extra) => api.anomalies(requestFor(sc, { limit, ...extra })),
    list: (sc, extra) => api.list(requestFor(sc, extra)), // extra: { filters, page, pageSize, sort, facets, withPriority } — facets/withPriority/the new filters are documented in docs/invoice-lists-redesign.md
    noncollection: (sc, extra) => api.noncollection(requestFor(sc, extra)),
    distributions: (sc, extra) => api.distributions(requestFor(sc, extra)),
    planActions: (sc, extra) => api.planActions(requestFor(sc, extra)),
    invoice: (id) => api.invoice(requestFor({ from: '2000-01-01', to: DATA_CUTOFF }, { id })),
    contracts: (sc) => api.contracts(requestFor(sc)),
    contract: (no) => api.contract(requestFor({ from: '2000-01-01', to: DATA_CUTOFF }, { no })),
    quality: (sc) => api.quality(requestFor(sc)),
    sources: (sc) => api.sources(requestFor(sc || { from: '2000-01-01', to: DATA_CUTOFF })),
    // a plain GET URL; the CSV holds ALL rows matching extra.filters (never one page; facets/page/sort are ignored by the file); review decisions / links ride along only while they are small enough for a URL
    exportUrl: (sc, extra) => {
      const full = requestFor(sc, extra);
      const small = JSON.stringify({ d: full.decisions, l: full.links, f: full.fileExclusions }).length < 3000;
      return api.exportUrl(small ? full : { ...full, decisions: {}, links: {}, fileExclusions: {} });
    }
  }), [requestFor]);

  useEffect(() => {
    if (!meta) return undefined;
    if (!hasData) { setLoading(false); return undefined; } // nothing to compute for a person without a data module
    const ac = new AbortController(); setLoading(true); setLoadError(null);
    api.snapshot(requestFor({ from: scope.from, to: scope.to, amanah: scope.amanah, source: scope.source, scopeType: scope.scopeType || 'all', muni: scope.muni || 'all', status: scope.status || 'all', product: scope.product || [], mainClass: scope.mainClass || 'all' }), { signal: ac.signal })
      .then(async (main) => {
        const cmp = await loadComparison(data, { from: scope.from, to: scope.to, amanah: scope.amanah, source: scope.source, scopeType: scope.scopeType || 'all', muni: scope.muni || 'all', status: scope.status || 'all', product: scope.product || [], mainClass: scope.mainClass || 'all' }, cfgN, main);
        if (!ac.signal.aborted) { setSnapshot(main); setPrevSnapshot(cmp.prev); setComparison(cmp.comparison); setLoading(false); }
      })
      .catch((e) => { if (!ac.signal.aborted && e.name !== 'AbortError') { setLoadError(e); setLoading(false); } });
    return () => ac.abort();
  }, [meta, hasData, scope.from, scope.to, scope.amanah, scope.source, scope.scopeType, scope.muni, scope.status, scope.product, scope.mainClass, requestFor, data, cfgN, reloadKey]);

  /* ---------- scope ---------- */
  const setPreset = useCallback((preset) => {
    if (SCOPE_PRESETS[preset]) setScope((s) => ({ ...s, preset, ...SCOPE_PRESETS[preset] }));
  }, [setScope]);
  const resetScope = useCallback(() => setScope({ preset: 'ytd', ...SCOPE_PRESETS.ytd, amanah: 'all', source: 'all', scopeType: 'all', muni: 'all', status: 'all', product: [], mainClass: 'all' }), [setScope]);
  // a typed range is applied only when valid (D-01/D-02); the result tells the caller what happened so the control can explain it
  const setCustomRange = useCallback((from, to) => {
    const r = checkRange({ from, to }, { today: DATA_CUTOFF });
    if (r.ok) setScope((s) => ({ ...s, preset: 'custom', from: r.from, to: r.to }));
    return r;
  }, [setScope]);
  const setAmanah = useCallback((amanah) => setScope((s) => ({ ...s, amanah, muni: 'all' })), [setScope]); // a municipality belongs to one Amanah
  const setScopeType = useCallback((scopeType) => setScope((s) => ({ ...s, scopeType })), [setScope]);
  const setMuni = useCallback((muni) => setScope((s) => ({ ...s, muni })), [setScope]);
  const setStatus = useCallback((status) => setScope((s) => ({ ...s, status })), [setScope]);
  const setSource = useCallback((source) => setScope((s) => ({ ...s, source })), [setScope]);
  const setProduct = useCallback((product) => setScope((s) => ({ ...s, product: Array.isArray(product) ? product : [] })), [setScope]); // اسم المنتج (multi-select)
  const setMainClass = useCallback((mainClass) => setScope((s) => ({ ...s, mainClass: mainClass || 'all' })), [setScope]); // تصنيف الإيراد الرئيسي

  /* ---------- human review (analytical layer only) ---------- */
  const decideExclusion = useCallback((invoiceId, decision, note = '', ruleId = null) => {
    if (!canDo.exclusionManage) return { ok: false, error: 'no_permission' };
    if (!['approved', 'rejected', 'pending'].includes(decision)) return { ok: false, error: 'bad_decision' };
    const reviewer = { en: `${displayName(user, 'en') || 'Reviewer'} (${user?.roleEn || 'role'})`, ar: `${displayName(user, 'ar') || 'مراجع'}` };
    const today = DATA_CUTOFF;
    setDecisions((prev) => {
      const inv = prev[invoiceId] || { byRule: {} };
      const key = ruleId || '_primary';
      const prior = (inv.byRule || {})[key] || { history: [] };
      return {
        ...prev,
        [invoiceId]: {
          byRule: {
            ...(inv.byRule || {}),
            [key]: {
              exclusion: { reviewStatus: decision, reviewer, reviewDate: today, reviewNote: note },
              history: [...prior.history, { at: today, action: decision, by: reviewer, note }]
            }
          }
        }
      };
    });
    return { ok: true };
  }, [canDo.exclusionManage, user, setDecisions]);


  /* ---------- the exclusion upload template (IIM-30): rows are checked by the data service, applied only after the person confirms ---------- */
  const checkExclusionRows = useCallback((rows) => api.exclusionCheck(requestFor({ from: '2000-01-01', to: DATA_CUTOFF }, { rows })), [requestFor]);
  const applyFileExclusions = useCallback(({ file, accepted, rejected = 0 }) => {
    if (!canDo.exclusionManage) return { ok: false, error: 'no_permission' };
    if (!accepted?.length) return { ok: false, error: 'nothing_to_apply' };
    const by = displayName(user, 'ar') || 'user'; const at = new Date().toISOString();
    setFileExclusions((prev) => { const next = { ...prev }; for (const r of accepted) next[r.invoiceId] = { ruleId: r.ruleId, file, at, by }; return next; });
    setExclusionUploads((prev) => [{ file, at, by, accepted: accepted.length, rejected, amount: accepted.reduce((t, r) => t + (r.outstanding || 0), 0) }, ...prev].slice(0, 20));
    return { ok: true, applied: accepted.length };
  }, [canDo.exclusionManage, user, setFileExclusions, setExclusionUploads]);

  /* ---------- enforcement orders: the person's work (every action is attributed, dated and kept in the order's history) ---------- */
  // kind 'review' (links, references, legacy records → enforcement.review) or 'upload' (documents and their extraction → enforcement.upload)
  const enfAct = useCallback((enforceNum, fn, kind = 'review') => {
    if (!(kind === 'upload' ? canDo.enforcementUpload : canDo.enforcementReview)) return { ok: false, error: 'no_permission' };
    const c = cases.find((x) => x.enforceNum === enforceNum); if (!c) return { ok: false, error: 'not_accessible' };
    const r = fn(enfRef.current, { by: displayName(user, 'en') || 'Reviewer', at: new Date().toISOString(), orderStatus: orderStatusOf(c) });
    if (r.error) return { ok: false, error: r.error };
    if (!r.unchanged) { enfRef.current = r.store; setEnfStore(r.store); saveEnforcement(r.store); }
    return { ok: true, unchanged: !!r.unchanged };
  }, [cases, canDo.enforcementReview, canDo.enforcementUpload, user]);
  const enforcement = useMemo(() => ({
    recordDocument: (en, doc) => enfAct(en, (st, o) => recordDocument(st, en, doc, o), 'upload'),
    restoreFile: (en, docId, name) => enfAct(en, (st, o) => recordFileRestored(st, en, docId, { ...o, name }), 'upload'),
    recordSupplement: (en, docId, extraction) => enfAct(en, (st, o) => recordSupplementalExtraction(st, en, docId, extraction, o), 'upload'),
    restoreLegacy: (oldId, targetId) => { if (!canDo.enforcementReview) return { ok: false, error: 'no_permission' }; const r = restoreLegacyRecord(enfRef.current, oldId, targetId, { by: displayName(user, 'en') || 'Reviewer', at: new Date().toISOString() }); if (r.error) return { ok: false, error: r.error }; enfRef.current = r.store; setEnfStore(r.store); saveEnforcement(r.store); return { ok: true }; },
    addManual: (en, extraction) => enfAct(en, (st, o) => recordManualReferences(st, en, extraction, o)),
    propose: (en, input) => enfAct(en, (st, o) => proposeLink(st, en, input, o)),
    confirm: (en, invoiceId, args = {}) => enfAct(en, (st, o) => confirmLink(st, en, invoiceId, { ...args, ...o })),
    reject: (en, invoiceId, args = {}) => enfAct(en, (st, o) => rejectLink(st, en, invoiceId, { ...args, ...o })),
    remove: (en, invoiceId, args = {}) => enfAct(en, (st, o) => removeLink(st, en, invoiceId, { ...args, ...o })),
    dismiss: (en, key, args = {}) => enfAct(en, (st, o) => dismissReference(st, en, key, { ...args, ...o })),
    // a contract number MENTIONED in an order's text/document: a reviewer confirms it as a direct referral (with evidence) or rejects it
    reviewContract: (en, contractNo, args = {}) => enfAct(en, (st, o) => reviewContractReference(st, en, contractNo, { ...args, ...o })),
    // the references of an order, resolved against the invoices by the data service (reference matching only — never by amount)
    resolve: (refs) => api.orderMatch(requestFor({ from: '2000-01-01', to: DATA_CUTOFF }, { refs })),
    debtorInvoices: (debtor, excludeIds) => api.orderDebtorInvoices(requestFor({ from: '2000-01-01', to: DATA_CUTOFF }, { debtor, excludeIds }))
  }), [enfAct, requestFor, canDo.enforcementReview, user]);

  /* ---------- analyst notes (analytical layer only) ---------- */
  const addNote = useCallback((invoiceId, text) => {
    if (!canDo.followup) return { ok: false, error: 'no_permission' };
    const by = displayName(user, 'ar') || 'Analyst';
    setNotes((n) => ({ ...n, [invoiceId]: [...(n[invoiceId] || []), { at: DATA_CUTOFF, by, text }] }));
    return { ok: true };
  }, [canDo.followup, user, setNotes]);

  /* ---------- uploads (held by the data service for this session) ---------- */
  const commitUpload = useCallback(async (importResult) => {
    if (!canDo.dataUpload) throw Object.assign(new Error('no_permission'), { status: 403, forbidden: true });
    const r = await api.upload(importResult.accepted);
    setUploads((u) => ({
      count: u.count + (r.added || 0),
      log: [...u.log, { ...importResult.meta, fileName: importResult.fileName, uploadedAt: new Date().toISOString(), accepted: r.added || 0, rejected: importResult.rejected.length + (r.duplicates?.length || 0), rowsRead: importResult.rowsRead, linesRead: importResult.linesRead, duplicateLines: importResult.duplicateLines, uploadCutoff: importResult.uploadCutoff, validations: importResult.validations }]
    }));
    return r;
  }, [setUploads, canDo.dataUpload]);
  const clearUploads = useCallback(async () => { if (!canDo.dataUpload) throw Object.assign(new Error('no_permission'), { status: 403, forbidden: true }); await api.clearUploads(); setUploads({ log: [], count: 0 }); }, [setUploads, canDo.dataUpload]);

  /* ---------- configuration ---------- */
  const setRuleEnabled = useCallback((id, enabled) => setCfg((c) => ({ ...c, rules: { ...c.rules, [id]: enabled } })), [setCfg]);
  const setCrStatuses = useCallback((list) => setCfg((c) => ({ ...c, crStatuses: list })), [setCfg]);
  const setGraceDays = useCallback((n) => setCfg((c) => ({ ...c, graceDays: Math.max(0, Number(n) || 0) })), [setCfg]);
  const setCollectionsAsOf = useCallback((v) => setCfg((c) => ({ ...c, collectionsAsOf: v })), [setCfg]);
  const resetConfig = useCallback(() => { setCfg({ graceDays: DEFAULT_CONFIG.graceDays, collectionsAsOf: DEFAULT_CONFIG.collectionsAsOf, crStatuses: DEFAULT_CONFIG.crStatuses, rules: DEFAULT_CONFIG.rules }); }, [setCfg]);

  /* ---------- analysis tasks ---------- */
  const [tasks, setTasks] = useState([]);
  const tasksRef = useRef([]);
  tasksRef.current = tasks;
  const [modalTaskId, setModalTaskId] = useState(null);
  const [resultTaskId, setResultTaskId] = useState(null);
  const controllers = useRef(new Map());
  const live = useRef({});
  live.current = { cases, decisions, cfg: cfgN, targets, dataVersion, scopeEff, currentScopeKey, requestFor };

  const startAnalysis = useCallback((kind, params = {}, opts = {}) => {
    const L = live.current;
    const scopeForTask = opts.scope ? { ...opts.scope } : L.scopeEff;
    const followsGlobal = opts.followsGlobal ?? !opts.scope;
    const state = createTaskState(kind, { scope: scopeForTask, params, background: !!opts.background, paceMs: opts.paceMs ?? PACE_MS });
    state.followsGlobal = followsGlobal;
    state.origin = opts.origin || null;
    state.inline = !!opts.inline;
    if (state.inline) state.modal = false;

    const existing = tasksRef.current.find((t) => t.key === state.key && (t.status === 'queued' || t.status === 'running'));
    if (existing) {
      if (!existing.background && existing.modal) setModalTaskId(existing.id);
      return { id: existing.id, duplicate: true, promise: Promise.resolve(existing) };
    }

    const ac = new AbortController();
    controllers.current.set(state.id, ac);
    tasksRef.current = [state, ...tasksRef.current];
    setTasks((prev) => [state, ...prev].slice(0, 12));
    if (state.modal && !opts.background) setModalTaskId(state.id);

    const data = {
      snapshot: (sc, extra) => api.snapshot(L.requestFor(sc, extra), { signal: ac.signal }),
      noncollection: (sc, extra) => api.noncollection(L.requestFor(sc, extra), { signal: ac.signal }),
      distributions: (sc, extra) => api.distributions(L.requestFor(sc, extra), { signal: ac.signal }),
      planActions: (sc, extra) => api.planActions(L.requestFor(sc, extra), { signal: ac.signal }),
      bridge: (sc, extra) => api.bridge(L.requestFor(sc, extra), { signal: ac.signal }),
      series: (sc, extra) => api.series(L.requestFor(sc, extra), { signal: ac.signal }),
      worklist: (sc, limit) => api.worklist(L.requestFor(sc, { limit }), { signal: ac.signal }),
      anomalies: (sc, limit) => api.anomalies(L.requestFor(sc, { limit }), { signal: ac.signal }),
      invoice: (id) => api.invoice(L.requestFor({ from: '2000-01-01', to: DATA_CUTOFF }, { id }), { signal: ac.signal }),
      contracts: (sc) => api.contracts(L.requestFor(sc), { signal: ac.signal })
    };
    const promise = runTask(state, {
      data, cases: L.cases, decisions: L.decisions, cfg: L.cfg, targets: targetsForPeriod(L.targets, scopeForTask),
      dataVersion: L.dataVersion, signal: ac.signal, paceMs: opts.paceMs ?? PACE_MS,
      onUpdate: (u) => setTasks((prev) => prev.map((t) => (t.id === u.id ? { ...t, ...u, background: t.background, followsGlobal: t.followsGlobal, origin: t.origin, inline: t.inline, modal: t.modal } : t)))
    }).then((final) => {
      controllers.current.delete(state.id);
      return final;
    });
    return { id: state.id, duplicate: false, promise };
  }, []);

  const cancelTask = useCallback((id) => { controllers.current.get(id)?.abort(); }, []);
  const sendToBackground = useCallback((id) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, background: true } : t)));
    setModalTaskId((m) => (m === id ? null : m));
  }, []);
  const dismissTask = useCallback((id) => {
    controllers.current.get(id)?.abort();
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setModalTaskId((m) => (m === id ? null : m));
  }, []);
  const closeModal = useCallback(() => setModalTaskId(null), []);
  const viewResult = useCallback((id) => { setModalTaskId(null); setResultTaskId(id); }, []);
  const closeResult = useCallback(() => setResultTaskId(null), []);
  const openTask = useCallback((id) => setModalTaskId(id), []);

  const isStale = useCallback((task) => {
    if (!task) return false;
    if (task.dataVersion != null && task.dataVersion !== dataVersion) return true;
    return !!task.followsGlobal && task.scopeKey !== currentScopeKey;
  }, [dataVersion, currentScopeKey]);


  const value = {
    user, canReview, can, canDo, access, gates: access.gates, meta, loading, loadError, retryLoad: () => setReloadKey((k) => k + 1), ready: !!(meta && snapshot && prevSnapshot && comparison),
    scope, scopeEff, currentScopeKey, scopeNotice, clearScopeNotice: () => setScopeNotice(null), resetScope, setPreset, setCustomRange, setAmanah, setSource, setScopeType, setMuni, setStatus, setProduct, setMainClass,
    cfg: cfgN, setCrStatuses, setRuleEnabled, setGraceDays, setCollectionsAsOf, resetConfig,
    targets,
    snapshot, prevSnapshot, comparison, decisions, links, dataVersion, requestFor, data,
    decideExclusion,
    cases, enforcement, enf1Decisions: enfStore?.enf1 || {}, legacyRecords: enfStore?.legacy || {},
    uploads, commitUpload, clearUploads, notes, addNote,
    fileExclusions, exclusionUploads, checkExclusionRows, applyFileExclusions,
    tasks, modalTaskId, resultTaskId, viewResult, closeResult, startAnalysis, cancelTask, sendToBackground, dismissTask, closeModal, openTask, isStale
  };
  // F-31: the sign-in page does not wait for (or fail with) the data service; the provider keeps one stable shape so signing in or out never remounts the tree
  const gate = !user ? null : (loadError && !snapshot) ? (isForbidden(loadError) ? <div style={{ padding: 24 }}><NoPermission /></div> : <DataServiceError error={loadError} />) : (!value.ready && hasData) ? <DataServiceLoading /> : null;
  return <RevenueCtx.Provider value={value}>{gate || children}</RevenueCtx.Provider>;
}

function DataServiceLoading() {
  const ar = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ib_lang')) !== 'en';
  return (
    <div role="status" aria-live="polite" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }} dir={ar ? 'rtl' : 'ltr'}>
      <div>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{ar ? 'جارٍ تجهيز البيانات التجريبية…' : 'Preparing the demo data…'}</div>
        <div style={{ opacity: 0.7, fontSize: 13 }}>{ar ? 'تُحسب المؤشرات في خدمة البيانات؛ لا تُحمَّل الفواتير في المتصفح.' : 'Indicators are computed in the data service; invoices are never loaded into the browser.'}</div>
      </div>
    </div>
  );
}
function DataServiceError({ error }) {
  const ar = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ib_lang')) !== 'en';
  return (
    <div role="alert" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }} dir={ar ? 'rtl' : 'ltr'}>
      <div>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{ar ? 'تعذّر الوصول إلى خدمة البيانات' : 'The data service is not reachable'}</div>
        <div style={{ opacity: 0.7, fontSize: 13 }}>{String(error.message || error)}</div>
        <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 12 }} onClick={() => window.location.reload()}>{ar ? 'إعادة المحاولة' : 'Retry'}</button>
      </div>
    </div>
  );
}

export function useRevenue() {
  const v = useContext(RevenueCtx);
  if (!v) throw new Error('useRevenue must be used inside <RevenueProvider>');
  return v;
}
