import type {
  CourtFileAddResponse,
  CourtFileListResponse,
  DeadlineAddResponse,
  DeadlineComputeResponse,
  DeadlineCreateFromComputationResponse,
  DeadlineListResponse,
  HearingAddResponse,
  HearingListResponse,
  LegalRuleListResponse,
  LedgerAccountCreateResponse,
  LedgerAccountListResponse,
  LedgerBalanceResponse,
  LedgerEntryAddResponse,
  LedgerEntryListResponse,
  MatterGetResponse,
  NoteAddResponse,
  NoteListResponse,
  PartyAddResponse,
  PartyListResponse,
  TaskCreateResponse,
  TaskListResponse,
} from "@hukukai/contracts";
import type { JudicialBranch, PartyRole } from "@hukukai/domain";
import { revalidatePath } from "next/cache";
import { formString, isApiFailure, requestApi, type ApiFailure } from "./api-client";
import type { AsyncScreen } from "./frontend-contracts";

export type MatterWorkspaceData = {
  matter: MatterGetResponse;
  deadlines: DeadlineListResponse["items"];
  hearings: HearingListResponse["items"];
  parties: PartyListResponse["items"];
  courtFiles: CourtFileListResponse["items"];
  tasks: TaskListResponse["items"];
  notes: NoteListResponse["items"];
  ledgerAccounts: LedgerAccountListResponse["items"];
  ledgerEntries: LedgerEntryListResponse["items"];
  ledgerBalance: LedgerBalanceResponse | null;
};

function apiFailureScreen(
  result: { kind: "permission_denied"; permission: string } | { kind: "api_unavailable" },
): AsyncScreen<never> {
  return result.kind === "permission_denied"
    ? { state: "permission_denied", requiredPermission: result.permission }
    : { state: "api_unavailable", retryLabel: "Tekrar dene" };
}

export async function getMatterWorkspaceScreen(
  matterId: string,
): Promise<AsyncScreen<MatterWorkspaceData>> {
  const [
    matterResult,
    deadlinesResult,
    hearingsResult,
    partiesResult,
    courtFilesResult,
    tasksResult,
    notesResult,
    ledgerAccountsResult,
    ledgerEntriesResult,
  ] = await Promise.all([
    requestApi<MatterGetResponse>(`/api/matter.get?id=${matterId}`, { permission: "matter:read" }),
    requestApi<DeadlineListResponse>(`/api/deadline.list?matterId=${matterId}&limit=100`, {
      permission: "matter:read",
    }),
    requestApi<HearingListResponse>(`/api/hearing.list?matterId=${matterId}&limit=100`, {
      permission: "matter:read",
    }),
    requestApi<PartyListResponse>(`/api/party.list?matterId=${matterId}&limit=100`, {
      permission: "matter:read",
    }),
    requestApi<CourtFileListResponse>(`/api/courtFile.list?matterId=${matterId}&limit=100`, {
      permission: "matter:read",
    }),
    requestApi<TaskListResponse>(`/api/task.list?matterId=${matterId}&limit=100`, {
      permission: "task:read",
    }),
    requestApi<NoteListResponse>(`/api/note.list?matterId=${matterId}&limit=100`, {
      permission: "matter:read",
    }),
    requestApi<LedgerAccountListResponse>(
      `/api/ledger.account.list?matterId=${matterId}&limit=100`,
      { permission: "finance:read" },
    ),
    requestApi<LedgerEntryListResponse>(`/api/ledger.entry.list?matterId=${matterId}&limit=100`, {
      permission: "finance:read",
    }),
  ]);

  if (isApiFailure(matterResult)) return apiFailureScreen(matterResult);
  if (isApiFailure(deadlinesResult)) return apiFailureScreen(deadlinesResult);
  if (isApiFailure(hearingsResult)) return apiFailureScreen(hearingsResult);
  if (isApiFailure(partiesResult)) return apiFailureScreen(partiesResult);
  if (isApiFailure(courtFilesResult)) return apiFailureScreen(courtFilesResult);
  if (isApiFailure(tasksResult)) return apiFailureScreen(tasksResult);
  if (isApiFailure(notesResult)) return apiFailureScreen(notesResult);

  const ledgerAccounts = isApiFailure(ledgerAccountsResult) ? [] : ledgerAccountsResult.items;
  const ledgerEntries = isApiFailure(ledgerEntriesResult) ? [] : ledgerEntriesResult.items;

  let ledgerBalance: LedgerBalanceResponse | null = null;
  if (ledgerAccounts.length > 0) {
    const balanceResult = await requestApi<LedgerBalanceResponse>(
      `/api/ledger.balance?accountId=${ledgerAccounts[0].id}`,
      { permission: "finance:read" },
    );
    if (!isApiFailure(balanceResult)) {
      ledgerBalance = balanceResult;
    }
  }

  return {
    state: "ready",
    data: {
      matter: matterResult,
      deadlines: deadlinesResult.items,
      hearings: hearingsResult.items,
      parties: partiesResult.items,
      courtFiles: courtFilesResult.items,
      tasks: tasksResult.items,
      notes: notesResult.items,
      ledgerAccounts,
      ledgerEntries,
      ledgerBalance,
    },
  };
}

