import React from 'react';
import { Routes, Route, Navigate, useParams, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { RequireRoute, LandingRedirect, SettingsLanding, NotAuthorisedPage } from './components/access/AccessGuards';
import Login from './pages/Login';
import Layout from './components/Layout';
import Dashboard2 from './pages/Dashboard2';
import Workspaces from './pages/Workspaces';
import SmartReportsPage from './pages/SmartReportsPage';
import Reports from './pages/Reports';
import Review from './pages/Review';
import Plans from './pages/Plans';
import RevenueSettings from './pages/RevenueSettings';
import PlanDetail from './pages/PlanDetail';
import SystemSettings from './finance/security/SystemSettings';
import Metrics from './pages/Metrics';
import MetricDetail from './pages/MetricDetail';
import InvoiceWorkspace from './pages/InvoiceWorkspace';
import Exclusions from './pages/Exclusions';
import Products from './pages/Products';
import ProductPage from './pages/ProductPage';
import EnforcementHome from './pages/EnforcementHome';
import EefaaViolationPage from './pages/EefaaViolationPage';
import EnforcementOrderPage from './pages/EnforcementOrderPage';
import AnalysisResultPage from './pages/AnalysisResultPage';
import NotFound from './pages/NotFound';
import ContractWorkspace from './pages/furas/ContractWorkspace';
import FurasProduct from './pages/furas/FurasProduct';
import UserManagement from './pages/admin/UserManagement';
import RolesPermissions from './pages/admin/RolesPermissions';

// Investment contracts use browser-local preview data; the Furas product page still reads the local Databank exports, every other product uses generated invoices.
function ProductRoute() { const { key } = useParams(); return key === 'foras' ? <FurasProduct /> : <ProductPage />; }

function ProtectedRoute({ children }) {
  const { user, checking } = useAuth();
  const { pathname, search, hash, state } = useLocation();
  const wasSignedIn = React.useRef(false);
  React.useEffect(() => { if (user) wasSignedIn.current = true; }, [user]);
  if (checking) return <div role="status" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>…</div>; // the stored session is being re-validated with the data service
  // Resume an initial deep link without carrying a previous user's location across logout.
  if (!user) return <Navigate to="/login" replace state={wasSignedIn.current ? null : { returnTo: { pathname, search, hash } }} />;
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return <Navigate replace to={{ pathname: pathname.replace(/\/+$/, '') || '/', search, hash }} state={state} />;
  }
  return children;
}

// A page route: `pattern` is the key of ROUTE_PERMISSIONS (src/data/accessModel.js) — the module(s) that open the page. A route without an entry stays closed.
// (Redirect routes are plain <Navigate>s: the guard of their destination applies.)
const page = (pattern, element) => <Route key={pattern} path={pattern} element={<RequireRoute pattern={pattern}>{element}</RequireRoute>} />;

function Redirect({ make, to, defaults }) {
  const params = useParams(), location = useLocation();
  const query = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(defaults || {})) {
    if (!query.has(key)) query.set(key, value);
  }
  return <Navigate replace to={{ pathname: to || make(params, location), search: query.toString(), hash: location.hash }} state={location.state} />;
}

// Retired dashboard bookmarks keep their scope; old smart-report links still open the assistant.
function InsightsRedirect() {
  const location = useLocation();
  const search = new URLSearchParams(location.search);
  const view = search.get('view');
  const destination = view === 'smart' ? '/assistant' : ['fixed', 'reports'].includes(view) ? '/reports' : '/insights-2';
  search.delete('view');
  return <Navigate to={`${destination}${search.size ? `?${search}` : ''}${location.hash}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<LandingRedirect />} />
        <Route path="insights" element={<InsightsRedirect />} />
        {page('insights-2', <Dashboard2 />)}
        {page('workspaces', <Workspaces />)}
        {page('planning', <Plans />)}
        {page('revenue-settings', <RevenueSettings />)}
        {page('revenue-targets', <RevenueSettings uploadMode />)}
        {page('planning/:planId', <PlanDetail />)}
        <Route path="executive" element={<InsightsRedirect />} />
        <Route path="dashboard" element={<InsightsRedirect />} />
        {page('reports', <Reports />)}
        {page('review', <Review />)}
        {page('assistant', <SmartReportsPage />)}
        <Route path="smart-reports" element={<Redirect make={(_, location) => new URLSearchParams(location.search).has('q') ? '/assistant' : '/reports'} />} />
        {page('decisions', <Review decisionRoom />)}
        <Route path="strategic" element={<Redirect to="/planning" />} />
        <Route path="decision-room" element={<Redirect to="/decisions" />} />
        <Route path="what-if" element={<Redirect to="/planning" />} />
        <Route path="noncollection" element={<Redirect to="/collection" />} />
        <Route path="settings" element={<SettingsLanding />} />
        <Route path="settings/data-sources" element={<Redirect to="/products" />} />
        <Route path="settings/data-quality" element={<Navigate to="/workspaces?analysis=quality" replace />} />
        {page('reference/metrics', <Metrics />)}
        {page('reference/metrics/:id', <MetricDetail />)}
        {page('settings/security', <SystemSettings />)}
        <Route path="settings/metrics" element={<Redirect make={() => '/reference/metrics'} />} />
        <Route path="settings/metrics/:id" element={<Redirect make={(p) => `/reference/metrics/${encodeURIComponent(p.id)}`} />} />
        {page('settings/users', <UserManagement />)}
        {page('settings/roles', <RolesPermissions />)}
        <Route path="data-sources" element={<Redirect to="/products" />} />
        {page('contracts', <ContractWorkspace />)}
        <Route path="metrics" element={<Redirect to="/reference/metrics" />} />
        {page('invoices', <InvoiceWorkspace />)}
        <Route path="risk" element={<InsightsRedirect />} />
        {page('collection', <InvoiceWorkspace />)}
        {page('exclusions', <Exclusions />)}
        {page('products', <Products />)}
        {page('products/:key', <ProductRoute />)}
        {page('invoices/:id', <InvoiceWorkspace />)}
        {page('contracts/:no', <ContractWorkspace />)}
        {page('enforcement', <EnforcementHome />)}
        <Route path="enforcement-orders" element={<Redirect to="/enforcement" defaults={{ view: 'orders' }} />} />
        {page('enforcement/violations/:key', <EefaaViolationPage />)}
        {page('enforcement-orders/:enforceNum', <EnforcementOrderPage />)}
        {page('analysis/:taskId', <AnalysisResultPage />)}
        {/* superseded addresses keep working: they land on the single full-page experience */}
        <Route path="sanad-orders" element={<Redirect to="/enforcement" defaults={{ view: 'orders' }} />} />
        <Route path="sanad-orders/:enforceNum" element={<Redirect make={(p) => `/enforcement-orders/${encodeURIComponent(p.enforceNum)}`} />} />
        <Route path="investment-invoices" element={<Redirect to="/invoices" />} />
        <Route path="investment-invoices/:id" element={<Redirect make={(p) => `/invoices/${encodeURIComponent(p.id)}`} />} />
        <Route path="not-authorised" element={<NotAuthorisedPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
