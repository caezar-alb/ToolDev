import { onRequestPost } from "../functions/api/ai";

const originalFetch = globalThis.fetch;

async function testAmbiguousTimeoutIsNeverGuessed() {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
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

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "explain",
        error: "SpatialGraphSyncError: Edge synchronization timed out after 5.000ms (Thread-7)",
        context: "O código relata asyncio.gather, locks e alta latência.",
      }),
    });

    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key" },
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
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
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

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ai", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "explain",
        error: "ExampleError: operation failed",
      }),
    });

    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key" },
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

Promise.all([testAmbiguousTimeoutIsNeverGuessed(), testResponseTextIsNormalized()])
  .then(() => console.log("ErrorExplainer API regression tests passed"))
  .catch((error) => {
    console.error(error);
    throw error;
  });
