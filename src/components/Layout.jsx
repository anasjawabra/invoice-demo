import { trapTab } from '../utils/modalFocus';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { contractListOrigin, invoiceListOrigin, workspaceGroups, workspaceDestination } from '../data/workspaceNavigation';
import { useAr } from '../utils/useAr';
import { useI18n } from '../context/I18nContext';
import { useAccess } from '../context/AuthContext';
import { filterNav, canOpenSettings, canOpenRoute } from '../data/accessModel';
import { riyadhToday, DEMO_TODAY, IS_TIME_TRAVEL } from '../data/clock';
import { ToastProvider } from './Toast';
import AppHeader, { DataDisclosure } from './header/AppHeader';
import SystemFooter from '../finance/components/SystemFooter';
import WorkspaceNavigation from '../finance/components/WorkspaceNavigation';
import AppIcon from './AppIcon';
import FloatingAssistantButton from './FloatingAssistantButton';
import BrandMark from './BrandMark';
import AnalysisHost from './analysis/AnalysisHost';
import { FurasAvailabilityProvider, useFurasAvailability } from '../context/FurasAvailabilityContext';
import { useFitTables } from '../utils/fitTables';

function Icon({ name }) { return <AppIcon name={name} size={18} className={name === 'chevrons' ? 'sb-chev' : undefined} />; }

