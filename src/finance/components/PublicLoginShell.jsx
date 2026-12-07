import { useLang } from '../i18n';
import { useTheme } from '../theme';
import BrandMark from '../../components/BrandMark';
import SystemIcon from './SystemIcon';
import background from '../assets/login-bg.png';

// Public shell from Finance's AccountLogin. IIM owns the supplied form and
// authentication state; only the identity and content slot are adapted here.
export default function PublicLoginShell({ children }) {
  const { t, lang, setLang } = useLang();
  const { theme, toggle } = useTheme();
  return <div className="public-system-shell">
    <header className="system-header">
      <div className="system-header-inner">
        <a href="#login-content" className="system-brand" onClick={e => { e.preventDefault(); document.getElementById('login-content')?.focus(); }}>
          <BrandMark className="system-brand-logo" />
          <span className="system-brand-title">{t('إدارة الفواتير والتحصيل', 'IntelliBill')}</span>
        </a>
        <button type="button" className="system-action public-language" translate="no" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button>
        <button type="button" className="system-action" onClick={toggle} aria-label={theme === 'dark' ? t('الوضع النهاري', 'Light mode') : t('الوضع الليلي', 'Dark mode')}><SystemIcon name={theme === 'dark' ? 'sun' : 'moon'} size={20} /></button>
      </div>
    </header>
    <main id="login-content" tabIndex={-1} className="login" style={{ backgroundImage: `url(${background})` }}>
      <div className="login-overlay" />
      <div className="login-content">
        <div className="login-hero">
          <img className="login-logo" src="/branding/nhci-white.svg" alt="NHC Innovation" />
          <h1>{t('إدارة الفواتير والتحصيل', 'Invoice & collection management')}</h1>
        </div>
        {children}
      </div>
    </main>
    <footer className="system-footer public-system-footer">
      <div className="system-footer-inner"><div className="system-footer-bottom">
        <span>NHC Innovation · {new Date().getFullYear()}</span>
        <a href="https://momah.gov.sa" target="_blank" rel="noreferrer">{t('موقع الوزارة (يفتح في نافذة جديدة)', 'Ministry website (opens in a new window)')}</a>
      </div></div>
    </footer>
  </div>;
}