export async function addDeadlineAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const label = formString(formData, "label");
  const dueAt = formString(formData, "dueAt");

  if (!matterId || !label || !dueAt) return;

  const result = await requestApi<DeadlineAddResponse>("/api/deadline.add", {
    method: "POST",
    permission: "matter:write",
    body: {
      matterId,
      label,
      dueAt,
      basis: formString(formData, "basis"),
      source: formString(formData, "source") ?? "manual",
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/sureler`);
  }
}

export async function addHearingAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const scheduledAt = formString(formData, "scheduledAt");

  if (!matterId || !scheduledAt) return;

  const result = await requestApi<HearingAddResponse>("/api/hearing.add", {
    method: "POST",
    permission: "matter:write",
    body: {
      matterId,
      scheduledAt,
      location: formString(formData, "location"),
      kind: formString(formData, "kind"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/durusmalar`);
  }
}

export async function addPartyAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const role = formString(formData, "role") as PartyRole | undefined;
  const displayName = formString(formData, "displayName");

  if (!matterId || !role || !displayName) return;

  const result = await requestApi<PartyAddResponse>("/api/party.add", {
    method: "POST",
    permission: "matter:write",
    body: {
      matterId,
      role,
      displayName,
      isClient: formData.get("isClient") === "true",
      contact: formString(formData, "contact"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}`);
  }
}

export async function addCourtFileAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  if (!matterId) return;

  const result = await requestApi<CourtFileAddResponse>("/api/courtFile.add", {
    method: "POST",
    permission: "matter:write",
    body: {
      matterId,
      esasNo: formString(formData, "esasNo"),
      kararNo: formString(formData, "kararNo"),
      courtName: formString(formData, "courtName"),
      courtUnit: formString(formData, "courtUnit"),
      branch: formString(formData, "branch") as JudicialBranch | undefined,
      uyapFileRef: formString(formData, "uyapFileRef"),
      status: formString(formData, "status"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}`);
  }
}

export async function createTaskAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const title = formString(formData, "title");

  if (!matterId || !title) return;

  const result = await requestApi<TaskCreateResponse>("/api/task.create", {
    method: "POST",
    permission: "task:write",
    body: {
      matterId,
      title,
      dueAt: formString(formData, "dueAt"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/gorevler`);
  }
}

export async function addNoteAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const body = formString(formData, "body");

  if (!matterId || !body) return;

  const result = await requestApi<NoteAddResponse>("/api/note.add", {
    method: "POST",
    permission: "matter:write",
    body: {
      matterId,
      type: formString(formData, "type") ?? "legal_source",
      body,
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/notlar`);
  }
}

export async function createLedgerAccountAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const name = formString(formData, "name");

  if (!matterId || !name) return;

  const result = await requestApi<LedgerAccountCreateResponse>("/api/ledger.account.create", {
    method: "POST",
    permission: "finance:write",
    body: { matterId, name },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/finans`);
  }
}

export async function addLedgerEntryAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const accountId = formString(formData, "accountId");
  const entryType = formString(formData, "entryType");
  const amountKurusStr = formString(formData, "amountKurus");

  if (!matterId || !accountId || !entryType || !amountKurusStr) return;

  const amountKurus = Number.parseInt(amountKurusStr, 10);
  if (!Number.isInteger(amountKurus) || amountKurus === 0) return;

  const result = await requestApi<LedgerEntryAddResponse>("/api/ledger.entry.add", {
    method: "POST",
    permission: "finance:write",
    body: {
      accountId,
      entryType,
      amountKurus,
      memo: formString(formData, "memo"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/finans`);
  }
}

// SPEC-013 — Deadline engine

export async function fetchLegalRules(): Promise<
  LegalRuleListResponse | ApiFailure
> {
  return requestApi<LegalRuleListResponse>("/api/legalRule.list", {
    method: "GET",
    permission: "matter:read",
  });
}

export async function computeDeadlineAction(
  formData: FormData,
): Promise<DeadlineComputeResponse | ApiFailure> {
  "use server";

  const jurisdiction = formString(formData, "jurisdiction");
  const ruleKey = formString(formData, "ruleKey");
  const triggerEvent = formString(formData, "triggerEvent");
  const triggerDate = formString(formData, "triggerDate");

  if (!jurisdiction || !ruleKey || !triggerEvent || !triggerDate) {
    return { kind: "api_unavailable" };
  }

  return requestApi<DeadlineComputeResponse>("/api/deadline.compute", {
    method: "POST",
    permission: "matter:read",
    body: { jurisdiction, ruleKey, triggerEvent, triggerDate },
  });
}

export async function createFromComputationAction(
  formData: FormData,
): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const label = formString(formData, "label");
  const jurisdiction = formString(formData, "jurisdiction");
  const ruleKey = formString(formData, "ruleKey");
  const triggerEvent = formString(formData, "triggerEvent");
  const triggerDate = formString(formData, "triggerDate");

  if (!matterId || !label || !jurisdiction || !ruleKey || !triggerEvent || !triggerDate) return;

  const result = await requestApi<DeadlineCreateFromComputationResponse>(
    "/api/deadline.createFromComputation",
    {
      method: "POST",
      permission: "matter:write",
      body: { matterId, label, jurisdiction, ruleKey, triggerEvent, triggerDate },
    },
  );

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/sureler`);
  }
}
