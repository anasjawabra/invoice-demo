import {randomBytes,createHmac,createHash,timingSafeEqual} from 'node:crypto'
import {documentMap} from '../identity/shared-store.js'
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function base32(bytes){let bits=0,value=0,result='';for(const b of bytes){value=(value<<8)|b;bits+=8;while(bits>=5){result+=alphabet[(value>>>(bits-5))&31];bits-=5}}if(bits)result+=alphabet[(value<<(5-bits))&31];return result}
function decode(secret){let bits=0,value=0,out=[];for(const c of secret){const n=alphabet.indexOf(c);if(n<0)throw Error('invalid-totp-secret');value=(value<<5)|n;bits+=5;if(bits>=8){out.push((value>>>(bits-8))&255);bits-=8}}return Buffer.from(out)}
export function totp(secret,time=Date.now(),digits=6){const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(time/30000)));const h=createHmac('sha1',decode(secret)).update(counter).digest(),offset=h.at(-1)&15;return String((h.readUInt32BE(offset)&0x7fffffff)%10**digits).padStart(digits,'0')}
export function validTotp(secret,code,now=Date.now(),last=-1){if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;const current=Math.floor(now/30000);for(const offset of [0,-1,1]){const counter=current+offset;if(counter<=last||counter<0)continue;const candidate=totp(secret,counter*30000);if(timingSafeEqual(Buffer.from(candidate),Buffer.from(code)))return counter}return null}
const hash=code=>createHash('sha256').update(code).digest('hex')
const stamp=user=>hash(JSON.stringify([user.credential,user.mfa||null,user.tokenVersion,user.verificationVersion||0]))
export function createTotpSecurity({seal,unseal,now=Date.now,runtimeState}){
 const pending=runtimeState?documentMap(runtimeState,'totpChallenges'):new Map()
 function challenge(user,purpose,session){for(const [id,c]of pending)if(c.until<=now()||c.userId===user.id&&c.purpose===purpose)pending.delete(id);if(pending.size>=1000)throw Error('try-later');const id=randomBytes(32).toString('base64url'),secret=purpose.startsWith('enroll')?base32(randomBytes(20)):null;pending.set(id,{userId:user.id,purpose,session,stamp:stamp(user),secret,until:now()+5*60000,attempts:0});return {challengeId:id,expiresAt:now()+5*60000,...(secret?{secret,uri:`otpauth://totp/${encodeURIComponent('IIM:'+(user.email||user.username))}?secret=${secret}&issuer=IIM&algorithm=SHA1&digits=6&period=30`}:{})}}
 async function consume(id,code,user,purpose,session){const c=pending.get(id);if(!c||c.until<=now()||c.userId!==user.id||c.purpose!==purpose||c.stamp!==stamp(user)||c.session!==session){pending.delete(id);throw Error('invalid-code')}
  c.attempts++;if(c.attempts>5){pending.delete(id);throw Error('invalid-code')}
  const secret=c.secret||await unseal(user.mfa.secret),counter=validTotp(secret,code,now(),user.mfa?.lastCounter??-1)
  const recovery=purpose==='login'&&typeof code==='string'&&user.mfa?.recovery?.includes(hash(code))
  if(counter===null&&!recovery){if(c.attempts>=5)pending.delete(id);throw Error('invalid-code')}
  pending.delete(id)
  if(purpose.startsWith('enroll')){const codes=Array.from({length:8},()=>randomBytes(12).toString('hex'));user.mfa={secret:await seal(secret),lastCounter:counter,recovery:codes.map(hash)};return codes}
  if(recovery)user.mfa.recovery=user.mfa.recovery.filter(x=>x!==hash(code));else user.mfa.lastCounter=counter
  return null
 }
 async function stepUp(user,code){if(!user.mfa?.secret)throw Error('totp-not-enrolled');if(typeof code==='string'&&user.mfa.recovery?.includes(hash(code))){user.mfa.recovery=user.mfa.recovery.filter(x=>x!==hash(code));return}const counter=validTotp(await unseal(user.mfa.secret),code,now(),user.mfa.lastCounter??-1);if(counter===null)throw Error('invalid-code');user.mfa.lastCounter=counter}
 return {challenge,consume,stepUp,userId:id=>pending.get(id)?.userId}
}
