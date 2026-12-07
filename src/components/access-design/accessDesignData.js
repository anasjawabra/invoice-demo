// Presentation fixtures for the staging-inspired design preview only.
// No API calls, credentials, persistence, or connection to authorization decisions.
import { AMANAH_CATALOG } from '../../data/catalog';
import { STARTER_ROLES } from '../../data/permissions';

export const DESIGN_ENTITIES = AMANAH_CATALOG.map((e) => ({ ...e, id: e.en, code: `amanah:${encodeURIComponent(e.en)}` }));
export const DESIGN_ACTIONS = [
  { id: 'view', ar: 'عرض', en: 'View' },
  { id: 'edit', ar: 'تعديل', en: 'Edit' },
  { id: 'review', ar: 'مراجعة', en: 'Review' },
  { id: 'approve', ar: 'اعتماد', en: 'Approve' },
  { id: 'export', ar: 'تصدير', en: 'Export' },
];
const screen = (id, actions) => ({ id, actions: actions.split(' ') });
// Screen/action combinations observed in staging on 6 December 2026.
export const DESIGN_WORKSPACES = [
  { id: 'overview', ar: 'نظرة عامة', en: 'Overview', icon: 'dashboard', screens: [screen('dashboard', 'view export'), screen('decisions', 'view edit')] },
  { id: 'collection', ar: 'إدارة التحصيل', en: 'Collection management', icon: 'collection', screens: [screen('invoices_uncollected', 'view export'), screen('invoices_collected', 'view export'), screen('enforcement', 'view edit review export'), screen('exclusions', 'view edit approve export'), screen('contracts', 'view export')] },
  { id: 'planning', ar: 'التخطيط والتقارير', en: 'Planning & reports', icon: 'smart-reports', screens: [screen('planning', 'view edit export'), screen('smart_reports', 'view export')] },
  { id: 'data', ar: 'البيانات', en: 'Data', icon: 'data-sources', screens: [screen('data_sources', 'view edit')] },
  { id: 'reference', ar: 'المراجع', en: 'Reference', icon: 'data-sources', screens: [screen('metrics', 'view')] },
  { id: 'settings', ar: 'إعدادات النظام', en: 'System settings', icon: 'settings', screens: [screen('system_settings', 'view edit'), screen('users', 'view'), screen('roles', 'view')] },
];

export function createDesignScene() {
  const roles = STARTER_ROLES.map((r) => ({
    id: r.id, ar: r.nameAr, en: r.nameEn, readOnly: r.readOnly, protected: r.protected, deleted: false,
    workspaces: DESIGN_WORKSPACES.filter((w) => w.screens.some((s) => r.modules.includes(s.id))).map((w) => w.id),
    cells: DESIGN_WORKSPACES.flatMap((w) => w.screens.flatMap((s) => r.modules.includes(s.id)
      ? s.actions.filter((a) => !r.readOnly || ['view', 'export'].includes(a)).map((a) => `${s.id}.${a}`) : [])),
  }));
  const users = [
    { id: 'sample-admin', ar: 'مدير النظام', en: 'System Administrator', username: 'demo.admin', roleIds: ['role-system-admin'], allEntities: true, entityIds: [], status: 'active', self: true },
    { id: 'sample-auditor', ar: 'مستخدم التدقيق', en: 'Audit User', username: 'demo.auditor', roleIds: ['role-auditor'], allEntities: true, entityIds: [], status: 'active' },
    { id: 'sample-collector', ar: 'مستخدم التحصيل', en: 'Collection User', username: 'demo.collection', roleIds: ['role-collection'], allEntities: false, entityIds: ['Jeddah Amanah'], status: 'active' },
    { id: 'sample-finance', ar: 'مستخدم التحليل المالي', en: 'Financial Analysis User', username: 'demo.finance', roleIds: ['role-financial', 'role-auditor'], allEntities: false, entityIds: ['Riyadh Amanah', 'Eastern Province Amanah'], status: 'active' },
    { id: 'sample-enforcement', ar: 'مستخدم مراجعة التنفيذ', en: 'Enforcement Review User', username: 'demo.enforcement', roleIds: ['role-enforcement'], allEntities: false, entityIds: ['Makkah Amanah', 'Taif Amanah'], status: 'inactive' },
  ].map((u) => ({ ...u, email: '', deleted: false }));
  return { users, roles };
}
