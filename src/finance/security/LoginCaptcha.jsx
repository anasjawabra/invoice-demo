import {useEffect,useRef,useState} from 'react'
import {useLang} from './adapter.jsx'
let loading
function load(){
 if(window.turnstile)return Promise.resolve(window.turnstile)
 if(!loading)loading=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.onload=()=>resolve(window.turnstile);script.onerror=()=>{script.remove();loading=null;reject(Error())};document.head.appendChild(script)})
 return loading
}
export default function LoginCaptcha({siteKey,onToken,resetKey}){
 const ref=useRef(null),{t,lang}=useLang(),[error,setError]=useState(false)
 useEffect(()=>{let cancelled=false,id;setError(false);onToken('');load().then(api=>{if(cancelled)return;id=api.render(ref.current,{sitekey:siteKey,action:'login-security',language:lang,callback:onToken,'expired-callback':()=>onToken(''),'error-callback':()=>{onToken('');setError(true)}})}).catch(()=>setError(true));return()=>{cancelled=true;if(id!==undefined)window.turnstile?.remove(id)}},[siteKey,resetKey,lang,onToken])
 return <div className="login-captcha"><div ref={ref}/>{error&&<p role="alert">{t('تعذر تحميل التحقق. أعد المحاولة أو تحقق من الاتصال.','Verification could not load. Retry or check your connection.')}</p>}</div>
}
