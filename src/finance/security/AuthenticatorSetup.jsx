import {useState} from 'react'
import {accessRequest,useAuth} from './adapter.jsx'
import {useLang} from './adapter.jsx'

export default function AuthenticatorSetup({onChanged,required}){
 const auth=useAuth(),{t}=useLang()
 const [password,setPassword]=useState(''),[enrollment,setEnrollment]=useState(null),[code,setCode]=useState(''),[recovery,setRecovery]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function enroll(){setBusy(true);setError('');try{setEnrollment(await accessRequest('totp/enroll',{currentPassword:password}));setPassword('')}catch{setError(t('تعذر بدء الإعداد. تحقق من كلمة المرور الحالية.','Could not start setup. Check your current password.'))}finally{setBusy(false)}}
 async function remove(){setBusy(true);setError('');try{await accessRequest('totp/unenroll',{currentPassword:password,code});setPassword('');setCode('');setRecovery([]);await auth.refresh();await onChanged()}catch{setError(t('تعذر فك الربط. أوقف إلزام المصادقة أولا، ثم تحقق من كلمة المرور والرمز.','Unable to unlink the authenticator app. First disable mandatory verification, then check your password and code.'))}finally{setBusy(false)}}
 async function confirm(){setBusy(true);setError('');try{const result=await accessRequest('totp/enroll/confirm',{challengeId:enrollment.challengeId,code});setRecovery(result.recoveryCodes);setEnrollment(null);setCode('');await auth.refresh();await onChanged()}catch{setError(t('الرمز غير صحيح أو انتهت صلاحية الإعداد. حاول برمز جديد أو ابدأ الإعداد مجددا.','The code is invalid or setup has expired. Try a new code or start setup again.'))}finally{setBusy(false)}}
 return <section className="card"><h2>{t('تطبيق المصادقة لحساب المدير','Administrator authenticator app')}</h2>
 <p>{t('يمكنك تجهيز التطبيق الآن. إلزام التحقق عند الدخول يبقى متوقفا حتى تفعله وتحفظ إعدادات الأمان.','You can set up the app now. Verification will become mandatory only after you enable it and save your security settings.')}</p>
 {auth.user.totpEnrolled?<p role="status">{t('تطبيق المصادقة مرتبط بحسابك.','An authenticator app is linked to your account.')}</p>:<>
 {!enrollment?<><label>{t('كلمة المرور الحالية لبدء الربط','Current password to begin setup')}<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button type="button" disabled={busy||!password} onClick={enroll}>{t('ربط تطبيق المصادقة','Link authenticator app')}</button></>:<>
 <p>{t('أضف حسابا يدويا في تطبيق المصادقة باستخدام المفتاح التالي، بنوع «يعتمد على الوقت». المفتاح سري ولا يشارك.','Use this secret key to add a time-based account manually in your authenticator app. Keep the key private.')}</p>
 <code dir="ltr" style={{display:'block',overflowWrap:'anywhere',userSelect:'all'}}>{enrollment.secret}</code>
 <label>{t('رمز التطبيق (6 أرقام)','6-digit authenticator code')}<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
 <button type="button" disabled={busy||code.length!==6} onClick={confirm}>{t('تأكيد ربط التطبيق','Confirm app setup')}</button><button type="button" disabled={busy} onClick={()=>{setEnrollment(null);setCode('')}}>{t('إلغاء الإعداد','Cancel setup')}</button>
 </>}</>}
 {recovery.length>0&&<div role="status"><strong>{t('احفظ رموز الاسترداد في مكان آمن. لن تظهر مرة أخرى، ويمكنك استخدام كل رمز مرة واحدة فقط.','Save these recovery codes securely. Each works once and they will not be shown again.')}</strong><pre dir="ltr" style={{userSelect:'all'}}>{recovery.join('\n')}</pre><button type="button" onClick={()=>setRecovery([])}>{t('حفظتها — إخفاء الرموز','I’ve saved my codes. Hide them')}</button></div>}
 {auth.user.totpEnrolled&&!required&&<details><summary>{t('استبدال التطبيق أو فك ربطه','Replace or unlink authenticator')}</summary><label>{t('كلمة المرور الحالية لفك الربط','Current password to unlink')}<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>{t('رمز جديد من التطبيق أو رمز استرداد','New authenticator code or recovery code')}<input maxLength={24} autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.trim())}/></label><button type="button" disabled={busy||!password||!code} onClick={remove}>{t('فك ربط التطبيق','Unlink authenticator')}</button></details>}
 {error&&<p role="alert">{error}</p>}
 </section>
}