function LayoutInner() {
  const furasAvailability = useFurasAvailability();
  const { t, lang } = useI18n();
  // D-12: «today» is read once when the page loads; a tab left open past midnight (Riyadh) says so instead of silently showing yesterday
  const [dayChanged, setDayChanged] = useState(false);
  useEffect(() => { const check = () => { if (!IS_TIME_TRAVEL && riyadhToday() !== DEMO_TODAY) setDayChanged(true); }; check(); const id = setInterval(check, 300000); document.addEventListener('visibilitychange', check); window.addEventListener('focus', check); return () => { clearInterval(id); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); }; }, []);
  const loc = useLocation();
  const access = useAccess();
  const listOrigin = invoiceListOrigin(loc, access.can) || contractListOrigin(loc, access.can);
  const pagePath = listOrigin?.path || loc.pathname;
  // after a route change, keyboard / screen-reader focus moves to the new page's heading (not on the first load, and not when only the query changes)
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) { firstRoute.current = false; return undefined; }
    let tries = 0; let t = null;
    const move = () => { const h = document.querySelector('main h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } else if (tries < 12) { tries += 1; t = window.setTimeout(move, 100); } }; // the heading may appear after the data loads
    t = window.setTimeout(move, 30);
    return () => window.clearTimeout(t);
  }, [pagePath]);
  useFitTables(); // a table that cannot fit the page becomes stacked cards instead of scrolling sideways
  useEffect(() => { document.addEventListener('keydown', trapTab); return () => document.removeEventListener('keydown', trapTab); }, []);

  // Reuse the existing permission-filtered navigation model in Finance’s top shell.
  const { L } = useAr();
  const destination = workspaceDestination(loc);
  const cards = useMemo(() => workspaceGroups(access, L, destination), [access, L, destination]);
  const currentCard = cards.find(card => card.items.some(item => item.to === destination));
  useEffect(() => {
    if (pagePath === '/workspaces' || currentCard) window.scrollTo(0, 0);
  }, [pagePath, destination]);
  const groups = useMemo(() => {
    const labels = {
      '/insights-2': t('nav_insights'), '/decisions': lang === 'ar' ? 'غرفة القرارات' : 'Decision room',
      '/collection': t('nav_collection_worklist'), '/invoices': t('invoices'), '/enforcement': lang === 'ar' ? 'إدارة أوامر التنفيذ' : 'Enforcement order management',
      '/exclusions': lang === 'ar' ? 'إدارة الاستبعادات' : 'Exclusion management', '/contracts': t('nav_contracts'),
      '/planning': t('nav_planning'), '/smart-reports': lang === 'ar' ? 'التقارير الذكية' : 'Smart reports', '/revenue-targets': lang === 'ar' ? 'رفع المستهدفات' : 'Target uploads', '/products': lang === 'ar' ? 'مصادر البيانات' : 'Data sources', '/reference/metrics': t('nav_metrics')
    };
    return filterNav(access.can).map((g) => ({ key: g.key, label: lang === 'ar' ? g.ar : g.en, items: g.items.map((it) => ({ to: it.to, icon: it.icon, label: labels[it.to] || it.to })) }));
  }, [t, lang, access.can]);
  const workspaceTab = { to: '/workspaces', icon: 'grid', label: lang === 'ar' ? 'مساحات العمل' : 'Workspaces' };
  const showWorkspaces = canOpenRoute(workspaceTab.to, access.can);
  const settingsTab = { to: '/settings', icon: 'settings', label: t('nav_system_settings') };
  const showSettings = canOpenSettings(access.can);

  // an invoice page keeps the menu item of the list it was opened from (the exclusion register, the uncollected list); opened any other way it stays under the collected list
  const fromList = loc.pathname.startsWith('/invoices/') && ['/exclusions', '/collection'].includes(loc.state?.from?.path) ? loc.state.from.path : null;
  const itemActive = tab => {
    if (fromList) return tab.to === fromList;
    if (loc.pathname.startsWith('/analysis/')) return tab.to === '/collection';
    if (loc.pathname.startsWith('/enforcement-orders/')) return tab.to === '/enforcement';
    return loc.pathname === tab.to || loc.pathname.startsWith(tab.to + '/');
  };
  const activeGroup = groups.find(group => group.items.some(itemActive));
  const cockpit = groups.flatMap(group => group.items).find(item => item.to === '/insights-2');
  const data = groups.find(group => group.key === 'data');
  const dataHome = data?.items.find(item => item.to === '/products') ?? data?.items[0];
  const reviewing = loc.pathname === '/review' || loc.pathname === '/decisions';
  const inWorkspace = pagePath === '/revenue-settings' || itemActive(workspaceTab) || ['collection', 'planning'].includes(activeGroup?.key);
  const links = [
    cockpit && { ...cockpit, icon: 'overview', active: itemActive(cockpit) },
    showWorkspaces && { ...workspaceTab, active: inWorkspace },
    access.can('decisions') && { to: '/review', label: lang === 'ar' ? 'المراجعة والمتابعة' : 'Review & follow-up', icon: 'review', active: reviewing },
    access.can('smart_reports') && { to: '/reports', label: lang === 'ar' ? 'التقارير' : 'Reports', icon: 'report', active: loc.pathname === '/reports' },
    dataHome && { to: dataHome.to, label: lang === 'ar' ? 'مركز البيانات' : 'Data center', icon: 'data', active: activeGroup === data }
  ].filter(Boolean).map(item => ({ ...item, ar: item.label, en: item.label }));
  const footerLinks = [...(showWorkspaces ? [workspaceTab] : []), ...groups.filter(group => group.key !== 'data').flatMap(group => group.items).filter(item => item.to !== '/insights-2'), ...(showSettings ? [settingsTab] : [])]
    .map(item => ({ ...item, ar: item.label, en: item.label }));

  const pageTitle = useMemo(() => {
    const p = pagePath.replace(/\/+$/, '');
    if (p === '/collection' || p === '/invoices') return lang === 'ar' ? 'قائمة الفواتير' : 'Invoice list';
    if (p.startsWith('/invoices/')) return lang === 'ar' ? 'تفاصيل الفاتورة' : 'Invoice details';
    if (p === '/review') return lang === 'ar' ? 'المراجعة والمتابعة' : 'Review & follow-up';
    if (p === '/reports') return lang === 'ar' ? 'التقارير' : 'Reports';
    if (p === '/workspaces') return currentCard?.label || workspaceTab.label;
    if (p === '' || p === '/' || p.startsWith('/insights')) return t('nav_insights');
    if (p.startsWith('/reference/metrics')) return t('nav_metrics');
    if (p.startsWith('/settings/users')) return lang === 'ar' ? 'إدارة المستخدمين' : 'User management';
    if (p.startsWith('/settings/roles')) return lang === 'ar' ? 'الأدوار والصلاحيات' : 'Roles and permissions';
    if (p.startsWith('/settings')) return t('nav_system_settings');
    if (p.startsWith('/contracts')) return t('nav_contracts');
    if (p.startsWith('/invoices')) return t('invoices');
    if (p.startsWith('/collection')) return t('nav_collection_worklist');
    if (p.startsWith('/exclusions')) return lang === 'ar' ? 'إدارة الاستبعادات' : 'Exclusion management';
    if (p === '/revenue-targets') return lang === 'ar' ? 'رفع المستهدفات' : 'Target uploads';
    if (p.startsWith('/products')) return lang === 'ar' ? 'مركز البيانات' : 'Data center';
    if (p.startsWith('/decisions')) return lang === 'ar' ? 'غرفة القرارات' : 'Decision room';
    if (p.startsWith('/assistant')) return lang === 'ar' ? 'مساعد إدارة الفواتير والتحصيل' : 'Invoice and Collection Management Assistant';
    if (p.startsWith('/smart-reports')) return lang === 'ar' ? 'التقارير الذكية' : 'Smart reports';
    if (p === '/revenue-settings') return lang === 'ar' ? 'إعدادات الإيرادات' : 'Revenue settings';
    if (p.startsWith('/planning')) return t('nav_planning');
    if (p.startsWith('/enforcement')) return lang === 'ar' ? 'إدارة أوامر التنفيذ' : 'Enforcement order management';
    if (p.startsWith('/analysis')) return lang === 'ar' ? 'نتيجة التحليل' : 'Analysis result';
    return 'INTELLIBILL';
  }, [pagePath, t, lang, workspaceTab.label, currentCard?.label]);

  // the browser tab names the page (history, bookmarks and screen readers announce it); the product name stays as set in index.html
  const baseTitle = useMemo(() => document.title.split(' | ').pop(), []);
  useEffect(() => { document.title = pageTitle && pageTitle !== 'INTELLIBILL' ? `${pageTitle} | ${baseTitle}` : baseTitle; }, [pageTitle, baseTitle]);

  return (
    <div className={`finance-app${loc.pathname === '/assistant' ? ' is-assistant' : ''}`}>
      {IS_TIME_TRAVEL && <div className="day-banner" role="status" data-testid="demo-date-banner">{lang === 'ar' ? `وضع العرض: التاريخ مثبت على ${DEMO_TODAY} (عبر demoToday — للعرض والمراجعة فقط، وليس تاريخ اليوم الفعلي).` : `Demo mode: the date is pinned to ${DEMO_TODAY} (via demoToday — for demonstration and review only, not today's real date).`} <a href="?demoToday=reset">{lang === 'ar' ? 'إلغاء التثبيت' : 'Unpin'}</a></div>}
      {dayChanged && <div className="day-banner" role="status">{lang === 'ar' ? 'تغير التاريخ منذ فتح الصفحة؛ الأرقام تخص اليوم السابق.' : 'The date has changed since this page was opened; figures belong to the previous day.'} <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>{lang === 'ar' ? 'تحديث الآن' : 'Refresh now'}</button></div>}
      <AppHeader links={links}>
        {loc.pathname !== '/workspaces' && !listOrigin && <FloatingAssistantButton />}
      </AppHeader>
      <div className="portal-layout portal-top-layout system-layout">
        <main className="portal-main content" id="main-content" data-density={loc.pathname === '/assistant' ? 'assistant' : 'compact'} tabIndex={-1}>
          <div className="wrap">
            {(loc.pathname !== '/workspaces' || currentCard) && <div className="iim-page-context"><span>{currentCard?.items.length > 1 ? currentCard.items.find(item => item.to === destination)?.label : pageTitle}</span><DataDisclosure /></div>}
            {data && activeGroup === data && <WorkspaceNavigation group={data} isActive={itemActive} />}
            {currentCard && <WorkspaceNavigation group={currentCard} isActive={item => item.to === destination} />}
            <Outlet context={cards} />
          </div>
        </main>
      </div>
      {loc.pathname !== '/assistant' && <SystemFooter links={footerLinks} disclosure={lang === 'ar' ? `بيانات التحليل المالي تجريبية. ${furasAvailability.message.ar} · جميع التواريخ والأوقات بتوقيت الرياض` : `Financial analysis uses demo data. ${furasAvailability.message.en} · dates and times are Asia/Riyadh`} />}
      <AnalysisHost />
    </div>
  );
}

export default function Layout() {
  return (
    <ToastProvider>
      <FurasAvailabilityProvider><LayoutInner /></FurasAvailabilityProvider>
    </ToastProvider>
  );
}
