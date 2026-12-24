import {useEffect,useRef,useState} from 'react'
import {Link,NavLink,useLocation} from 'react-router-dom'
import {UserMenu} from '../../components/header/UserMenu.jsx'
import BrandMark from '../../components/BrandMark.jsx'
import {useAccess} from '../../context/AuthContext.jsx'
import {useLang} from '../i18n.jsx'
import {useTheme} from '../theme.jsx'

import SystemIcon from './SystemIcon.jsx'


export default function SystemHeader({links,children}) {
  const {lang,setLang,t}=useLang(),{theme,toggle}=useTheme()
  const {pathname}=useLocation()
  const [menuOpen,setMenuOpen]=useState(false)
  const menuButton=useRef(null)
  const {can}=useAccess()
  const home=can('smart_reports')?'/assistant':'/'
  useEffect(()=>{setMenuOpen(false)},[pathname])
  useEffect(()=>{
    const desktop=window.matchMedia('(min-width:701px)')
    const closeOnDesktop=()=>{if(desktop.matches)setMenuOpen(false)}
    desktop.addEventListener('change',closeOnDesktop)
    return()=>desktop.removeEventListener('change',closeOnDesktop)
  },[])
  function escape(e){if(e.key==='Escape'&&menuOpen){setMenuOpen(false);menuButton.current?.focus()}}
  return <header className="system-header" onKeyDown={escape}>
    <a className="portal-skip" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById('main-content')?.focus()}}>{t('انتقل إلى المحتوى','Skip to content')}</a>
    <div className="system-header-inner">
      <NavLink to={home} className="system-brand" aria-label={t("مساعد إدارة الفواتير والتحصيل","Invoice and Collection Management Assistant")}>
        <BrandMark className="system-brand-logo"/>
        <span className="system-brand-title">{t("مساعد إدارة الفواتير والتحصيل","Invoice and Collection Management Assistant")}</span>
      </NavLink>
      <nav id="system-navigation" className={'system-navigation'+(menuOpen?' is-open':'')} aria-label={t('التنقل الرئيسي','Primary navigation')}>
        {links.map(link=>{const active=link.active ?? (pathname===link.to||(!link.end&&pathname.startsWith(link.to+'/')));return <Link key={link.to} to={link.to} onClick={()=>setMenuOpen(false)} aria-current={active?'page':undefined} className={active?'is-active':''}>
          <SystemIcon name={link.icon}/><span>{link[lang]}</span>{link.count>0&&<b className="system-nav-count">{link.count}</b>}
        </Link>})}
      </nav>
      <div className="system-header-actions">
        {children}
        <button className="system-action" type="button" onClick={()=>setLang(lang==='ar'?'en':'ar')} aria-label={t('التبديل إلى الإنجليزية','Switch to Arabic')}><SystemIcon name="language" size={20}/><span lang={lang==='ar'?'en':'ar'} translate="no">{lang==='ar'?'English':'العربية'}</span></button>
        <button className="system-action system-icon-button" type="button" onClick={toggle} title={theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')} aria-label={theme==='dark'?t('الوضع النهاري','Light mode'):t('الوضع الليلي','Dark mode')}><SystemIcon name={theme==='dark'?'sun':'moon'} size={20}/></button>
        <div className="system-account"><UserMenu/></div>
        <button ref={menuButton} className="system-action system-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="system-navigation" onClick={()=>setMenuOpen(!menuOpen)} aria-label={t('قائمة التنقل','Navigation menu')}><SystemIcon name={menuOpen?'close':'menu'}/></button>
      </div>
    </div>
  </header>
}
