type Provider = 'openai' | 'grok' | 'groq' | 'gemini' | 'claude';
type Message = { role: string; content: unknown };
type Statement = { bind(...values: Array<string | number | null>): Statement; first<T = Record<string, unknown>>(): Promise<T | null> };
type Database = { prepare(sql: string): Statement };
type AIEnv = { FORGE_USAGE_DB?: Database; GROQ_API_KEY?: string; USER_AI_KEYS_ENCRYPTION_KEY?: string };
type StoredKey = { provider: Provider; model: string; encrypted_key: string; iv: string };

const FALLBACK_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODELS: Record<Provider, string> = {
  openai: 'gpt-4.1-mini',
  grok: 'grok-4.7',
  groq: 'qwen/qwen3.8-27b',
  gemini: 'gemini-2.5-flash',
  claude: 'claude-sonnet-4-5',
};

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
function encodeBase64(value: Uint8Array): string {
  let binary = '';
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function encryptionKey(env: AIEnv): Promise<CryptoKey> {
  const raw = (env.USER_AI_KEYS_ENCRYPTION_KEY || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(raw)) throw new Error('A proteção de chaves pessoais ainda não foi configurada no servidor.');
  const bytes = new Uint8Array(32);
  for (let index = 0; index < 32; index += 1) bytes[index] = Number.parseInt(raw.slice(index * 2, index * 2 + 2), 16);
  return crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
async function readStoredKey(
  uid: string,
  env: AIEnv,
  strict = false
): Promise<{ provider: Provider; model: string; apiKey: string } | null> {
  if (!env.FORGE_USAGE_DB) return null;
  let row: StoredKey | null;
  try {
    row = await env.FORGE_USAGE_DB.prepare('SELECT provider, model, encrypted_key, iv FROM user_ai_keys WHERE user_id = ?').bind(uid).first<StoredKey>();
  } catch (error) {
    if (strict) throw error;
    return null;
  }
  if (!row || typeof row.provider !== 'string' || typeof row.model !== 'string' || typeof row.encrypted_key !== 'string' || typeof row.iv !== 'string') return null;
  if (!['openai', 'grok', 'groq', 'gemini', 'claude'].includes(row.provider)) return null;
  const key = await encryptionKey(env);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodeBase64(row.iv), additionalData: new TextEncoder().encode(uid) }, key, decodeBase64(row.encrypted_key));
  return { provider: row.provider, model: row.model || DEFAULT_MODELS[row.provider], apiKey: new TextDecoder().decode(plain) };
}

export async function getUserGroqApiKey(uid: string, env: AIEnv): Promise<string | null> {
  const stored = await readStoredKey(uid, env, true);
  return stored?.provider === 'groq' ? stored.apiKey : null;
}

export async function getStoredUserAIProvider(uid: string, env: AIEnv): Promise<Provider | null> {
  if (!env.FORGE_USAGE_DB) return null;
  try {
    const row = await env.FORGE_USAGE_DB
      .prepare('SELECT provider FROM user_ai_keys WHERE user_id = ?')
      .bind(uid)
      .first<{ provider: Provider }>();
    return row && ['openai', 'grok', 'groq', 'gemini', 'claude'].includes(row.provider)
      ? row.provider
      : null;
  } catch {
    // The normal AI resolver falls back to the platform key when no usable
    // personal key can be read; callers therefore apply the shared-key cap.
    return null;
  }
}

