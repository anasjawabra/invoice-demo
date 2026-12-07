import {randomBytes,randomInt,createHash,timingSafeEqual,createCipheriv,createDecipheriv} from 'node:crypto'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {dirname} from 'node:path'
import nodemailer from 'nodemailer'
import {loadSecretKey} from './secret-key.js'
import {documentMap} from '../identity/shared-store.js'

export const SECURITY_DEFAULTS={otpEnabled:false,adminTotpRequired:false,resetEnabled:false,captchaEnabled:false,sessionMinutes:480,idleMinutes:15,browserSession:true,otpMinutes:5,otpAttempts:5,resendSeconds:60,smtpHost:'',smtpPort:587,smtpSecure:false,smtpUser:'',smtpFrom:'',captchaSiteKey:''}
// Finance release 07e82b0: positive whole minutes, with no product-level ceiling.
const validDuration=n=>Number.isSafeInteger(n)&&n>=1&&Number.isSafeInteger(n*60000)&&n*60000<Number.MAX_SAFE_INTEGER-Date.now()
export const securityOf=d=>{const s={...SECURITY_DEFAULTS,...d.security};return {...s,sessionMinutes:validDuration(s.sessionMinutes)?s.sessionMinutes:SECURITY_DEFAULTS.sessionMinutes,idleMinutes:validDuration(s.idleMinutes)?s.idleMinutes:SECURITY_DEFAULTS.idleMinutes}}
export function publicSecurity(d){const s=securityOf(d);return {otpEnabled:s.otpEnabled,resetEnabled:s.resetEnabled,captchaEnabled:s.captchaEnabled,captchaSiteKey:s.captchaEnabled?s.captchaSiteKey:'',sessionMinutes:s.sessionMinutes,idleMinutes:s.idleMinutes,browserSession:s.browserSession}}
export function safeSecurity(d){const {smtpPasswordEncrypted,captchaSecretEncrypted,...s}=securityOf(d);return {...s,smtpPasswordSet:!!smtpPasswordEncrypted,captchaSecretSet:!!captchaSecretEncrypted}}
const digest=value=>createHash('sha256').update(value).digest()
const credentialStamp=u=>createHash('sha256').update(JSON.stringify([u.credential,(u.email||'').trim().toLowerCase(),u.verificationVersion||0,u.tokenVersion])).digest('hex')
export function createLoginSecurity(file,{now=Date.now,deliver,validateCaptcha,encryptionKey,runtimeState}={}){
 const map=name=>runtimeState?documentMap(runtimeState,name):new Map()
 const challenges=map('emailChallenges'),cooldowns=map('emailCooldowns'),rates=map('rates')
 const keyFile=file ? file+'.key' : null
 const memoryKey=encryptionKey||(!file?randomBytes(32):null)
 let keyPromise
 function key(){
  if(!keyPromise)keyPromise=(memoryKey?Promise.resolve(memoryKey):loadSecretKey(keyFile)).catch(e=>{keyPromise=null;throw e})
  return keyPromise
 }
 async function seal(value){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',await key(),iv);const payload=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),payload]).toString('base64')}
 async function unseal(value){const b=Buffer.from(value,'base64'),decipher=createDecipheriv('aes-256-gcm',await key(),b.subarray(0,12));decipher.setAuthTag(b.subarray(12,28));return Buffer.concat([decipher.update(b.subarray(28)),decipher.final()]).toString('utf8')}
 async function settings(current,input){
  const next={...securityOf(current)}
  if(input.adminTotpRequired!==undefined){if(typeof input.adminTotpRequired!=='boolean')throw Error('invalid-security-settings');next.adminTotpRequired=input.adminTotpRequired}
  for(const field of ['otpEnabled','resetEnabled','captchaEnabled','browserSession','smtpSecure']){if(typeof input[field]!=='boolean')throw Error('invalid-security-settings');next[field]=input[field]}
  for(const [field,min,max]of [['otpMinutes',1,10],['otpAttempts',3,10],['resendSeconds',30,300],['smtpPort',1,65535]]){const n=Number(input[field]);if(!Number.isInteger(n)||n<min||n>max)throw Error('invalid-security-settings');next[field]=n}
  for(const field of ['sessionMinutes','idleMinutes']){const n=Number(input[field]);if(!validDuration(n))throw Error('invalid-session-duration');next[field]=n}
  for(const field of ['smtpHost','smtpUser','smtpFrom','captchaSiteKey']){if(typeof input[field]!=='string'||input[field].length>300||/[\r\n]/.test(input[field]))throw Error('invalid-security-settings');next[field]=input[field].trim()}
  if(input.smtpPassword){if(typeof input.smtpPassword!=='string'||input.smtpPassword.length>1000)throw Error('invalid-security-settings');next.smtpPasswordEncrypted=await seal(input.smtpPassword)}
  if(input.captchaSecret){if(typeof input.captchaSecret!=='string'||input.captchaSecret.length>1000)throw Error('invalid-security-settings');next.captchaSecretEncrypted=await seal(input.captchaSecret)}
  if(next.otpEnabled&&current.users.some(u=>u.status==='active'&&!/^\S+@\S+\.\S+$/.test(u.email||'')))throw Error('user-email-required')
  if(next.otpEnabled||next.resetEnabled){if(!next.smtpHost||!/^\S+@\S+\.\S+$/.test(next.smtpFrom)||!next.smtpUser||!next.smtpPasswordEncrypted)throw Error('mail-not-configured')}
  if(next.captchaEnabled&&(!next.captchaSiteKey||!next.captchaSecretEncrypted))throw Error('captcha-not-configured')
  // Published test keys must never become a permanent login bypass.
  if(next.captchaEnabled&&/^[123]x0{10,}/.test(next.captchaSiteKey))throw Error('captcha-test-key')
  return next
 }
 async function transport(s){return nodemailer.createTransport({host:s.smtpHost,port:s.smtpPort,secure:s.smtpSecure,requireTLS:!s.smtpSecure,auth:{user:s.smtpUser,pass:await unseal(s.smtpPasswordEncrypted)},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true})}
 async function verifyMail(s){if(!s.smtpHost||!s.smtpPasswordEncrypted)throw Error('mail-not-configured');try{if(!deliver)await(await transport(s)).verify()}catch{throw Error('mail-connection-failed')}}
 async function captcha(req,s,token){
  if(!s.captchaEnabled)return
  if(typeof token!=='string'||!token||token.length>2048)throw Error('captcha-required')
  const expectedHost=new URL('http://'+req.headers.host).hostname
  try{
   const result=validateCaptcha?await validateCaptcha(token):await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret:await unseal(s.captchaSecretEncrypted),response:token}),signal:AbortSignal.timeout(10000)}).then(r=>r.json())
   if(!result.success||result.hostname!==expectedHost||result.action!=='login-security')throw Error()
  }catch{throw Error('captcha-failed')}
 }
 function rate(key,limit=10,window=15*60000){
  const recent=(rates.get(key)||[]).filter(t=>t>now()-window)
  for(const [k,t]of rates)if(!t.some(x=>x>now()-window))rates.delete(k)
  if(recent.length>=limit)throw Object.assign(Error('try-later'),{retryAfter:Math.max(1,Math.ceil((recent[0]+window-now())/1000))})
  if(!rates.has(key)&&rates.size>=4096)rates.delete(rates.keys().next().value)
  rates.set(key,[...recent,now()])
 }
 async function begin(user,purpose,d){
  const s=securityOf(d),cooldownKey=purpose+':'+user.email
  if((cooldowns.get(cooldownKey)||0)>now())throw Error('resend-too-soon')
  for(const [id,c]of challenges)if(c.expiresAt<now()||c.userId===user.id&&c.purpose===purpose)challenges.delete(id)
  const challengeId=randomBytes(32).toString('hex'),code=String(randomInt(0,1000000)).padStart(6,'0')
   const challenge={userId:user.id,purpose,stamp:credentialStamp(user),digest:digest(code).toString('hex'),expiresAt:now()+s.otpMinutes*60000,attempts:0,limit:s.otpAttempts,revision:d.securityRevision||0}
  cooldowns.set(cooldownKey,now()+s.resendSeconds*1000)
  try{
   const message={from:s.smtpFrom,to:user.email,subject:purpose==='reset'?'استعادة كلمة المرور — IIM':'رمز التحقق للدخول — IIM',text:'رمز التحقق الخاص بك: '+code+'\nينتهي خلال '+s.otpMinutes+' دقائق. لا تشاركه مع أحد.\nYour verification code: '+code+'\nExpires in '+s.otpMinutes+' minutes. Do not share it.'}
   if(deliver)await deliver({...message,code,purpose});else await(await transport(s)).sendMail(message)
  }catch{throw Error('mail-delivery-failed')}
  challenges.set(challengeId,challenge)
  return {challengeId,expiresAt:challenge.expiresAt,resendAfter:s.resendSeconds}
 }
 function consume(id,code,purpose,d){
  const c=challenges.get(id),user=c&&d.users.find(u=>u.id===c.userId&&u.status==='active')
  if(!c||c.purpose!==purpose||c.expiresAt<=now()||!user||c.stamp!==credentialStamp(user)||c.revision!==(d.securityRevision||0)){challenges.delete(id);throw Error('invalid-code')}
  c.attempts++
   if(typeof code!=='string'||!/^\d{6}$/.test(code)||!timingSafeEqual(Buffer.from(c.digest,'hex'),digest(code))){if(c.attempts>=c.limit)challenges.delete(id);throw Error('invalid-code')}
  challenges.delete(id);return user
 }
 function invalidate(userId){for(const [id,c]of challenges)if(c.userId===userId)challenges.delete(id)}
 async function resend(id,d){const c=challenges.get(id),user=c&&d.users.find(u=>u.id===c.userId&&u.status==='active');if(!c||c.expiresAt<=now()||c.purpose!=='login'||!user||c.stamp!==credentialStamp(user)||c.revision!==(d.securityRevision||0)){challenges.delete(id);throw Error('invalid-code')}return begin(user,'login',d)}
 return {settings,verifyMail,captcha,rate,clearRate:key=>rates.delete(key),begin,consume,invalidate,resend,seal,unseal}
}
