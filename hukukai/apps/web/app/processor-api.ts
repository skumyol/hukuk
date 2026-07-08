import { requestApi, type ApiFailure } from "./api-client";
import type {
  ProcessorRegistryItem,
  ProcessorListResponse,
  ProcessorCreateResponse,
  ProcessorUpdateResponse,
} from "@hukukai/contracts";

export async function listProcessors(
  includeInactive?: boolean,
): Promise<ProcessorListResponse | ApiFailure> {
  const params = new URLSearchParams();
  if (includeInactive) params.set("includeInactive", "true");
  return requestApi<ProcessorListResponse>(
    `/api/processor.list?${params.toString()}`,
    { permission: "matter:read" },
  );
}

export async function createProcessor(input: {
  name: string;
  serviceKind: string;
  role: string;
  country?: string;
  region?: string;
  dpaRef?: string;
  transferBasis: string;
  standardContractType?: string;
  standardContractRef?: string;
  subprocessorChain?: Array<{ name: string; country: string; role: string; transferBasis: string }>;
}): Promise<ProcessorCreateResponse | ApiFailure> {
  return requestApi<ProcessorCreateResponse>("/api/processor.create", {
    method: "POST",
    body: input,
    permission: "admin:*",
  });
}

export async function updateProcessor(input: {
  id: string;
  name?: string;
  serviceKind?: string;
  role?: string;
  country?: string;
  region?: string;
  dpaRef?: string;
  transferBasis?: string;
  standardContractType?: string;
  standardContractRef?: string;
  subprocessorChain?: Array<{ name: string; country: string; role: string; transferBasis: string }>;
  isActive?: boolean;
}): Promise<ProcessorUpdateResponse | ApiFailure> {
  return requestApi<ProcessorUpdateResponse>("/api/processor.update", {
    method: "POST",
    body: input,
    permission: "admin:*",
  });
}

export type { ProcessorRegistryItem };
