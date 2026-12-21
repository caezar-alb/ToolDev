import {
  createUsageDeviceId, createUsageUserKeyFromDeviceId, readUsageDeviceId,
  usageDeviceCookie, readUsage, readLoggedUsage, type AiUsageTool, type D1DatabaseLike,
} from "../_shared/usage";
import { verifyFirebaseIdToken } from "../_shared/firebaseAuth";

type PagesEnv = { FORGE_USAGE_DB?: D1DatabaseLike };
function jsonResponse(body:unknown,status=200,deviceId?:string):Response{
  const headers=new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  if(deviceId)headers.append("Set-Cookie",usageDeviceCookie(deviceId));
  return new Response(JSON.stringify(body),{status,headers});
}
export async function onRequestGet(context:{request:Request;env:PagesEnv}):Promise<Response>{
  const {request,env}=context;const origin=request.headers.get("Origin");
  if(origin&&origin!==new URL(request.url).origin)return jsonResponse({error:"Origem não autorizada."},403);
  if(!env.FORGE_USAGE_DB)return jsonResponse({error:"O armazenamento de limites ainda não está configurado."},503);
  const tool=new URL(request.url).searchParams.get("tool");
  if(tool!=="ui-builder"&&tool!=="error-explainer"&&tool!=="proofloop"&&tool!=="background-removal"&&tool!=="asset-organizer")return jsonResponse({error:"Ferramenta inválida."},400);

  let identityKey:string|null=null;let cookieToSet:string|undefined;
  const meteredAiTool = tool==="ui-builder"||tool==="error-explainer"||tool==="proofloop";
  if(meteredAiTool || request.headers.get("Authorization")){
    try{identityKey=await verifyFirebaseIdToken(request);}catch{return jsonResponse({error:"Não foi possível validar sua sessão Firebase agora."},503);}
    if(!identityKey)return jsonResponse({error:"Sua sessão expirou. Entre novamente."},401);
  }else{
    const existing=readUsageDeviceId(request);const deviceId=existing||createUsageDeviceId();identityKey=deviceId;
    if(!existing)cookieToSet=deviceId;
  }
  try{
    if(meteredAiTool){
      const usage=await readLoggedUsage(env.FORGE_USAGE_DB,identityKey!,tool as AiUsageTool);
      return jsonResponse({usage});
    }
    const userKey=await createUsageUserKeyFromDeviceId(identityKey!);
    const usage=await readUsage(env.FORGE_USAGE_DB,userKey,tool as AiUsageTool);
    return jsonResponse({usage},200,cookieToSet);
  }catch{return jsonResponse({error:"Não foi possível consultar seu limite de uso agora."},503);}
}
