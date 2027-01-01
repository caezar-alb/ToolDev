import {
  createUsageDeviceId, createUsageUserKeyFromDeviceId, readUsageDeviceId,
  usageDeviceCookie, readUsage, type AiUsageTool, type D1DatabaseLike,
} from "../_shared/usage";
import {
  requireAppCheckWhenEnforced,
  verifyFirebaseIdToken,
} from "../_shared/firebaseAuth";
import {
  getRateLimitClientIp, rateLimitHeaders, reserveRateLimits,
  type RateLimitDatabase,
} from "../_shared/rateLimit";

type PagesEnv = {
  FORGE_USAGE_DB?: D1DatabaseLike & RateLimitDatabase;
  APP_CHECK_ENFORCE?: string;
};
function jsonResponse(body:unknown,status=200,deviceId?:string,extraHeaders?:HeadersInit):Response{
  const headers=new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  if(deviceId)headers.append("Set-Cookie",usageDeviceCookie(deviceId));
  if(extraHeaders)new Headers(extraHeaders).forEach((value,key)=>headers.set(key,value));
  return new Response(JSON.stringify(body),{status,headers});
}
export async function onRequestGet(context:{request:Request;env:PagesEnv}):Promise<Response>{
  const {request,env}=context;const origin=request.headers.get("Origin");
  if(origin&&origin!==new URL(request.url).origin)return jsonResponse({error:"Origem não autorizada."},403);
  if(!env.FORGE_USAGE_DB)return jsonResponse({error:"O armazenamento de limites ainda não está configurado."},503);
  const tool=new URL(request.url).searchParams.get("tool");
  if(tool!=="ui-builder")return jsonResponse({error:"Ferramenta inválida."},400);

  // This endpoint is also called by anonymous visitors to read their device quota.
  // Apply an IP guard and App Check before doing Firebase lookups or reading D1.
  let ipLimit;
  try{
    ipLimit=await reserveRateLimits(env.FORGE_USAGE_DB,[{
      scope:"ip",route:"usage-read",subject:getRateLimitClientIp(request),limit:60,windowSeconds:60,
    }]);
  }catch{return jsonResponse({error:"Não foi possível aplicar a proteção contra abuso."},503);}
  if(!ipLimit.allowed)return jsonResponse(
    {error:"Muitas consultas de limite. Aguarde antes de tentar novamente.",retryAfterSeconds:ipLimit.retryAfterSeconds},
    429,undefined,rateLimitHeaders(ipLimit.retryAfterSeconds),
  );

  try{
    if(!(await requireAppCheckWhenEnforced(request,env.APP_CHECK_ENFORCE))){
      return jsonResponse({error:"Não foi possível validar a integridade desta sessão. Atualize a página e tente novamente."},403);
    }
  }catch{return jsonResponse({error:"Não foi possível validar os requisitos de segurança agora."},503);}

  let identityKey:string|null=null;let cookieToSet:string|undefined;
  if(request.headers.get("Authorization")){
    try{identityKey=await verifyFirebaseIdToken(request);}catch{return jsonResponse({error:"Não foi possível validar sua sessão Firebase agora."},503);}
    if(!identityKey)return jsonResponse({error:"Sua sessão expirou. Entre novamente."},401);
  }else{
    const existing=readUsageDeviceId(request);const deviceId=existing||createUsageDeviceId();identityKey=deviceId;
    if(!existing)cookieToSet=deviceId;
  }

  let userLimit;
  try{
    userLimit=await reserveRateLimits(env.FORGE_USAGE_DB,[{
      scope:"user",route:"usage-read",subject:identityKey,limit:120,windowSeconds:60,
    }]);
  }catch{return jsonResponse({error:"Não foi possível aplicar a proteção contra abuso."},503);}
  if(!userLimit.allowed)return jsonResponse(
    {error:"Muitas consultas de limite nesta conta ou dispositivo. Aguarde antes de tentar novamente.",retryAfterSeconds:userLimit.retryAfterSeconds},
    429,cookieToSet,rateLimitHeaders(userLimit.retryAfterSeconds),
  );

  try{
    const userKey=await createUsageUserKeyFromDeviceId(identityKey);
    const usage=await readUsage(env.FORGE_USAGE_DB,userKey,tool as AiUsageTool);
    return jsonResponse({usage},200,cookieToSet);
  }catch{return jsonResponse({error:"Não foi possível consultar seu limite de uso agora."},503);}
}
