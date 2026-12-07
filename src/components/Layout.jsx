import { trapTab } from '../utils/modalFocus';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useI18n } from '../context/I18nContext';
import { useAccess } from '../context/AuthContext';
import { filterNav, canOpenSettings } from '../data/accessModel';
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
  // after a route change, keyboard / screen-reader focus moves to the new page's heading (not on the first load, and not when only the query changes)
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) { firstRoute.current = false; return undefined; }
    let tries = 0; let t = null;
    const move = () => { const h = document.querySelector('main h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } else if (tries < 12) { tries += 1; t = window.setTimeout(move, 100); } }; // the heading may appear after the data loads
    t = window.setTimeout(move, 30);
    return () => window.clearTimeout(t);
  }, [loc.pathname]);
  useFitTables(); // a table that cannot fit the page becomes stacked cards instead of scrolling sideways
  useEffect(() => { document.addEventListener('keydown', trapTab); return () => document.removeEventListener('keydown', trapTab); }, []);

  // Reuse the existing permission-filtered navigation model in Finance’s top shell.
  const access = useAccess();
  const groups = useMemo(() => {
    const labels = {
      '/insights': t('nav_insights'), '/insights-2': lang === 'ar' ? 'إدارة الإيرادات' : 'Revenue Management', '/decisions': lang === 'ar' ? 'غرفة القرارات' : 'Decision room',
      '/collection': t('nav_collection_worklist'), '/invoices': t('invoices'), '/enforcement': lang === 'ar' ? 'إدارة أوامر التنفيذ' : 'Enforcement orders management',
      '/exclusions': lang === 'ar' ? 'إدارة الاستبعادات' : 'Exclusions management', '/contracts': t('nav_contracts'),
      '/planning': t('nav_planning'), '/smart-reports': lang === 'ar' ? 'التقارير الذكية' : 'Smart reports', '/products': lang === 'ar' ? 'مصادر البيانات' : 'Data Sources', '/reference/metrics': t('nav_metrics')
    };
    return filterNav(access.can).map((g) => ({ key: g.key, label: lang === 'ar' ? g.ar : g.en, items: g.items.map((it) => ({ to: it.to, icon: it.icon, label: labels[it.to] || it.to })) }));
  }, [t, lang, access.can]);
  // system configuration and administration (metric definitions, users, roles) is its own, rarely used area — not one of the daily operational pages
  const settingsTab = { to: '/settings', icon: 'settings', label: t('nav_system_settings') };
  const showSettings = canOpenSettings(access.can);

  // an invoice page keeps the menu item of the list it was opened from (the exclusion register, the uncollected list); opened any other way it stays under the collected list
  const fromList = loc.pathname.startsWith('/invoices/') && ['/exclusions', '/collection'].includes(loc.state?.from?.path) ? loc.state.from.path : null;
  const isActive = (tab, a) => fromList ? tab.to === fromList : a || (tab.to === '/enforcement' && loc.pathname.startsWith('/enforcement-orders')) || (tab.to === '/insights' && loc.pathname.startsWith('/decisions') && access.can('dashboard'));
  const itemActive = tab => isActive(tab, loc.pathname === tab.to || loc.pathname.startsWith(tab.to + '/'));
  const activeGroup = groups.find(group => group.items.some(itemActive));
  const groupIcons = { overview: 'overview', collection: 'revenue', planning: 'planning', data: 'data', reference: 'data' };
  const links = groups.map(group => ({
    to: group.items[0].to, ar: group.items.length === 1 ? group.items[0].label : group.label,
    en: group.items.length === 1 ? group.items[0].label : group.label,
    icon: groupIcons[group.key], active: group === activeGroup
  }));
  // System administration lives in the account menu, as in Finance.
  const footerLinks = [...groups.flatMap(group => group.items), ...(showSettings ? [settingsTab] : [])]
    .map(item => ({ ...item, ar: item.label, en: item.label }));

  const pageTitle = useMemo(() => {
    const p = loc.pathname.replace(/\/+$/, '');
    if (p === '/insights-2') return lang === 'ar' ? 'إدارة الإيرادات' : 'Revenue Management';
    if (p === '' || p === '/' || p.startsWith('/insights')) return t('nav_insights');
    if (p.startsWith('/reference/metrics')) return t('nav_metrics');
    if (p.startsWith('/settings/users')) return lang === 'ar' ? 'إدارة المستخدمين' : 'User management';
    if (p.startsWith('/settings/roles')) return lang === 'ar' ? 'الأدوار والصلاحيات' : 'Roles and permissions';
    if (p.startsWith('/settings')) return t('nav_system_settings');
    if (p.startsWith('/contracts')) return t('nav_contracts');
    if (p.startsWith('/invoices')) return t('invoices');
    if (p.startsWith('/collection')) return t('nav_collection_worklist');
    if (p.startsWith('/exclusions')) return lang === 'ar' ? 'إدارة الاستبعادات' : 'Exclusions management';
    if (p.startsWith('/products')) return lang === 'ar' ? 'مصادر البيانات' : 'Data Sources';
    if (p.startsWith('/decisions')) return lang === 'ar' ? 'غرفة القرارات' : 'Decision room';
    if (p.startsWith('/assistant')) return lang === 'ar' ? 'مساعد إدارة الفواتير والتحصيل' : 'Invoice and Collection Management Assistant';
    if (p.startsWith('/smart-reports')) return lang === 'ar' ? 'التقارير الذكية' : 'Smart reports';
    if (p.startsWith('/planning')) return t('nav_planning');
    if (p.startsWith('/enforcement')) return lang === 'ar' ? 'إدارة أوامر التنفيذ' : 'Enforcement orders management';
    if (p.startsWith('/analysis')) return lang === 'ar' ? 'نتيجة التحليل' : 'Analysis result';
    return 'INTELLIBILL';
  }, [loc.pathname, t, lang]);

  // the browser tab names the page (history, bookmarks and screen readers announce it); the product name stays as set in index.html
  const baseTitle = useMemo(() => document.title.split(' | ').pop(), []);
  useEffect(() => { document.title = pageTitle && pageTitle !== 'INTELLIBILL' ? `${pageTitle} | ${baseTitle}` : baseTitle; }, [pageTitle, baseTitle]);

  return (
    <div className={`finance-app${loc.pathname === '/assistant' ? ' is-assistant' : ''}`}>
      {IS_TIME_TRAVEL && <div className="day-banner" role="status" data-testid="demo-date-banner">{lang === 'ar' ? `وضع العرض: التاريخ مثبّت على ${DEMO_TODAY} (عبر demoToday — للعرض والمراجعة فقط، وليس تاريخ اليوم الفعلي).` : `Demo mode: the date is pinned to ${DEMO_TODAY} (via demoToday — for demonstration and review only, not today's real date).`} <a href="?demoToday=reset">{lang === 'ar' ? 'إلغاء التثبيت' : 'Unpin'}</a></div>}
      {dayChanged && <div className="day-banner" role="status">{lang === 'ar' ? 'تغيّر التاريخ منذ فتح الصفحة؛ الأرقام تخص اليوم السابق.' : 'The date has changed since this page was opened; figures belong to the previous day.'} <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>{lang === 'ar' ? 'تحديث الآن' : 'Refresh now'}</button></div>}
      <AppHeader links={links} />
      <div className="portal-layout portal-top-layout system-layout">
        <main className="portal-main content" id="main-content" data-density={loc.pathname === '/assistant' ? 'assistant' : 'compact'} tabIndex={-1}>
          <div className="wrap">
            <div className="iim-page-context"><span>{pageTitle}</span><DataDisclosure /></div>
            <WorkspaceNavigation group={activeGroup} isActive={itemActive} />
            <Outlet />
          </div>
        </main>
      </div>
      {loc.pathname !== '/assistant' && <SystemFooter links={footerLinks} disclosure={lang === 'ar' ? `بيانات التحليل المالي تجريبية. ${furasAvailability.message.ar} · التواريخ والأوقات بتوقيت الرياض` : `Financial analysis uses demo data. ${furasAvailability.message.en} · dates and times are Asia/Riyadh`} />}
      <FloatingAssistantButton />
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