function openAIContentToParts(content: unknown): { text?: string; inlineData?: { mimeType: string; data: string } }[] {
  if (typeof content === 'string') return [{ text: content }];
  if (!Array.isArray(content)) return [{ text: String(content ?? '') }];
  const parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] = [];
  for (const item of content) {
    if (!item || typeof item !== 'object') continue;
    const part = item as Record<string, any>;
    if (typeof part.text === 'string') parts.push({ text: part.text });
    const url = part.image_url?.url;
    if (typeof url === 'string') {
      const match = url.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (match) parts.push({ inlineData: { mimeType: match[1].toLowerCase(), data: match[2] } });
    }
  }
  return parts.length ? parts : [{ text: '' }];
}
function toGeminiMessages(messages: Message[]): { systemInstruction?: unknown; contents: unknown[] } {
  const system = messages.filter((m) => m.role === 'system').flatMap((m) => openAIContentToParts(m.content));
  const contents = messages.filter((m) => m.role !== 'system').map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: openAIContentToParts(m.content),
  }));
  return { systemInstruction: system.length ? { parts: system } : undefined, contents };
}
function toClaudeMessages(messages: Message[]): { system?: string; messages: unknown[] } {
  const system = messages.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n\n');
  const converted = messages.filter((m) => m.role !== 'system').map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: Array.isArray(m.content) ? m.content.map((item: any) => {
      if (item?.type === 'text') return { type: 'text', text: String(item.text || '') };
      const url = item?.image_url?.url;
      const match = typeof url === 'string' ? url.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i) : null;
      return match ? { type: 'image', source: { type: 'base64', media_type: match[1].toLowerCase(), data: match[2] } } : { type: 'text', text: '' };
    }) : [{ type: 'text', text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }],
  }));
  return { system, messages: converted };
}
function normalizedResponse(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function providerError(response: Response, provider: string): Response {
  return new Response(JSON.stringify({ error: { message: provider + ' retornou HTTP ' + response.status } }), { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

export async function callAI(
  uid: string,
  env: AIEnv,
  messages: Message[],
  requestBody: Record<string, any>,
  fallbackModel: string,
): Promise<Response> {
  const stored = await readStoredKey(uid, env);
  if (!stored) {
    if (!env.GROQ_API_KEY?.trim()) return new Response(JSON.stringify({ error: { message: 'A IA padrão da TemperDevWorks não está configurada e nenhuma chave pessoal foi conectada.' } }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    const body = { ...requestBody, model: fallbackModel, messages };
    return fetch(FALLBACK_ENDPOINT, { method: 'POST', headers: { Authorization: 'Bearer ' + env.GROQ_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }

  const { provider, model, apiKey } = stored;
  if (provider === 'groq') {
    const body: Record<string, any> = { ...requestBody, model, messages };
    if (body.max_completion_tokens && !body.max_tokens) {
      body.max_tokens = body.max_completion_tokens;
      delete body.max_completion_tokens;
    }
    delete body.reasoning_effort;
    delete body.reasoning_format;
    return fetch(FALLBACK_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  if (provider === 'openai' || provider === 'grok') {
    const endpoint = provider === 'openai' ? 'https://api.openai.com/v1/chat/completions' : 'https://api.x.ai/v1/chat/completions';
    const body: Record<string, any> = { ...requestBody, model, messages };
    if (provider === 'grok' && body.max_completion_tokens && !body.max_tokens) { body.max_tokens = body.max_completion_tokens; delete body.max_completion_tokens; }
    delete body.reasoning_effort;
    delete body.reasoning_format;
    return fetch(endpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }

  if (provider === 'gemini') {
    const converted = toGeminiMessages(messages);
    const generationConfig: Record<string, unknown> = {};
    const maxTokens = requestBody.max_completion_tokens || requestBody.max_tokens;
    if (maxTokens) generationConfig.maxOutputTokens = maxTokens;
    if (typeof requestBody.temperature === 'number') generationConfig.temperature = requestBody.temperature;
    if (requestBody.response_format) generationConfig.responseMimeType = 'application/json';
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...converted, generationConfig }),
    });
    if (!response.ok) return providerError(response, 'Gemini');
    const data: any = await response.json();
    const content = (data.candidates?.[0]?.content?.parts || []).map((part: any) => typeof part.text === 'string' ? part.text : '').join('\n');
    return normalizedResponse(content);
  }

  const converted = toClaudeMessages(messages);
  const maxTokens = Number(requestBody.max_completion_tokens || requestBody.max_tokens || 4096);
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: Math.min(16000, Math.max(256, maxTokens)), system: converted.system, messages: converted.messages, temperature: typeof requestBody.temperature === 'number' ? requestBody.temperature : 0.3 }),
  });
  if (!response.ok) return providerError(response, 'Claude');
  const data: any = await response.json();
  const content = (data.content || []).map((part: any) => typeof part.text === 'string' ? part.text : '').join('\n');
  return normalizedResponse(content);
}

export async function encryptUserApiKey(apiKey: string, env: AIEnv, uid: string): Promise<{ encrypted: string; iv: string }> {
  const key = await encryptionKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(uid) }, key, new TextEncoder().encode(apiKey));
  return { encrypted: encodeBase64(new Uint8Array(encrypted)), iv: encodeBase64(iv) };
}
export { DEFAULT_MODELS };
