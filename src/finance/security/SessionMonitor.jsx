// Current Finance behavior: counted trusted activity, rolling renewal, and
// server-confirmed expiry. A stale/sleeping tab never revokes a shared session.
import { useEffect, useRef, useState } from 'react';
import { renewActivity, refreshMe, sessionDeadline, signOut } from '../../api/session';
import { useLang } from './adapter';
import './session.css';

export default function SessionMonitor({ state }) {
  const { t } = useLang(), [now, setNow] = useState(Date.now()), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const latest = useRef(state), renewRef = useRef(() => Promise.resolve(null)); latest.current = state;
  const { token, checking, session, notice } = state;
  const deadline = sessionDeadline(session);
  useEffect(() => {
    if (!token || checking) return undefined;
    let activity = 0, acknowledged = 0, lastAttempt = 0, lastCheck = 0, flight = null;
    const renew = () => {
      if (flight) return flight;
      const observed = activity; lastAttempt = Date.now();
      flight = renewActivity().then(result => { if (result) acknowledged = observed; return result; }).finally(() => { flight = null; });
      return flight;
    };
    renewRef.current = renew;
    const recheck = () => { lastCheck = Date.now(); void refreshMe(); };
    const touch = e => {
      if (!e.isTrusted) return;
      activity++;
      if (Date.now() - lastAttempt >= 5000 || sessionDeadline(latest.current.session) - Date.now() < 10000) void renew();
    };
    const resumed = () => { if (document.visibilityState === 'visible') recheck(); };
    const tick = () => {
      const at = Date.now(); setNow(at);
      if (activity > acknowledged && at - lastAttempt >= 5000) void renew();
      const expiredLocally = at >= sessionDeadline(latest.current.session);
      if (at - lastCheck >= (expiredLocally ? 5000 : 30000)) recheck();
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'input', 'scroll', 'wheel', 'touchstart'];
    for (const name of events) window.addEventListener(name, touch, { passive: true, capture: true });
    window.addEventListener('focus', resumed); document.addEventListener('visibilitychange', resumed);
    lastCheck = Date.now(); const ticker = setInterval(tick, 1000); tick();
    return () => { clearInterval(ticker); for (const name of events) window.removeEventListener(name, touch, true); window.removeEventListener('focus', resumed); document.removeEventListener('visibilitychange', resumed); renewRef.current = () => Promise.resolve(null); };
  }, [token, checking]);
  const logoutFailed = notice?.code === 'logout_failed';
  if (!token || checking || (!logoutFailed && deadline - now > 60000)) return null;
  async function renew() { setBusy(true); setError(false); const result = await renewRef.current(); setError(!result); setBusy(false); }
  return <aside className="iim-session-warning" role="alert" aria-label={t('تنبيه الجلسة', 'Session notice')}>
    {logoutFailed ? <strong>{t('تعذر تأكيد تسجيل الخروج من الخادم. تحقق من الاتصال وأعد المحاولة.', 'Could not confirm sign-out with the server. Check your connection and retry.')}</strong> : <><strong>{deadline > now ? <>{t('ستنتهي الجلسة خلال ', 'Session expires in ')}{Math.ceil((deadline - now) / 1000)}{t(' ثانية', ' seconds')}</> : t('جارٍ التحقق من صلاحية الجلسة…', 'Checking session validity…')}</strong><button type="button" disabled={busy} onClick={renew}>{t('متابعة العمل', 'Continue working')}</button></>}
    <button type="button" onClick={() => signOut()}>{logoutFailed ? t('إعادة محاولة الخروج', 'Retry sign-out') : t('تسجيل الخروج', 'Sign out')}</button>
    {error && <span>{t('تعذر تمديد الجلسة. تحقق من الاتصال.', 'Could not renew the session. Check your connection.')}</span>}
  </aside>;
}
