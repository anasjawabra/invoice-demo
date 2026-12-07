import {Link} from 'react-router-dom'
import {useLang} from '../i18n.jsx'
import {useTheme} from '../theme.jsx'
import SystemIcon from './SystemIcon.jsx'
const logo='/branding/nhci-white.svg'

export default function SystemFooter({links=[],disclosure}) {
  const {t,lang}=useLang(),{theme,toggle}=useTheme()
  return <footer className="system-footer" aria-label={t('تذييل النظام','System footer')}>
    <div className="system-footer-inner">
      <div className="system-footer-grid">
        <div className="system-footer-identity"><img src={logo} alt="NHC Innovation"/><p>{t('مساعد إدارة الفواتير والتحصيل','Invoice and Collection Management Assistant')}</p><small>{disclosure}</small></div>
        {links.length>0&&<nav aria-label={t('روابط النظام','System links')}><h2>{t('روابط النظام','System links')}</h2><ul>{links.map(l=><li key={l.to}><Link to={l.to}>{l[lang]}</Link></li>)}</ul></nav>}
        <div><h2>{t('روابط مفيدة وإمكانية الوصول','Useful links & accessibility')}</h2><ul><li><a href="https://momah.gov.sa" target="_blank" rel="noreferrer">{t('موقع وزارة البلديات والإسكان','Ministry website')} <SystemIcon name="external" size={16}/><span className="sr-only">{t(' (يفتح في نافذة جديدة)',' (opens in a new window)')}</span></a></li><li><a href="https://design.dga.gov.sa/guidelines" target="_blank" rel="noreferrer">{t('كود المنصات — دليل التصميم','Platforms Code — design guidelines')} <SystemIcon name="external" size={16}/><span className="sr-only">{t(' (يفتح في نافذة جديدة)',' (opens in a new window)')}</span></a></li></ul><button type="button" className="system-footer-control" onClick={toggle}><SystemIcon name={theme==='dark'?'sun':'moon'} size={20}/>{theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')}</button></div>
      </div>
      <div className="system-footer-bottom"><span>NHC Innovation · {new Date().getFullYear()}</span><button type="button" onClick={()=>{window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});document.getElementById('main-content')?.focus({preventScroll:true})}}>{t('العودة إلى أعلى الصفحة','Back to top')} <SystemIcon name="up" size={16}/></button></div>
    </div>
  </footer>
}
