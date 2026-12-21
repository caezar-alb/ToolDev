import { onRequestPost } from "../functions/api/ai";
import { validateErrorInput } from "../src/utils/errorInputValidation";


function createFakeUsageDb() {
  const createStatement = (query: string): any => ({
    bind: (..._values: Array<string | number | null>) => createStatement(query),
    first: async () => query.includes("INSERT INTO usage_log")
      ? { id: "test-reservation-id" }
      : { used: 1, oldest_at: new Date().toISOString() },
    run: async () => ({}),
  });
  return {
    prepare: (query: string) => createStatement(query),
  };
}

const fakeUsageDb = createFakeUsageDb();


const originalFetch = globalThis.fetch;

async function testAmbiguousTimeoutIsNeverGuessed() {
  globalThis.fetch = async (_input) => {
    if (String(_input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "test-firebase-user", emailVerified: true }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
        choices: [
          {
            message: {
              content: JSON.stringify({
                category: "Python / Concorrência",
                runtime: "Python asyncio",
                errorName: "SpatialGraphSyncError",
                summary: "A sincronização excedeu 5.000ms.",
                cause: "Possível demora em gather ou lock.",
                whyItHappens: "Uma tarefa demorou mais que o permitido.",
                solutionSteps: [
                  "Use asyncio.wait_for com timeout de 5/1000.",
                  "Revise os locks.",
                ],
                evidence: ["SpatialGraphSyncError: Edge synchronization timed out after 5.000ms (Thread-7)"],
                reportedContext: ["O contexto relata uso de asyncio.gather."],
                hypotheses: ["Possível espera por recurso externo."],
                missingEvidence: ["Configuração do timeout."],
                confidence: "high",
                codeBefore: "",
                codeAfter: "await asyncio.wait_for(sync_edges(), timeout=5/1000)",
                codeNote: "",
                preventionTip: "Meça tempos antes de ajustar o limite.",
                severity: "high",
                needsClarification: false,
                clarifyingQuestions: [],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Authorization: "Bearer test-firebase-token",
        Cookie: "forge_device=test-device-id-1234567890",
      },
      body: JSON.stringify({
        type: "explain",
        error: "SpatialGraphSyncError: Edge synchronization timed out after 5.000ms (Thread-7)",
        context: "O código relata asyncio.gather, locks e alta latência.",
      }),
    });

    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    const data = (await response.json()) as {
      analysis?: {
        needsClarification?: boolean;
        clarifyingQuestions?: string[];
        confidence?: string;
        severity?: string;
        codeAfter?: string;
        solutionSteps?: string[];
        summary?: string;
      };
    };

    if (response.status !== 200) {
      throw new Error(`Expected HTTP 200, received ${response.status}: ${JSON.stringify(data)}`);
    }
    if (!data.analysis?.needsClarification) throw new Error("Ambiguous timeout must require clarification");
    if (data.analysis.confidence !== "low") throw new Error("Ambiguous timeout confidence must be low");
    if (data.analysis.severity !== "medium") throw new Error("Unverified impact must not default to high severity");
    if (data.analysis.codeAfter !== "") throw new Error("Must not generate code that guesses the timeout unit");
    if (!data.analysis.clarifyingQuestions?.some((question) => question.includes("5.000ms"))) {
      throw new Error("The clarification question must reference the original value");
    }
    if (!data.analysis.summary?.includes("5.000ms")) {
      throw new Error("The original timeout notation must be preserved");
    }
    if (data.analysis.solutionSteps?.some((step) => step.includes("5/1000"))) {
      throw new Error("Unsafe model-generated timeout recommendation was not removed");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testResponseTextIsNormalized() {
  globalThis.fetch = async (_input) => {
    if (String(_input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "test-firebase-user", emailVerified: true }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
        choices: [
          {
            message: {
              content: JSON.stringify({
                category: "JavaScript",
                runtime: "Node.js",
                errorName: "ExampleError",
                summary: "Mensagem de teste.",
                cause: "Causa não confirmada.",
                whyItHappens: "Detalhes adicionais não disponíveis.",
                solutionSteps: ["Revise os dados recebidos."],
                evidence: ["• Linha do log recebida."],
                reportedContext: ["• O usuário relatou uma falha."],
                hypotheses: ["• Possível falha externa."],
                missingEvidence: ["• Stack trace completo."],
                confidence: "low",
                codeBefore: "",
                codeAfter: "",
                codeNote: "Não há código original.",
                preventionTip: "&#x52;egistre a unidade explicitamente.",
                severity: "medium",
                needsClarification: false,
                clarifyingQuestions: [],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Authorization: "Bearer test-firebase-token",
        Cookie: "forge_device=test-device-id-1234567890",
      },
      body: JSON.stringify({
        type: "explain",
        error: "ExampleError: operation failed",
      }),
    });

    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    const data = (await response.json()) as {
      analysis?: {
        evidence?: string[];
        reportedContext?: string[];
        hypotheses?: string[];
        missingEvidence?: string[];
        preventionTip?: string;
      };
    };

    if (response.status !== 200) {
      throw new Error(`Expected HTTP 200, received ${response.status}`);
    }
    const analysis = data.analysis;
    if (analysis?.preventionTip !== "Registre a unidade explicitamente.") {
      throw new Error("Numeric HTML entities must be decoded in user-facing prose");
    }
    const lists = [
      ...(analysis?.evidence ?? []),
      ...(analysis?.reportedContext ?? []),
      ...(analysis?.hypotheses ?? []),
      ...(analysis?.missingEvidence ?? []),
    ];
    if (lists.some((item) => /^[\\s]*[•●▪◦]/.test(item))) {
      throw new Error("List markers must not be duplicated by the interface");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function testErrorInputValidator() {
  const validCases = [
    "TypeError: Cannot read properties of undefined (reading 'map')",
    "SpatialGraphSyncError: Edge synchronization timed out after 5.000ms (Thread-7)",
    "Traceback (most recent call last):\\n  File \"main.py\", line 14, in run\\nTimeoutError: operation timed out",
    "GET https://example.com/api net::ERR_CONNECTION_REFUSED",
    "Falha ao conectar ao banco de dados: ECONNREFUSED 127.0.0.1:5432",
    "Access to fetch was blocked by CORS policy: No 'Access-Control-Allow-Origin' header.",
    "npm ERR! missing script: build",
    "Error: Hydration failed because the initial UI does not match.",
    "Too many re-renders. React limits the number of renders.",
  ];

  const invalidCases = [
    "Olá, tudo bem? Pode me ajudar?",
    "Como aprender React e criar um site?",
    "Meu projeto é muito interessante.",
    "Estou com um problema no meu projeto, me dê dicas.",
    "Quero conversar sobre programação.",
    "O que é um timeout no asyncio?",
    "I cannot attend the meeting tomorrow.",
  ];

  for (const input of validCases) {
    if (!validateErrorInput(input).valid) {
      throw new Error(`A valid technical error was rejected: ${input}`);
    }
  }

  for (const input of invalidCases) {
    if (validateErrorInput(input).valid) {
      throw new Error(`Non-error text was incorrectly accepted: ${input}`);
    }
  }
}

async function testFirebaseLoginIsRequiredForValidAnalysis() {
  let externalCalls = 0;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("Unauthenticated request must not call external services");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "explain",
        error: "TypeError: Cannot read properties of undefined (reading 'map')",
      }),
    });
    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    const data = await response.json() as { error?: string };
    if (response.status !== 401 || !data.error?.includes("Entre na sua conta")) {
      throw new Error("Valid AI analysis without Firebase login must return HTTP 401");
    }
    if (externalCalls !== 0) throw new Error("Unauthenticated analysis must not reach Firebase or Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testUnverifiedEmailCannotUseGroq() {
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "unverified-user", emailVerified: false }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    groqCalls += 1;
    throw new Error("Groq must not be called for an unverified account");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Authorization: "Bearer unverified-firebase-token",
      },
      body: JSON.stringify({
        type: "explain",
        error: "TypeError: Cannot read properties of undefined (reading 'map')",
      }),
    });
    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    if (response.status !== 401) throw new Error("Unverified email must return HTTP 401");
    if (groqCalls !== 0) throw new Error("Unverified account must never reach Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testNonErrorInputNeverReachesGroq() {
  const original = globalThis.fetch;
  let groqCalls = 0;
  globalThis.fetch = async () => {
    groqCalls += 1;
    throw new Error("Groq must not be called for non-error input");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "explain",
        error: "Como aprender React e criar um site?",
      }),
    });
    const response = await onRequestPost({ request, env: { GROQ_API_KEY: "test-key" } });
    const data = (await response.json()) as { error?: string; rejected?: boolean };

    if (response.status !== 400 || data.rejected !== true) {
      throw new Error("Non-error input must be rejected with HTTP 400");
    }
    if (!data.error?.includes("Nenhum conteúdo foi enviado à IA")) {
      throw new Error("Rejection must explain that the text was not sent to AI");
    }
    if (groqCalls !== 0) {
      throw new Error(`Groq was called ${groqCalls} time(s) for non-error input`);
    }
  } finally {
    globalThis.fetch = original;
  }
}

async function testFreeChatApiIsDisabled() {
  const original = globalThis.fetch;
  let groqCalls = 0;
  globalThis.fetch = async () => {
    groqCalls += 1;
    throw new Error("Groq must not be called for disabled chat");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "chat",
        message: "Explique como programar em React.",
      }),
    });
    const response = await onRequestPost({ request, env: { GROQ_API_KEY: "test-key" } });
    const data = (await response.json()) as { error?: string };

    if (response.status !== 400 || !data.error?.includes("conversa livre não está disponível")) {
      throw new Error("The free-chat API route must be disabled");
    }
    if (groqCalls !== 0) {
      throw new Error("Disabled free chat must never call Groq");
    }
  } finally {
    globalThis.fetch = original;
  }
}

testErrorInputValidator();
testFirebaseLoginIsRequiredForValidAnalysis()
  .then(testNonErrorInputNeverReachesGroq)
  .then(testFreeChatApiIsDisabled)
  .then(testAmbiguousTimeoutIsNeverGuessed)
  .then(testResponseTextIsNormalized)
  .then(() => console.log("ErrorExplainer API regression tests passed"))
  .catch((error) => {
    console.error(error);
    throw error;
  });
