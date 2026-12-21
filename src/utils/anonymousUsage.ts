export type AiToolId = "ui-builder" | "error-explainer" | "proofloop" | "asset-organizer";
export interface AiUsageSnapshot { limit:number; used:number; remaining:number; resetAt:string|null; }
export async function getToolUsage(tool:AiToolId,idToken?:string):Promise<AiUsageSnapshot>{
  const query=new URLSearchParams({tool});
  const response=await fetch("/api/usage?"+query.toString(),{
    method:"GET",cache:"no-store",credentials:"same-origin",
    headers:idToken?{Authorization:"Bearer "+idToken}:undefined,
  });
  const data=(await response.json()) as {usage?:AiUsageSnapshot;error?:string};
  if(!response.ok||!data.usage)throw new Error(data.error||"Não foi possível consultar seus usos restantes.");
  return data.usage;
}
export function formatUsageReset(resetAt:string|null):string{
  if(!resetAt)return "A cota renova à meia-noite, no horário de Brasília.";
  const date=new Date(resetAt);
  if(Number.isNaN(date.getTime()))return "Seu limite será renovado após 24 horas.";
  const time = date.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"});
  const today = new Date().toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  const resetDay = date.toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  return resetDay === today ? "Renova hoje às "+time : "Renova em "+resetDay+" às "+time;
}
