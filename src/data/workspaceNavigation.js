import { canOpenRoute, gate } from './accessModel';
import { TABS as analysisTabs } from '../components/analysis/nc/ncModel';

// Older bookmarks select a result tab after the user opens or starts an analysis.
export const analysisEntry = tab => analysisTabs.includes(tab) ? '/workspaces?analysis=overview' : null;

// The directory and in-page tabs share the same destinations and permissions.
export function invoicePickerOptions(access, L) {
  return [
    { path: '/collection', label: L('غير محصلة', 'Uncollected') },
    { path: '/invoices', label: L('محصلة', 'Collected') }
  ].filter(option => canOpenRoute(option.path, access.can))
    .map(option => ({ ...option, to: option.path + '?pick=invoice' }));
}

export function workspaceGroups(access, L, destination) {
  const link = (to, ar, en, action) => ({ to, label: L(ar, en), action });
  const options = invoicePickerOptions(access, L);
  const picker = options.find(option => option.path === destination || option.to === destination) || options[0];
  const group = (key, icon, label, hint, items) => ({
    key, icon, label, hint,
    items: items.filter(item => canOpenRoute(item.to.split(/[?#]/)[0], access.can)
      && (!item.action || gate(access, item.action).allowed))
  });
  const cards = [
    picker && group('invoices', 'revenue', L('إدارة الفواتير', 'Invoice management'), L('تابع الفواتير المحصلة وغير المحصلة، واستعرض تفاصيل كل فاتورة ومدفوعاتها.', 'Track collected and uncollected invoices and review each invoice and its payments.'), [
      link(picker.path, 'قائمة الفواتير', 'Invoice list')
    ]),
    access.can('invoices_uncollected') && group('analysis', 'position', L('تحليل عدم التحصيل', 'Non-collection analysis'), L('استعرض ملخص التحليل وأسباب عدم التحصيل وأولويات التحصيل وجودة البيانات.', 'Review the analysis summary, reasons for non-collection, collection priorities and data quality.'), [
      link(analysisEntry('overview'), 'فتح تحليل عدم التحصيل', 'Open non-collection analysis')
    ]),
    group('exclusions', 'allocation', L('إدارة الاستبعادات', 'Exclusion management'), L('راجع أسباب الاستبعاد والفواتير المستبعدة.', 'Review exclusion reasons and excluded invoices.'), [
      link('/exclusions', 'الاستبعادات حسب السبب', 'Exclusions by reason'),
      link('/exclusions#excluded-invoices', 'الفواتير المستبعدة', 'Excluded invoices'),
      link('/exclusions#exclusion-upload', 'رفع ملف الاستبعادات', 'Upload exclusions', 'exclusion.upload')
    ]),
    group('enforcement', 'review', L('إدارة أوامر التنفيذ', 'Enforcement order management'), L('راجع طلبات التنفيذ والمخالفات وتفاصيل كل طلب.', 'Review enforcement requests, violations and the details of each request.'), [
      link('/enforcement', 'جميع أوامر التنفيذ', 'All enforcement orders'),
      link('/enforcement?view=sanad', 'طلبات سند', 'Sanad requests'),
      link('/enforcement?view=eefaa', 'مخالفات إيفاء', 'Efaa violations')
    ]),
    group('referrals', 'transfers', L('إحالات التنفيذ', 'Enforcement referrals'), L('تابع الإحالات والفواتير والعقود المرتبطة بها.', 'Track referrals and the invoices and contracts linked to them.'), [
      link('/enforcement?view=eligible', 'الفواتير القابلة للإحالة', 'Invoices eligible for referral'),
      link('/enforcement?view=invoices', 'الفواتير المحالة', 'Referred invoices'),
      link('/enforcement?view=contracts', 'العقود ذات الصلة', 'Related contracts')
    ]),
    group('contracts', 'assets', L('العقود الاستثمارية', 'Investment contracts'), L('راجع تفاصيل العقد وبيانات المستثمر وجدول الدفعات.', 'Review contract details, investor information and installment schedules.'), [
      link('/contracts', 'قائمة العقود الاستثمارية', 'Investment contracts list')
    ]),
    group('planning', 'budget-forecasts', L('تخطيط إيرادات التحصيل', 'Collection revenue planning'), L('تابع أداء الخطة وتوقعات التحصيل والفجوات.', 'Track plan performance, collection forecasts and gaps.'), [
      link('/planning', 'خطة التحصيل والتوقعات', 'Collection plan and forecasts'),
      link('/planning/new', 'خطة جديدة', 'New plan', 'planning.update'),
      link('/planning?editorTab=basics', 'بيانات الخطة', 'Plan details', 'planning.update')
    ]),
    group('revenue-settings', 'settings', L('إعدادات الإيرادات', 'Revenue settings'), L('حدد المستهدف ووزعه على الجهات والأشهر، واضبط الافتراضات لكل فترة.', 'Set the target, allocate it across entities and months, and adjust the assumptions for each period.'), [
      link('/revenue-settings', 'ضبط إعدادات الإيرادات', 'Manage revenue settings', 'planning.update')
    ])
  ].filter(group => group && group.items.length);
  // Keep the existing shortcut for accounts that can only open the review workspace.
  if (!cards.length && access.can('decisions')) {
    return [group('decisions', 'overview', L('المراجعة والمتابعة', 'Review & follow-up'), L('استعرض مؤشرات الإيرادات والأدلة والمقارنات قبل اتخاذ القرار.', 'Review revenue indicators, evidence and comparisons before making a decision.'), [
      link('/decisions', 'فتح غرفة القرارات', 'Open decision room')
    ])];
  }
  return cards;
}

// Only a row opened from an authorised invoice list has a list behind it.
// Bookmarks and returns from a related record keep the full record page.
export function invoiceListOrigin({ pathname, state }, can) {
  const from = state?.from;
  if (!pathname.startsWith('/invoices/') || state?.restore || !['/collection', '/invoices'].includes(from?.path)) return null;
  return canOpenRoute(from.path, can) ? from : null;
}

export function contractListOrigin({ pathname, state }, can) {
  const from = state?.from;
  if (!pathname.startsWith('/contracts/') || state?.restore || from?.path !== '/contracts') return null;
  return canOpenRoute(from.path, can) ? from : null;
}

// Resolve nested and legacy URLs without treating unrelated list filters as tabs.
export function workspaceDestination({ pathname, search, hash, state }) {
  const p = pathname.replace(/\/$/, '');
  const q = new URLSearchParams(search);
  if (p === '/workspaces' && q.has('analysis')) return analysisEntry(q.get('analysis')) || p;
  if (p.startsWith('/enforcement-orders/')) return '/enforcement?view=sanad';
  if (p.startsWith('/enforcement/violations/')) return '/enforcement?view=eefaa';
  if (p === '/enforcement') {
    const view = q.get('view') === 'orders' ? 'sanad' : q.get('view');
    return ['sanad', 'eefaa', 'eligible', 'invoices', 'contracts'].includes(view) ? p + '?view=' + view : p;
  }
  if (p === '/contracts' || p.startsWith('/contracts/')) return '/contracts';
  if (p === '/collection' || p === '/invoices') return p;
  if (p.startsWith('/invoices/')) {
    if (state?.from?.path === '/exclusions') return '/exclusions#excluded-invoices';
    return state?.from?.path === '/collection' ? '/collection' : '/invoices';
  }
  if (p === '/planning/new') return p;
  if (p === '/planning' || p.startsWith('/planning/')) {
    const tab = q.get('editorTab');
    if (hash === '#plan-targets' || tab === 'target') return '/planning#plan-targets';
    return tab ? '/planning?editorTab=' + tab : '/planning';
  }
  return p + hash;
}
