import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useI18n } from '../context/I18nContext';
import { useAuth } from '../context/AuthContext';
import { authErrorText, routeEntry } from '../data/accessModel';
import PublicLoginShell from '../finance/components/PublicLoginShell';
import LoginCaptcha from '../finance/security/LoginCaptcha';
import { authRequest, finishEnrollment } from '../api/session';

export default function Login() {
  const { t, lang } = useI18n();
  const { user, login, activate, notice, clearNotice } = useAuth();
  const nav = useNavigate();
  const { state } = useLocation();
  const [sp, setSp] = useSearchParams();
  const code = sp.get('activate') || ''; // /login?activate=<one-time code>: set the first password (or a new one) with the code an administrator gave you
  const [mode, setMode] = useState('login');
  const activating = !!code && mode === 'login';
  const [security, setSecurity] = useState(null), [statusError, setStatusError] = useState(false);
  const [recovery, setRecovery] = useState(null);
  const [challenge, setChallenge] = useState(null), [verificationCode, setVerificationCode] = useState(''), [email, setEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState(''), [captchaKey, setCaptchaKey] = useState(0), [clock, setClock] = useState(Date.now());
  const L = (ar, en) => lang === 'en' ? en : ar;
  const captchaNeeded = security?.captchaEnabled && ['login', 'forgot'].includes(mode);
  const wait = challenge ? Math.max(0, Math.ceil((challenge.resendAt - clock) / 1000)) : 0;
  async function loadStatus() { setStatusError(false); try { const r = await authRequest('status'); setSecurity(r.security); } catch { setStatusError(true); } }
  useEffect(() => { loadStatus(); const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, []);
  function acceptChallenge(r) { setChallenge({ ...r, resendAt: Date.now() + (r.resendAfter || 0) * 1000 }); setVerificationCode(''); }
  function move(next) { setMode(next); setRecovery(null); setChallenge(null); setErrCode(''); setPassword(''); setPassword2(''); setVerificationCode(''); setCaptchaToken(''); setCaptchaKey(k => k + 1); }

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [errCode, setErrCode] = useState('');
  const [requiredErrors, setRequiredErrors] = useState({});
  const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []); // a pending sign-in must not touch the page after it was left
  // Only resume a registered in-app destination from the router, after authentication.
  // Its normal route guard still checks the account that just signed in.
  useEffect(() => {
    if (!user) return;
    const { pathname, search, hash } = state?.returnTo || {};
    const internal = typeof pathname === 'string' && pathname.startsWith('/') && !pathname.startsWith('//')
      && !pathname.includes('\\') && routeEntry(pathname)?.pattern !== '*';
    nav(internal ? { pathname, search, hash } : '/', { replace: true });
  }, [user, nav, state]);

  const err = errCode ? authErrorText(errCode, lang) : '';
  const noticeText = notice && !errCode ? authErrorText(notice.code === 'account_inactive' ? 'account_inactive' : 'unauthenticated', lang) : '';

  // The password is posted once to the data service and dropped. What the person sees afterwards is decided ONLY by their account (role + geographic scope), never by anything chosen on this page.
  async function onSubmit(e) {
    e.preventDefault();
    setErrCode(''); clearNotice();
    if (['forgot', 'reset', 'otp', 'totp', 'enroll'].includes(mode)) {
      if (mode === 'reset' && password !== password2) { setErrCode('password_mismatch'); return; }
      setBusy(true);
      try {
        if (mode === 'forgot') { acceptChallenge(await authRequest('reset/request', { email, captchaToken })); setMode('reset'); }
        else if (mode === 'reset') { await authRequest('reset/confirm', { challengeId: challenge.challengeId, code: verificationCode, password }); move('done'); }
        else if (mode === 'enroll') { const result = await authRequest('totp/enroll/confirm', { challengeId: challenge.challengeId, code: verificationCode }, { deferSession: true }); setRecovery(result); setChallenge(null); setVerificationCode(''); setMode('recovery'); }
        else await authRequest(`${mode}/verify`, { challengeId: challenge.challengeId, code: verificationCode });
      } catch (e) { setErrCode(e.message); } finally { setBusy(false); setCaptchaToken(''); setCaptchaKey(k => k + 1); }
      return;
    }
    const missing = activating ? {} : { ...(!username.trim() ? { username: true } : {}), ...(!password ? { password: true } : {}) };
    setRequiredErrors(missing);
    if (Object.keys(missing).length) { document.getElementById(missing.username ? 'login-user' : 'login-pass')?.focus(); return; }
    if (activating) {
      if (password.length < 8) { setErrCode('weak_password'); return; }
      if (password !== password2) { setErrCode('password_mismatch'); return; }
    }
    setBusy(true);
    let r;
    try {
      r = activating ? await activate(code, password, { captchaToken }) : await login(username.trim(), password, { captchaToken });
    } catch { r = { ok: false, error: 'network' }; }
    if (!alive.current) return;
    setBusy(false); setPassword(''); setPassword2(''); setCaptchaToken(''); setCaptchaKey(k => k + 1);
    if (!r.ok) { setErrCode(r.error || 'invalid_credentials'); return; }
    if (activating) setSp({}, { replace: true });
    if (r.otpRequired || r.totpRequired || r.totpEnrollmentRequired) { acceptChallenge(r); setMode(r.totpEnrollmentRequired ? 'enroll' : r.totpRequired ? 'totp' : 'otp'); return; }
  }

  async function resend() { setBusy(true); setErrCode(''); try { acceptChallenge(await authRequest('otp/resend', { challengeId: challenge.challengeId })); } catch (e) { setErrCode(e.message); } finally { setBusy(false); } }

  return (
    <PublicLoginShell>
      <form className="login-card account-login" onSubmit={onSubmit}>
          <h2>{mode === 'login' ? (activating ? L('تفعيل الحساب', 'Activate your account') : t('welcome')) : mode === 'forgot' ? L('نسيت كلمة المرور', 'Forgot password') : mode === 'reset' ? L('إعادة تعيين كلمة المرور', 'Reset password') : mode === 'done' ? L('تم تغيير كلمة المرور', 'Password changed') : L('التحقق من الدخول', 'Sign-in verification')}</h2>
          {mode === 'login' && <div className="login-note">{activating ? (lang === 'en' ? 'Choose a password to activate your account. You can use the activation code only once.' : 'اختر كلمة مرور لإكمال التفعيل. يمكنك استخدام رمز التفعيل مرة واحدة فقط.') : t('login_lead')}</div>}
          {noticeText ? <div className="login-note" role="status" style={{ marginBlock: 8 }}>{noticeText}</div> : null}

          {statusError && <div role="alert"><p>{L('تعذر تحميل إعدادات الدخول.', 'Could not load sign-in settings.')}</p><button type="button" onClick={loadStatus}>{L('إعادة المحاولة', 'Retry')}</button></div>}
            {mode === 'done' && <p role="status">{L('تم إنهاء الجلسات السابقة. سجل الدخول بكلمة المرور الجديدة.', 'Your previous sessions have ended. Sign in with your new password.')}</p>}
            {mode === 'forgot' && <div className="field lf"><p>{L('إذا كان الحساب نشطا وكانت خدمة البريد متاحة، فسيصلك رمز الاستعادة عبر البريد الإلكتروني.', 'If your account is active and the email service is available, you’ll receive a recovery code by email.')}</p><label htmlFor="recovery-email">{L('البريد الإلكتروني المسجل', 'Registered email address')}</label><div className="lf-input"><input id="recovery-email" className="input" type="email" dir="ltr" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email"/></div></div>}
            {mode === 'enroll' && <div className="field lf"><p>{L('اربط تطبيق المصادقة بهذا المفتاح، ثم أدخل رمز التطبيق لإكمال الدخول.', 'Add this key to your authenticator app, then enter the code from the app to sign in.')}</p><label htmlFor="enrollment-secret">{L('مفتاح الإعداد', 'Setup key')}</label><div className="lf-input"><input id="enrollment-secret" className="input" dir="ltr" readOnly value={challenge?.secret || ''}/></div></div>}
            {mode === 'recovery' && <div role="status"><p>{L('احفظ رموز الاسترداد في مكان آمن. لن تظهر مرة أخرى.', 'Store these recovery codes safely. They are shown only once.')}</p><ul dir="ltr">{recovery?.recoveryCodes.map(code => <li key={code}><code>{code}</code></li>)}</ul><button type="button" className="login-btn" onClick={() => { finishEnrollment(recovery); setRecovery(null); }}>{L('حفظت الرموز — متابعة', 'I’ve saved my codes. Continue')}</button></div>}
            {['otp','totp','reset','enroll'].includes(mode) && <div className="field lf"><label htmlFor="verification-code">{mode === 'enroll' ? L('رمز تطبيق المصادقة', 'Authenticator code') : mode === 'totp' ? L('رمز تطبيق المصادقة أو أحد رموز الاسترداد', 'Authenticator code or recovery code') : L('رمز التحقق المرسل إلى بريدك', 'Verification code sent by email')}</label><div className="lf-input"><input id="verification-code" className="input" required dir="ltr" autoComplete="one-time-code" maxLength={mode === 'totp' ? 24 : 6} inputMode={mode === 'totp' ? 'text' : 'numeric'} value={verificationCode} onChange={e => setVerificationCode(e.target.value.trim())}/></div></div>}
            {['login', 'reset'].includes(mode) && <>
            <div className="row">
              {!activating && mode === 'login' && <div className="field lf">
                <label htmlFor="login-user">{t('label_user')}</label>
                <div className="lf-input"><input
                  id="login-user"
                  className="input"
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); setRequiredErrors((v) => ({ ...v, username: false })); }}
                  aria-required="true"
                  aria-invalid={!!requiredErrors.username}
                  aria-describedby={requiredErrors.username ? 'login-user-error' : undefined}
                  placeholder={t('placeholder_user')}
                  autoComplete="username"
                /></div>
                {requiredErrors.username && <div className="field-error" id="login-user-error">{lang === 'en' ? 'Enter your username.' : 'أدخل اسم المستخدم.'}</div>}
              </div>}
              <div className="field lf">
                <label htmlFor="login-pass">{activating || mode === 'reset' ? (lang === 'en' ? 'New password' : 'كلمة المرور الجديدة') : t('label_pass')}</label>
                <div className="lf-input"><input
                  id="login-pass"
                  className="input"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setRequiredErrors((v) => ({ ...v, password: false })); }}
                  aria-required="true"
                  aria-invalid={!!requiredErrors.password}
                  aria-describedby={requiredErrors.password ? 'login-pass-error' : undefined}
                  placeholder={t('placeholder_pass')}
                  type="password"
                  required minLength={activating || mode === 'reset' ? 8 : undefined} maxLength={128} autoComplete={activating || mode === 'reset' ? 'new-password' : 'current-password'}
                /></div>
                {requiredErrors.password && <div className="field-error" id="login-pass-error">{lang === 'en' ? 'Enter your password.' : 'أدخل كلمة المرور.'}</div>}
              </div>
              {(activating || mode === 'reset') && <div className="field lf">
                <label htmlFor="login-pass2">{lang === 'en' ? 'Confirm password' : 'تأكيد كلمة المرور'}</label>
                <div className="lf-input"><input id="login-pass2" required minLength={8} className="input" value={password2} onChange={(e) => setPassword2(e.target.value)} type="password" autoComplete="new-password" /></div>
              </div>}
            </div>

            </>}
            {captchaNeeded && <><LoginCaptcha siteKey={security.captchaSiteKey} onToken={setCaptchaToken} resetKey={captchaKey}/><button type="button" className="login-link" onClick={() => setCaptchaKey(k => k + 1)}>{L('إعادة تحميل التحقق', 'Reload verification')}</button></>}
            <div className="field lf">
              {!['done','recovery'].includes(mode) && <button className="login-btn" disabled={busy || !security || (captchaNeeded && !captchaToken)} type="submit">
                {busy ? t('logging_in') : mode === 'forgot' ? L('إرسال رمز الاستعادة', 'Send recovery code') : mode === 'reset' ? L('حفظ كلمة المرور الجديدة', 'Save new password') : ['otp','totp','enroll'].includes(mode) ? L('تأكيد الرمز', 'Verify code') : activating ? (lang === 'en' ? 'Activate and sign in' : 'تفعيل الحساب ودخول') : t('btn_login')}
              </button>}
              {mode === 'login' && !activating && security?.resetEnabled && <button type="button" className="login-link" disabled={busy} onClick={() => move('forgot')}>{L('نسيت كلمة المرور؟', 'Forgot password?')}</button>}
              {mode === 'otp' && <button type="button" className="login-link" disabled={busy || wait > 0} onClick={resend}>{wait ? L('إعادة الإرسال بعد ', 'Resend in ') + wait : L('إعادة إرسال الرمز', 'Resend code')}</button>}
              {mode === 'reset' && <button type="button" className="login-link" disabled={busy || wait > 0} onClick={() => move('forgot')}>{wait ? L('طلب رمز جديد بعد ', 'Request a new code in ') + wait : L('طلب رمز جديد', 'Request a new code')}</button>}
              {mode !== 'login' && <button type="button" className="login-link" disabled={busy} onClick={() => move('login')}>{L('العودة لتسجيل الدخول', 'Back to sign in')}</button>}
              <div className="login-err" role="alert" aria-live="assertive">{err}</div>
              {activating && <div style={{ marginTop: 8 }}><button type="button" className="login-link" onClick={() => { setSp({}, { replace: true }); setErrCode(''); }}>{lang === 'en' ? 'Back to sign in' : 'العودة إلى تسجيل الدخول'}</button></div>}
            </div>
      </form>
    </PublicLoginShell>
  );
}
