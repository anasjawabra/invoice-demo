import {readFile,writeFile,mkdir,unlink,rename} from 'node:fs/promises'
import {dirname} from 'node:path'
import {randomBytes} from 'node:crypto'
import {execFile} from 'node:child_process'

function dpapi(bytes,protect){return new Promise((resolve,reject)=>{
 const method=protect?'Protect':'Unprotect'
 const script=`Add-Type -AssemblyName System.Security; $inputBytes=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $outputBytes=[System.Security.Cryptography.ProtectedData]::${method}($inputBytes,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Write([Convert]::ToBase64String($outputBytes))`
 const child=execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:15000,maxBuffer:4096},(error,stdout)=>error?reject(Error('secret-key-protection-unavailable')):resolve(Buffer.from(stdout.trim(),'base64')))
 child.stdin.end(bytes.toString('base64'))
})}
export async function loadSecretKey(base,{platform=process.platform}={}){
 await mkdir(dirname(base),{recursive:true,mode:0o700})
 if(platform==='win32'){
  const protectedFile=base+'.dpapi'
  try{const key=await dpapi(await readFile(protectedFile),false);if(key.length!==32)throw Error('invalid-secret-key');return key}catch(e){if(e.code!=='ENOENT')throw e}
  let key;try{key=await readFile(base)}catch(e){if(e.code!=='ENOENT')throw e;key=randomBytes(32)}
  if(key.length!==32)throw Error('invalid-secret-key')
  try{await writeFile(protectedFile,await dpapi(key,true),{flag:'wx',mode:0o600})}catch(e){if(e.code==='EEXIST')return loadSecretKey(base,{platform});throw e}
  // Verify recovery before retiring the former plaintext master key.
  if(!(await dpapi(await readFile(protectedFile),false)).equals(key))throw Error('secret-key-verification-failed')
  await unlink(base).catch(e=>{if(e.code!=='ENOENT')throw e})
  return key
 }
 try{const key=await readFile(base);if(key.length!==32)throw Error('invalid-secret-key');return key}catch(e){if(e.code!=='ENOENT')throw e}
 const key=randomBytes(32)
 try{await writeFile(base,key,{flag:'wx',mode:0o600});return key}catch(e){if(e.code==='EEXIST')return loadSecretKey(base,{platform});throw e}
}

// Used only inside an explicitly restored, isolated directory. Never change live keys.
export async function protectRestoredKey(base,key){
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error('invalid-secret-key')
 await mkdir(dirname(base),{recursive:true,mode:0o700})
 if(process.platform==='win32'){const sealed=await dpapi(key,true);if(!(await dpapi(sealed,false)).equals(key))throw Error('secret-key-verification-failed');await writeFile(base+'.dpapi.recovered',sealed,{flag:'wx',mode:0o600});await rename(base+'.dpapi.recovered',base+'.dpapi');await unlink(base).catch(e=>{if(e.code!=='ENOENT')throw e})}
 else await writeFile(base,key,{mode:0o600})
}
