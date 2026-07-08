// Production config validation — Mode 2 startup check
// Validates that non-stub providers have required env vars.
// In Mode 2 (production), critical providers must not be stub.

export type ProviderConfigStatus = {
  provider: string;
  kind: string;
  status: "ok" | "stub" | "missing_key" | "missing_url";
  detail?: string;
};

export type ProductionReadinessReport = {
  mode: "mode1_dev" | "mode2_production";
  providers: ProviderConfigStatus[];
  blockingIssues: string[];
  warnings: string[];
};

type ProviderCheck = {
  name: string;
  envVar: string;
  requiresApiKey?: boolean;
  apiKeyEnvVar?: string;
  apiKeyNotRequiredFor?: string[];
  requiresUrl?: boolean;
  urlEnvVar?: string;
  urlNotRequiredFor?: string[];
  critical: boolean;
};

const PROVIDER_CHECKS: ProviderCheck[] = [
  {
    name: "OCR",
    envVar: "OCR_PROVIDER",
    requiresApiKey: true,
    apiKeyEnvVar: "MISTRAL_API_KEY",
    critical: false,
  },
  {
    name: "Voice",
    envVar: "VOICE_PROVIDER",
    requiresApiKey: true,
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    critical: false,
  },
  {
    name: "LLM",
    envVar: "LLM_PROVIDER",
    requiresApiKey: true,
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    critical: true,
  },
  {
    name: "Embedding",
    envVar: "EMBEDDING_PROVIDER",
    requiresApiKey: true,
    apiKeyEnvVar: "EMBEDDING_API_KEY",
    apiKeyNotRequiredFor: ["ollama"],
    requiresUrl: true,
    urlEnvVar: "OLLAMA_BASE_URL",
    critical: true,
  },
  {
    name: "NER",
    envVar: "NER_PROVIDER",
    requiresApiKey: true,
    apiKeyEnvVar: "OPENROUTER_API_KEY",
    apiKeyNotRequiredFor: ["ollama"],
    requiresUrl: true,
    urlEnvVar: "OLLAMA_BASE_URL",
    urlNotRequiredFor: ["openrouter"],
    critical: true,
  },
  {
    name: "Reranker",
    envVar: "RERANKER_PROVIDER",
    requiresUrl: true,
    urlEnvVar: "OLLAMA_BASE_URL",
    critical: false,
  },
];

export function validateProductionConfig(): ProductionReadinessReport {
  const providers: ProviderConfigStatus[] = [];
  const blockingIssues: string[] = [];
  const warnings: string[] = [];

  const forceMode2 = process.env.KVKK_MODE === "2" || process.env.PRODUCTION_MODE === "true";

  for (const check of PROVIDER_CHECKS) {
    const kind = process.env[check.envVar] ?? "stub";
    const status: ProviderConfigStatus = {
      provider: check.name,
      kind,
      status: "ok",
    };

    if (kind === "stub") {
      status.status = "stub";
      if (check.critical && forceMode2) {
        blockingIssues.push(
          `${check.name} provider is stub — must be configured for Mode 2 (KVKK compliance)`,
        );
      } else if (check.critical) {
        warnings.push(
          `${check.name} provider is stub — private data will be refused for cloud processing`,
        );
      }
    } else {
      if (check.requiresApiKey && check.apiKeyEnvVar) {
        const skipApiKey = check.apiKeyNotRequiredFor?.includes(kind);
        if (!skipApiKey) {
          const apiKey = process.env[check.apiKeyEnvVar];
          if (!apiKey) {
            status.status = "missing_key";
            status.detail = `${check.apiKeyEnvVar} not set`;
            if (check.critical && forceMode2) {
              blockingIssues.push(
                `${check.name} provider=${kind} but ${check.apiKeyEnvVar} is not set`,
              );
            } else {
              warnings.push(
                `${check.name} provider=${kind} but ${check.apiKeyEnvVar} is not set — will fall back to stub`,
              );
            }
          }
        }
      }
      if (check.requiresUrl && check.urlEnvVar) {
        const skipUrl = check.urlNotRequiredFor?.includes(kind);
        if (!skipUrl) {
          const url = process.env[check.urlEnvVar];
          if (!url) {
            status.status = status.status === "ok" ? "missing_url" : status.status;
            status.detail = `${check.urlEnvVar} not set`;
            if (check.critical && forceMode2) {
              blockingIssues.push(
                `${check.name} provider=${kind} but ${check.urlEnvVar} is not set`,
              );
            } else {
              warnings.push(
                `${check.name} provider=${kind} but ${check.urlEnvVar} is not set — using default`,
              );
            }
          }
        }
      }
    }

    providers.push(status);
  }

  const mode: "mode1_dev" | "mode2_production" = forceMode2 ? "mode2_production" : "mode1_dev";

  return { mode, providers, blockingIssues, warnings };
}

export function logProductionConfigReport(report: ProductionReadinessReport): void {
  const modeLabel =
    report.mode === "mode2_production" ? "Mode 2 (Production/KVKK)" : "Mode 1 (Development)";

  console.info(`[config] Provider configuration — ${modeLabel}`);

  for (const p of report.providers) {
    const icon = p.status === "ok" ? "✓" : p.status === "stub" ? "○" : "✗";
    console.info(`  ${icon} ${p.provider}: ${p.kind}${p.detail ? ` — ${p.detail}` : ""}`);
  }

  for (const w of report.warnings) {
    console.warn(`[config] ⚠ ${w}`);
  }

  for (const b of report.blockingIssues) {
    console.error(`[config] ✗ BLOCKING: ${b}`);
  }

  if (report.blockingIssues.length > 0) {
    console.error(
      `[config] ${report.blockingIssues.length} blocking issue(s) detected. Fix before starting in Mode 2.`,
    );
  }
}
