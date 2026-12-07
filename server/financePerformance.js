import { financeContext, financeFilterSupported, normalizeFinancePerformance, FINANCE_SCHEMA_VERSION } from '../src/data/financePerformanceContract.js';

// Optional server-to-server reader; configuration and its service token never enter
// the browser bundle. The caller has already intersected the requested geography
// with the authenticated dashboard permission. No user identity is sent to FBC.
export async function readFinancePerformance({scope,access,today}, {env=process.env,fetcher=fetch}={}) {
  const empty=(status,reason)=>({status,reason,metrics:{budgetCoverage:null,expenseCoverage:null}});
  if(!financeFilterSupported(scope)) return empty('unavailable','unsupported_filter');
  const context=financeContext(scope,access,today);
  if(!context) return empty('unavailable','unsupported_period');
  if(!access?.all&&!access?.grants?.length&&!access?.nonMunicipal) return empty('unavailable','empty_scope');
  if(!env.FBC_PERFORMANCE_URL) return empty('not_configured','awaiting_connection');
  let url;
  try {url=new URL(env.FBC_PERFORMANCE_URL);} catch {return empty('unavailable','configuration_error');}
  if(url.username||url.password||!(url.protocol==='https:'||(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))) return empty('unavailable','configuration_error');
  try {
    const response=await fetcher(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json',...(env.FBC_PERFORMANCE_TOKEN?{Authorization:`Bearer ${env.FBC_PERFORMANCE_TOKEN}`}:{})},body:JSON.stringify({schemaVersion:FINANCE_SCHEMA_VERSION,context,geography:access})});
    if(!response.ok) return empty('unavailable','upstream_error');
    return normalizeFinancePerformance(await response.json(),context);
  } catch {return empty('unavailable','connection_failed');}
}
