import {
  deadlineComputeRequestSchema,
  deadlineCreateFromComputationRequestSchema,
  deadlineOverrideRequestSchema,
  holidayListRequestSchema,
  legalRuleListRequestSchema,
  mockDashboard,
  routeRegistry,
  type WebEvent,
} from "@hukukai/contracts";
import { withTenantContext } from "./db";
import { apiModuleRegistry } from "./modules";
import { maskPreview } from "./modules/ai/masking-preview";
import { aiAsk, aiAskStream } from "./modules/ai/orchestrator";
import { getAiRun, listAiRuns } from "./modules/ai/runs";
import { writeAuditEvent } from "./modules/audit/writer";
import {
  createProcessingBasis,
  grantConsent,
  listConsents,
  listProcessingBasis,
  revokeConsent,
  revokeProcessingBasis,
} from "./modules/compliance/consent-basis";
import {
  createRetentionPolicy,
  deleteRetentionPolicy,
  listRetentionPolicies,
  runRetentionSweep,
  tenantExport,
  tenantShred,
  updateRetentionPolicy,
} from "./modules/compliance/crud";
import {
  createNotice,
  getActiveNotice,
  listNotices,
  updateNotice,
} from "./modules/compliance/privacy-notice";
import {
  createProcessor,
  listProcessors,
  updateProcessor,
} from "./modules/compliance/processor-registry";
import {
  AmbiguousRuleError,
  computeDeadlineAction,
  createFromComputationAction,
  listHolidaysAction,
  listLegalRulesAction,
  NoMatchingRuleError,
  overrideDeadlineAction,
} from "./modules/deadlines/crud";
import {
  applyCorrection,
  batchDocumentCommit,
  batchDocumentImport,
  commitUpload,
  getDocument,
  listCitations,
  listDocuments,
  presignDownload,
  reprocessDocument,
  requestUpload,
} from "./modules/documents/crud";
import { getStorage, verifyStorageSignature } from "./modules/documents/storage";
import { startNotifyListener } from "./modules/events/bridge";
import { eventHub } from "./modules/events/hub";
import {
  addLedgerEntry,
  createLedgerAccount,
  getLedgerBalance,
  listLedgerAccounts,
  listLedgerEntries,
  parseLedgerAccountCreate,
  parseLedgerAccountList,
  parseLedgerEntryAdd,
  parseLedgerEntryList,
} from "./modules/finance/crud";
import {
  exchangeKratosSessionForJwt,
  getSessionMe,
  logout,
  refreshAccessToken,
} from "./modules/identity/auth";
import { AuthError, type AuthedRequest, authMiddleware } from "./modules/identity/auth-middleware";
import { getJwks, verifySessionJwt } from "./modules/identity/jwt";
import { hasPermission, type PermissionScope } from "./modules/identity/rbac";
import {
  commitImport,
  listImportProfiles,
  previewImport,
  saveImportProfile,
} from "./modules/import/crud";
import { cancelJobAction, confirmJobAction, getJob, listJobs } from "./modules/jobs/crud";
import {
  executeGetDecision,
  executePinPrecedent,
  executeSearchDecisions,
  executeSearchMevzuat,
  listPinned,
  unpinPrecedent,
} from "./modules/kararlar/crud";
import {
  addCourtFile,
  addDeadline,
  addHearing,
  addInterimDecision,
  addNote,
  addParty,
  archiveClient,
  archiveMatter,
  assignMatter,
  completeDeadline,
  confirmDeadline,
  createClient,
  createMatter,
  createTask,
  getClient,
  getMatter,
  listClients,
  listCourtFiles,
  listDeadlines,
  listHearings,
  listMatters,
  listNotes,
  listParties,
  listTasks,
  parseClientCreate,
  parseClientList,
  parseClientUpdate,
  parseCourtFileAdd,
  parseCourtFileList,
  parseCourtFileUpdate,
  parseDeadlineAdd,
  parseDeadlineList,
  parseDeadlineUpdate,
  parseHearingAdd,
  parseHearingList,
  parseHearingUpdate,
  parseInterimDecisionAdd,
  parseMatterCreate,
  parseMatterList,
  parseMatterUpdate,
  parseNoteAdd,
  parseNoteList,
  parsePartyAdd,
  parsePartyList,
  parsePartyUpdate,
  parseTaskCreate,
  parseTaskList,
  parseTaskUpdate,
  removeCourtFile,
  removeDeadline,
  removeHearing,
  removeMatter,
  removeParty,
  removeTask,
  updateClient,
  updateCourtFile,
  updateDeadline,
  updateHearing,
  updateMatter,
  updateParty,
  updateTask,
} from "./modules/matters/crud";
import { getDashboardSummary } from "./modules/matters/dashboard-summary";
import {
  createCalendarToken,
  getCalendarFeed,
  getNotificationPrefs,
  listNotifications,
  markNotificationRead,
  parseNotificationList,
  parseNotificationPrefUpdate,
  revokeCalendarToken,
  updateNotificationPref,
} from "./modules/notifications/crud";
import { getHealthStatus, healthStatusToHttpStatus } from "./modules/operations/health";
import { readMockDataEnabled } from "./modules/operations/mock-mode";
import { checkRateLimit, extractIp, rateLimitResponse } from "./modules/operations/rate-limiter";
import {
  logProductionConfigReport,
  validateProductionConfig,
} from "./modules/providers/config-validator";
import { getClientPortfolioReport } from "./modules/reports/client-portfolio";
import { getDeadlineRiskReport } from "./modules/reports/deadline-risk";
import { getReportsOverview } from "./modules/reports/overview";
import { getStaffWorkloadReport } from "./modules/reports/staff-workload";
import {
  ErrorCodes,
  error,
  handleError,
  success,
  validateWithSchema,
} from "./modules/shared/error-envelope";
import {
  cloneTemplate,
  createTemplate,
  exportTemplate,
  getTemplate,
  listTemplates,
  renderTemplate,
  updateTemplate,
} from "./modules/templates/crud";
import { createUyapJob, listUyapJobs, promoteUyapArtifact } from "./modules/uyap/crud";
import { handleJobEvent } from "./modules/uyap/job-events";
import {
  checkVerifyRateLimit,
  generatePairingToken,
  registerSession,
  verifyPairingToken,
} from "./modules/uyap/pairing";
import {
  approveUyapSyncReview,
  listUyapSyncReviews,
  rejectUyapSyncReview,
  submitUyapSyncReview,
} from "./modules/uyap/sync-review";
import { handleUetsIngest } from "./modules/uyap/uets-ingest";
import { workerRegistry } from "./workers";
import { getBackupStatus } from "./workers/backup";

const port = Number(process.env.PORT ?? 4000);
const mockDataEnabled = readMockDataEnabled();

type RouteHandler = (req: AuthedRequest) => Promise<Response> | Response;

type RouteDef = {
  method: string;
  pattern: RegExp;
  handler: RouteHandler;
  permission?: PermissionScope;
};

function actorFromRequest(req: AuthedRequest) {
  if (!req.auth) {
    throw new AuthError("UNAUTHENTICATED", "Authentication required");
  }
  return {
    tenantId: req.auth.claims.tenant_id,
    userId: req.auth.claims.sub,
    roles: req.auth.claims.roles,
    mfaVerified: req.auth.claims.mfa_verified,
  };
}

function paramsObject(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.url).searchParams.entries());
}

// SPEC-002 §3 — RPC-style API surface
export const routes: RouteDef[] = [
  // Health (public, no auth)
  {
    method: "GET",
    pattern: /^\/api\/health\.ping$/,
    handler: () => Response.json(success({ status: "ok", uptimeSeconds: process.uptime() })),
  },
  {
    method: "GET",
    pattern: /^\/api\/health\.check$/,
    handler: async () => {
      const health = await getHealthStatus(
        apiModuleRegistry.map((m) => ({ name: m.name, specs: m.specs, status: m.status })),
        workerRegistry.map((w) => ({ name: w.name, specs: w.specs, status: w.status })),
      );
      return Response.json(success(health), {
        status: healthStatusToHttpStatus(health.status),
      });
    },
  },
  // JWKS endpoint (public)
  {
    method: "GET",
    pattern: /^\/\.well-known\/jwks\.json$/,
    handler: async () => Response.json(await getJwks()),
  },
  // Auth: exchange Kratos session token for JWT
  {
    method: "POST",
    pattern: /^\/api\/auth\.login$/,
    handler: async (req) => {
      const data = ((req as unknown as { validatedBody?: unknown }).validatedBody ?? {}) as Record<
        string,
        unknown
      >;
      if (!data.kratosSessionToken) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "kratosSessionToken required"), {
          status: 400,
        });
      }
      const result = await exchangeKratosSessionForJwt(
        data.kratosSessionToken as string,
        data.provision === true,
        data.displayName as string | undefined,
      );
      return Response.json(success(result));
    },
  },
  // Auth: refresh access token (SPEC-006 §4 — uses refresh token, not client-supplied identity)
  {
    method: "POST",
    pattern: /^\/api\/auth\.refresh$/,
    handler: async (req) => {
      const body = await req.json();
      if (!body.refreshToken) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "refreshToken required"), {
          status: 400,
        });
      }
      const result = await refreshAccessToken(body.refreshToken);
      return Response.json(success(result));
    },
  },
  // Auth: logout revokes the current refresh token and writes audit_event (authenticated)
  {
    method: "POST",
    pattern: /^\/api\/auth\.logout$/,
    handler: async (req) => {
      if (!req.auth) {
        return Response.json(error(ErrorCodes.UNAUTHENTICATED, "Authentication required"), {
          status: 401,
        });
      }
      const body = await req.json().catch(() => ({}));
      await logout(
        req.auth.claims.sub,
        req.auth.claims.tenant_id,
        req.auth.claims.sid,
        body.refreshToken,
      );
      return Response.json(success({ revoked: true }));
    },
  },
  // Session (SPEC-002 §7.1)
  {
    method: "GET",
    pattern: /^\/api\/session\.me$/,
    handler: async (req) => {
      if (!req.auth) {
        return Response.json(error(ErrorCodes.UNAUTHENTICATED, "Authentication required"), {
          status: 401,
        });
      }
      return Response.json(success(await getSessionMe(req.auth.claims)));
    },
  },
  // Dashboard (auth required)
  {
    method: "GET",
    pattern: /^\/api\/dashboard\.summary$/,
    permission: "matter:read",
    handler: async (req) => {
      if (!req.auth) {
        return Response.json(error(ErrorCodes.UNAUTHENTICATED, "Authentication required"), {
          status: 401,
        });
      }

      if (mockDataEnabled) {
        return Response.json(success(mockDashboard));
      }

      return Response.json(success(await getDashboardSummary(req.auth.claims.tenant_id)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/client\.create$/,
    permission: "client:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await createClient(actor, parseClientCreate(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/client\.list$/,
    permission: "client:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await listClients(actor, parseClientList(paramsObject(req)))));
    },
  },
  // Client get/update/archive (SPEC-002 §7.2)
  {
    method: "GET",
    pattern: /^\/api\/client\.get$/,
    permission: "client:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const { id } = paramsObject(req);
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await getClient(actor, id)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/client\.update$/,
    permission: "client:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id, ...rest } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await updateClient(actor, String(id), parseClientUpdate(rest))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/client\.archive$/,
    permission: "client:delete" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await archiveClient(actor, String(id))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/matter\.create$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await createMatter(actor, parseMatterCreate(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/matter\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await listMatters(actor, parseMatterList(paramsObject(req)))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/party\.add$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await addParty(actor, parsePartyAdd(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/party\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await listParties(actor, parsePartyList(paramsObject(req)))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/courtFile\.add$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await addCourtFile(actor, parseCourtFileAdd(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/courtFile\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(
        success(await listCourtFiles(actor, parseCourtFileList(paramsObject(req)))),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/hearing\.add$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await addHearing(actor, parseHearingAdd(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/hearing\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await listHearings(actor, parseHearingList(paramsObject(req)))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/deadline\.add$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await addDeadline(actor, parseDeadlineAdd(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/deadline\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(
        success(await listDeadlines(actor, parseDeadlineList(paramsObject(req)))),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/task\.create$/,
    permission: "task:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await createTask(actor, parseTaskCreate(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/task\.list$/,
    permission: "task:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await listTasks(actor, parseTaskList(paramsObject(req)))));
    },
  },
  // Matter get/update/remove
  {
    method: "GET",
    pattern: /^\/api\/matter\.get$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const { id } = paramsObject(req);
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await getMatter(actor, id)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/matter\.update$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id, ...rest } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await updateMatter(actor, String(id), parseMatterUpdate(rest))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/matter\.remove$/,
    permission: "matter:delete" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await removeMatter(actor, String(id))));
    },
  },
  // Matter archive/assign (SPEC-002 §7.3)
  {
    method: "POST",
    pattern: /^\/api\/matter\.archive$/,
    permission: "matter:delete" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await archiveMatter(actor, String(id))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/matter\.assign$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(
        success(
          await assignMatter(
            actor,
            body as { matterId: string; userId: string; roleOnMatter?: string },
          ),
        ),
      );
    },
  },
  // Deadline update/remove
  {
    method: "POST",
    pattern: /^\/api\/deadline\.update$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id, ...rest } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(
        success(await updateDeadline(actor, String(id), parseDeadlineUpdate(rest))),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/deadline\.remove$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await removeDeadline(actor, String(id))));
    },
  },
  // Deadline confirm/complete (SPEC-002 §7.7)
  {
    method: "POST",
    pattern: /^\/api\/deadline\.confirm$/,
    permission: "deadline:confirm" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await confirmDeadline(actor, String(id))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/deadline\.complete$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await completeDeadline(actor, String(id))));
    },
  },
  // SPEC-013 — Deadline engine
  {
    method: "POST",
    pattern: /^\/api\/deadline\.compute$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      try {
        return Response.json(
          success(
            await computeDeadlineAction(
              actor,
              validateWithSchema(
                deadlineComputeRequestSchema,
                body,
              ) as import("@hukukai/contracts").DeadlineComputeRequest,
            ),
          ),
        );
      } catch (e) {
        if (e instanceof NoMatchingRuleError) {
          return Response.json(error(ErrorCodes.NOT_FOUND, e.message), { status: 404 });
        }
        if (e instanceof AmbiguousRuleError) {
          return Response.json(error(ErrorCodes.CONFLICT, e.message), { status: 409 });
        }
        throw e;
      }
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/deadline\.createFromComputation$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(
        success(
          await createFromComputationAction(
            actor,
            validateWithSchema(
              deadlineCreateFromComputationRequestSchema,
              body,
            ) as import("@hukukai/contracts").DeadlineCreateFromComputationRequest,
          ),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/deadline\.override$/,
    permission: "deadline:confirm",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(
        success(
          await overrideDeadlineAction(
            actor,
            validateWithSchema(
              deadlineOverrideRequestSchema,
              body,
            ) as import("@hukukai/contracts").DeadlineOverrideRequest,
          ),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/legalRule\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      return Response.json(
        success(
          await listLegalRulesAction(
            actor,
            validateWithSchema(
              legalRuleListRequestSchema,
              params,
            ) as import("@hukukai/contracts").LegalRuleListRequest,
          ),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/holiday\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      return Response.json(
        success(
          await listHolidaysAction(
            actor,
            validateWithSchema(
              holidayListRequestSchema,
              params,
            ) as import("@hukukai/contracts").HolidayListRequest,
          ),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/holiday\.sync$/,
    permission: "admin:*",
    handler: async (_req) => {
      const { makeWorkerUtils } = await import("graphile-worker");
      const connectionString =
        process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";
      const utils = await makeWorkerUtils({ connectionString });
      await utils.migrate();
      const job = await utils.addJob("holiday_sync", {});
      return Response.json(success({ jobId: job.id, message: "Holiday sync enqueued" }));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/hearing\.update$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id, ...rest } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(
        success(await updateHearing(actor, String(id), parseHearingUpdate(rest))),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/hearing\.remove$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await removeHearing(actor, String(id))));
    },
  },
  // Interim decision (SPEC-002 §7.6)
  {
    method: "POST",
    pattern: /^\/api\/interimDecision\.add$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await addInterimDecision(actor, parseInterimDecisionAdd(body))));
    },
  },
  // Task update/remove
  {
    method: "POST",
    pattern: /^\/api\/task\.update$/,
    permission: "task:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id, ...rest } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await updateTask(actor, String(id), parseTaskUpdate(rest))));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/task\.remove$/,
    permission: "task:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await removeTask(actor, String(id))));
    },
  },
  // Party remove
  {
    method: "POST",
    pattern: /^\/api\/party\.remove$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await removeParty(actor, String(id))));
    },
  },
  // Party update (SPEC-002 §7.4)
  {
    method: "POST",
    pattern: /^\/api\/party\.update$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id, ...rest } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await updateParty(actor, String(id), parsePartyUpdate(rest))));
    },
  },
  // CourtFile remove
  {
    method: "POST",
    pattern: /^\/api\/courtFile\.remove$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await removeCourtFile(actor, String(id))));
    },
  },
  // CourtFile update (SPEC-002 §7.5)
  {
    method: "POST",
    pattern: /^\/api\/courtFile\.update$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { id, ...rest } = body as Record<string, unknown>;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(
        success(await updateCourtFile(actor, String(id), parseCourtFileUpdate(rest))),
      );
    },
  },
  // Notes (SPEC-001 §6.5)
  {
    method: "POST",
    pattern: /^\/api\/note\.add$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await addNote(actor, parseNoteAdd(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/note\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await listNotes(actor, parseNoteList(paramsObject(req)))));
    },
  },
  // Finance & ledger (SPEC-001 §6.11, ADR-007)
  {
    method: "POST",
    pattern: /^\/api\/ledger\.account\.create$/,
    permission: "finance:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(
        success(await createLedgerAccount(actor, parseLedgerAccountCreate(body))),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/ledger\.account\.list$/,
    permission: "finance:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(
        success(await listLedgerAccounts(actor, parseLedgerAccountList(paramsObject(req)))),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/ledger\.entry\.add$/,
    permission: "finance:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(success(await addLedgerEntry(actor, parseLedgerEntryAdd(body))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/ledger\.entry\.list$/,
    permission: "finance:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(
        success(await listLedgerEntries(actor, parseLedgerEntryList(paramsObject(req)))),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/ledger\.balance$/,
    permission: "finance:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const { accountId } = paramsObject(req);
      if (!accountId)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "accountId required"), {
          status: 422,
        });
      return Response.json(success(await getLedgerBalance(actor, accountId)));
    },
  },
  // Notifications (SPEC-009)
  {
    method: "GET",
    pattern: /^\/api\/notification\.list$/,
    permission: "notification:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(
        success(await listNotifications(actor, parseNotificationList(paramsObject(req)))),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/notification\.markRead$/,
    permission: "notification:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const id = (body as Record<string, unknown>).id;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await markNotificationRead(actor, String(id))));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/notification\.pref\.get$/,
    permission: "notification:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const { kind } = paramsObject(req);
      return Response.json(success(await getNotificationPrefs(actor, kind)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/notification\.pref\.update$/,
    permission: "notification:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      return Response.json(
        success(await updateNotificationPref(actor, parseNotificationPrefUpdate(body))),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/calendar\.token\.create$/,
    permission: "notification:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await createCalendarToken(actor)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/calendar\.token\.revoke$/,
    permission: "notification:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const id = (body as Record<string, unknown>).id;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await revokeCalendarToken(actor, String(id))));
    },
  },
  // Jobs (SPEC-008)
  {
    method: "GET",
    pattern: /^\/api\/job\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      return Response.json(
        success(
          await listJobs(actor, {
            status: params.status,
            kind: params.kind,
            matterId: params.matterId,
            limit: params.limit ? Number.parseInt(params.limit, 10) : undefined,
            cursor: params.cursor,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/job\.get$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const { id } = paramsObject(req);
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await getJob(actor, id)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/job\.cancel$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { id?: string }
        | undefined;
      const id = body?.id;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await cancelJobAction(actor, id)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/job\.confirm$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { id?: string }
        | undefined;
      const id = body?.id;
      if (!id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await confirmJobAction(actor, id)));
    },
  },
  // SPEC-003 — Helper bridge & UYAP
  {
    method: "POST",
    pattern: /^\/api\/helper\.pairingToken$/,
    permission: "helper:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const result = generatePairingToken(actor.tenantId, actor.userId);

      await withTenantContext(actor.tenantId, async (tx) => {
        await writeAuditEvent(tx, {
          actorUserId: actor.userId,
          action: "helper.pairing_token_issued",
          resourceType: "helper",
        });
      });

      return Response.json(success(result));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/helper\.pairingVerify$/,
    handler: async (req) => {
      const ip = extractIp(req);
      if (!checkVerifyRateLimit(ip)) {
        return Response.json(error(ErrorCodes.RATE_LIMITED, "Too many verify attempts"), {
          status: 429,
        });
      }

      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { token?: string }
        | undefined;
      if (!body?.token) {
        return Response.json(success({ valid: false }));
      }

      const result = verifyPairingToken(body.token);
      return Response.json(success(result));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/helper\.sessionRegister$/,
    handler: async (req) => {
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            pairingId?: string;
            sessionKey?: string;
            helperVersion?: string;
            capabilities?: string[];
          }
        | undefined;

      if (!body?.pairingId || !body?.sessionKey || !body?.helperVersion) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "pairingId, sessionKey, and helperVersion required"),
          { status: 422 },
        );
      }

      const registered = registerSession(
        body.pairingId,
        body.sessionKey,
        body.helperVersion,
        body.capabilities ?? [],
      );

      return Response.json(success({ registered }));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/helper\.jobEvent$/,
    handler: async (req) => {
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { jobId?: string; sessionKey?: string; event?: unknown }
        | undefined;

      if (!body?.jobId || !body?.sessionKey || !body?.event) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "jobId, sessionKey, and event required"),
          { status: 422 },
        );
      }

      const result = await handleJobEvent(body.jobId, body.sessionKey, body.event as never);
      return Response.json(success(result));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/uyap\.job\.create$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            kind?: string;
            matterId?: string;
            command?: string;
            params?: Record<string, unknown>;
          }
        | undefined;

      if (!body?.kind || !body?.command) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "kind and command required"), {
          status: 422,
        });
      }

      const result = await createUyapJob(actor, {
        kind: body.kind as "uyap_portal_assist" | "uyap_document_send" | "uyap_query",
        matterId: body.matterId,
        command: body.command,
        params: body.params ?? {},
      });

      return Response.json(success(result));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/uyap\.job\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      return Response.json(
        success(
          await listUyapJobs(actor, {
            status: params.status,
            kind: params.kind,
            matterId: params.matterId,
            limit: params.limit ? Number.parseInt(params.limit, 10) : undefined,
            cursor: params.cursor,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/uyap\.artifact\.promote$/,
    permission: "document:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            artifactId?: string;
            matterId?: string;
            originalFilename?: string;
            mimeType?: string;
            storageKey?: string;
            contentSha256?: string;
            byteSize?: number;
          }
        | undefined;

      if (!body?.artifactId || !body?.matterId) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "artifactId and matterId required"),
          { status: 422 },
        );
      }

      const result = await promoteUyapArtifact(actor, {
        artifactId: body.artifactId,
        matterId: body.matterId,
        originalFilename: body.originalFilename,
        mimeType: body.mimeType,
        storageKey: body.storageKey,
        contentSha256: body.contentSha256,
        byteSize: body.byteSize,
      });

      return Response.json(success(result));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/uyap\.sync\.submit$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { matterId?: string; snapshot?: unknown }
        | undefined;
      if (!body?.snapshot) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "snapshot required"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await submitUyapSyncReview(actor, {
            matterId: body.matterId,
            snapshot: body.snapshot as never,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/uyap\.sync\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      return Response.json(
        success(
          await listUyapSyncReviews(actor, {
            matterId: params.matterId,
            status: params.status as never,
            limit: params.limit ? Number.parseInt(params.limit, 10) : undefined,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/uyap\.sync\.approve$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { reviewId?: string; matterId?: string; snapshot?: unknown }
        | undefined;
      return Response.json(
        success(
          await approveUyapSyncReview(actor, {
            reviewId: body?.reviewId,
            matterId: body?.matterId,
            snapshot: body?.snapshot as never,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/uyap\.sync\.reject$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { reviewId?: string; matterId?: string; snapshot?: unknown }
        | undefined;
      return Response.json(
        success(
          await rejectUyapSyncReview(actor, {
            reviewId: body?.reviewId,
            matterId: body?.matterId,
            snapshot: body?.snapshot as never,
          }),
        ),
      );
    },
  },
  // SPEC-003 §10 — UETS ingestion (helper → API, sessionKey auth)
  {
    method: "POST",
    pattern: /^\/api\/uets\.ingest$/,
    handler: async (req) => {
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            jobId?: string;
            sessionKey?: string;
            tebligat?: unknown;
            matterId?: string;
            pdfSha256?: string;
            pdfByteSize?: number;
          }
        | undefined;
      if (!body?.jobId || !body?.sessionKey || !body?.tebligat) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "jobId, sessionKey, and tebligat are required"),
          { status: 422 },
        );
      }
      const result = await handleUetsIngest({
        jobId: body.jobId,
        sessionKey: body.sessionKey,
        tebligat: body.tebligat as never,
        matterId: body.matterId,
        pdfSha256: body.pdfSha256 ?? "",
        pdfByteSize: body.pdfByteSize ?? 0,
      });
      return Response.json(success(result));
    },
  },
  // Tenant onboarding / data import (SPEC-011)
  {
    method: "POST",
    pattern: /^\/api\/import\.preview$/,
    permission: "client:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            entity?: string;
            csvData?: string;
            columnMapping?: Record<string, string>;
            idempotencyKey?: string;
          }
        | undefined;
      if (!body?.entity || !body?.csvData) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "entity and csvData required"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await previewImport(actor, {
            entity: body.entity as "client" | "matter" | "party" | "deadline",
            csvData: body.csvData,
            columnMapping: body.columnMapping,
            idempotencyKey: body.idempotencyKey,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/import\.commit$/,
    permission: "client:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            entity?: string;
            csvData?: string;
            columnMapping?: Record<string, string>;
            idempotencyKey?: string;
            previewToken?: string;
          }
        | undefined;
      if (!body?.entity || !body?.csvData || !body?.idempotencyKey || !body?.previewToken) {
        return Response.json(
          error(
            ErrorCodes.VALIDATION_ERROR,
            "entity, csvData, idempotencyKey, and previewToken required",
          ),
          { status: 422 },
        );
      }
      return Response.json(
        success(
          await commitImport(actor, {
            entity: body.entity as "client" | "matter" | "party" | "deadline",
            csvData: body.csvData,
            columnMapping: body.columnMapping,
            idempotencyKey: body.idempotencyKey,
            previewToken: body.previewToken,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/import\.profile\.save$/,
    permission: "client:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { name?: string; entity?: string; columnMapping?: Record<string, string> }
        | undefined;
      if (!body?.name || !body?.entity || !body?.columnMapping) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "name, entity, and columnMapping required"),
          { status: 422 },
        );
      }
      return Response.json(
        success(
          await saveImportProfile(actor, {
            name: body.name,
            entity: body.entity as "client" | "matter" | "party" | "deadline",
            columnMapping: body.columnMapping,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/import\.profile\.list$/,
    permission: "client:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      const entity = params.entity as "client" | "matter" | "party" | "deadline" | undefined;
      return Response.json(success(await listImportProfiles(actor, entity)));
    },
  },
  // Document ingestion pipeline (SPEC-005)
  {
    method: "POST",
    pattern: /^\/api\/document\.requestUpload$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { matterId, filename, mime, byteSize } = body as {
        matterId?: string;
        filename?: string;
        mime?: string;
        byteSize?: number;
      };
      if (!matterId || !filename || !mime || !byteSize) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "matterId, filename, mime, and byteSize required"),
          { status: 422 },
        );
      }
      return Response.json(
        success(
          await requestUpload(actor, {
            matterId,
            filename,
            mime,
            byteSize,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/document\.commitUpload$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { documentId, sha256 } = body as { documentId?: string; sha256?: string };
      if (!documentId || !sha256) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "documentId and sha256 required"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await commitUpload(actor, {
            documentId,
            sha256,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/document\.applyCorrection$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { documentId, correctedText, note } = body as {
        documentId?: string;
        correctedText?: string;
        note?: string;
      };
      if (!documentId || !correctedText) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "documentId and correctedText required"),
          { status: 422 },
        );
      }
      return Response.json(
        success(
          await applyCorrection(actor, {
            documentId,
            correctedText,
            note,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/document\.reprocess$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { documentId, note } = body as {
        documentId?: string;
        note?: string;
      };
      if (!documentId) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "documentId required"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await reprocessDocument(actor, {
            documentId,
            note,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/document\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      return Response.json(
        success(
          await listDocuments(actor, {
            matterId: params.matterId,
            status: params.status as
              | "uploaded"
              | "processing"
              | "ready"
              | "needs_review"
              | "failed"
              | "quarantined"
              | undefined,
            limit: params.limit ? Number(params.limit) : undefined,
            cursor: params.cursor,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/document\.get$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      if (!params.id) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      }
      return Response.json(success(await getDocument(actor, params.id)));
    },
  },
  // SPEC-010 Part A — Document viewer
  {
    method: "POST",
    pattern: /^\/api\/document\.presignDownload$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const documentId = (body as { documentId?: string }).documentId;
      if (!documentId) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "documentId required"), {
          status: 422,
        });
      }
      return Response.json(success(await presignDownload(actor, documentId)));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/citation\.list$/,
    permission: "matter:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const params = paramsObject(req);
      return Response.json(
        success(
          await listCitations(actor, {
            documentId: params.documentId,
            aiRunId: params.aiRunId,
            limit: params.limit ? Number(params.limit) : undefined,
            cursor: params.cursor,
          }),
        ),
      );
    },
  },
  // SPEC-011 §5 — Batch document import
  {
    method: "POST",
    pattern: /^\/api\/document\.batchImport$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { matterId, files } = body as {
        matterId?: string;
        files?: Array<{ filename: string; mime: string; byteSize: number }>;
      };
      if (!matterId || !files) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "invalid batch import request"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await batchDocumentImport(actor, {
            matterId,
            files,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/document\.batchCommit$/,
    permission: "matter:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = await req.json().catch(() => ({}));
      const { batchId, matterId, commits } = body as {
        batchId?: string;
        matterId?: string;
        commits?: Array<{ documentId: string; sha256: string }>;
      };
      if (!batchId || !matterId || !commits) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "invalid batch commit request"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await batchDocumentCommit(actor, {
            batchId,
            matterId,
            commits,
          }),
        ),
      );
    },
  },
  // SPEC-012 / D18 — Kararlar (İçtihat & Mevzuat)
  {
    method: "POST",
    pattern: /^\/api\/kararlar\.search$/,
    permission: "kararlar:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            court?: string;
            keywords?: string;
            daire?: string;
            dateFrom?: string;
            dateTo?: string;
            exactPhrase?: string;
            page?: number;
          }
        | undefined;
      if (!body?.court || !body?.keywords) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "court and keywords required"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await executeSearchDecisions(actor, {
            court: body.court as
              | "yargitay"
              | "danistay"
              | "aym"
              | "emsal"
              | "uyusmazlik"
              | "bedesten",
            keywords: body.keywords,
            daire: body.daire,
            dateFrom: body.dateFrom,
            dateTo: body.dateTo,
            exactPhrase: body.exactPhrase,
            page: body.page,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/kararlar\.getDecision$/,
    permission: "kararlar:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { decisionId?: string; court?: string }
        | undefined;
      if (!body?.decisionId || !body?.court) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "decisionId and court required"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await executeGetDecision(actor, {
            decisionId: body.decisionId,
            court: body.court as
              | "yargitay"
              | "danistay"
              | "aym"
              | "emsal"
              | "uyusmazlik"
              | "bedesten",
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/kararlar\.searchMevzuat$/,
    permission: "kararlar:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { kanun?: string; madde?: string; query?: string }
        | undefined;
      if (!body?.kanun && !body?.madde && !body?.query) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "at least one of kanun, madde, or query required"),
          { status: 422 },
        );
      }
      return Response.json(
        success(
          await executeSearchMevzuat(actor, {
            kanun: body.kanun,
            madde: body.madde,
            query: body.query,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/kararlar\.pinPrecedent$/,
    permission: "kararlar:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            decisionId?: string;
            court?: string;
            daire?: string;
            date?: string;
            esasNo?: string;
            kararNo?: string;
            snippet?: string;
            sourceUrl?: string;
            matterId?: string;
          }
        | undefined;
      if (!body?.decisionId || !body?.court || !body?.snippet) {
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "decisionId, court, and snippet required"),
          { status: 422 },
        );
      }
      return Response.json(
        success(
          await executePinPrecedent(actor, {
            decisionId: body.decisionId,
            court: body.court as
              | "yargitay"
              | "danistay"
              | "aym"
              | "emsal"
              | "uyusmazlik"
              | "bedesten",
            daire: body.daire,
            date: body.date,
            esasNo: body.esasNo,
            kararNo: body.kararNo,
            snippet: body.snippet,
            sourceUrl: body.sourceUrl,
            matterId: body.matterId,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/kararlar\.listPinned$/,
    permission: "kararlar:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const validated = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as
        | { limit?: number; cursor?: string; matterId?: string; court?: string }
        | undefined;
      return Response.json(
        success(
          await listPinned(actor, {
            limit: validated?.limit ?? 25,
            cursor: validated?.cursor,
            matterId: validated?.matterId,
            court: validated?.court,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/kararlar\.unpinPrecedent$/,
    permission: "kararlar:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { id?: string }
        | undefined;
      if (!body?.id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await unpinPrecedent(actor, String(body.id))));
    },
  },
  // SPEC-004 — AI Workspace
  {
    method: "POST",
    pattern: /^\/api\/ai\.ask$/,
    permission: "ai:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            matterId?: string;
            mode?: string;
            message?: string;
            options?: { maxChunks?: number; draftType?: string };
          }
        | undefined;
      if (!body?.message || !body?.mode)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "message and mode required"), {
          status: 422,
        });
      return Response.json(
        success(
          await aiAsk(actor, {
            matterId: body.matterId,
            mode: body.mode as "qa" | "draft" | "missing_doc_check",
            message: body.message,
            options: body.options,
          }),
        ),
      );
    },
  },
  // SPEC-004 §11 — AI streaming (SSE)
  {
    method: "POST",
    pattern: /^\/api\/ai\.ask\.stream$/,
    permission: "ai:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { matterId?: string; mode?: string; message?: string; options?: { maxChunks?: number } }
        | undefined;
      if (!body?.message || !body?.mode)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "message and mode required"), {
          status: 422,
        });
      const message = body.message;

      const stream = new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder();
          try {
            for await (const delta of aiAskStream(actor, {
              matterId: body.matterId,
              mode: body.mode as "qa" | "draft" | "missing_doc_check",
              message,
              options: body.options,
            })) {
              const data = JSON.stringify(delta);
              controller.enqueue(encoder.encode(`data: ${data}\n\n`));
            }
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "error", message: errMsg })}\n\n`),
            );
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    },
  },
  // SPEC-004 — AI run history
  {
    method: "GET",
    pattern: /^\/api\/ai\.run\.list$/,
    permission: "ai:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const validated = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as
        | { matterId?: string; mode?: string; limit?: number; cursor?: string }
        | undefined;
      return Response.json(
        success(
          await listAiRuns(actor, {
            matterId: validated?.matterId,
            mode: validated?.mode,
            limit: validated?.limit,
            cursor: validated?.cursor,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/ai\.run\.get$/,
    permission: "ai:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const validated = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as
        | { id?: string }
        | undefined;
      if (!validated?.id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await getAiRun(actor, validated.id)));
    },
  },
  // SPEC-004 §6c — Masking preview (pre-flight before LLM call)
  {
    method: "POST",
    pattern: /^\/api\/ai\.mask\.preview$/,
    permission: "ai:write",
    handler: async (req) => {
      const _actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { message?: string; matterId?: string }
        | undefined;
      if (!body?.message)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "message required"), {
          status: 422,
        });
      return Response.json(
        success(
          await maskPreview({
            message: body.message,
            matterId: body.matterId,
          }),
        ),
      );
    },
  },
  // SPEC-014 §10 — Template CRUD
  {
    method: "GET",
    pattern: /^\/api\/template\.list$/,
    permission: "templates:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const validated = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as
        | { category?: string; isActive?: boolean; limit?: number; cursor?: string }
        | undefined;
      return Response.json(
        success(
          await listTemplates(actor, {
            category: validated?.category,
            isActive: validated?.isActive,
            limit: validated?.limit,
            cursor: validated?.cursor,
          }),
        ),
      );
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/template\.get$/,
    permission: "templates:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const validated = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as
        | { id?: string }
        | undefined;
      if (!validated?.id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(success(await getTemplate(actor, { id: validated.id })));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/template\.create$/,
    permission: "templates:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            name?: string;
            category?: string;
            body?: string;
            variables?: Record<string, unknown>;
            jurisdiction?: string;
          }
        | undefined;
      if (!body?.name || !body?.category || !body?.body)
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "name, category, and body are required"),
          { status: 422 },
        );
      return Response.json(
        success(
          await createTemplate(actor, {
            name: body.name,
            category: body.category,
            body: body.body,
            variables: body.variables,
            jurisdiction: body.jurisdiction,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/template\.update$/,
    permission: "templates:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            id?: string;
            name?: string;
            category?: string;
            body?: string;
            variables?: Record<string, unknown>;
            jurisdiction?: string;
            isActive?: boolean;
          }
        | undefined;
      if (!body?.id)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      return Response.json(
        success(
          await updateTemplate(actor, {
            id: body.id,
            name: body.name,
            category: body.category,
            body: body.body,
            variables: body.variables,
            jurisdiction: body.jurisdiction,
            isActive: body.isActive,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/template\.clone$/,
    permission: "templates:write",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { sourceId?: string; name?: string }
        | undefined;
      if (!body?.sourceId || !body?.name)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "sourceId and name are required"), {
          status: 422,
        });
      return Response.json(
        success(
          await cloneTemplate(actor, {
            sourceId: body.sourceId,
            name: body.name,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/template\.render$/,
    permission: "templates:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { templateId?: string; matterId?: string; bindings?: Record<string, string> }
        | undefined;
      if (!body?.templateId)
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "templateId required"), {
          status: 422,
        });
      return Response.json(
        success(
          await renderTemplate(actor, {
            templateId: body.templateId,
            matterId: body.matterId,
            bindings: body.bindings,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/template\.export$/,
    permission: "templates:read",
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | {
            templateId?: string;
            format?: string;
            matterId?: string;
            bindings?: Record<string, string>;
          }
        | undefined;
      if (!body?.templateId || !body?.format)
        return Response.json(
          error(ErrorCodes.VALIDATION_ERROR, "templateId and format are required"),
          { status: 422 },
        );
      return Response.json(
        success(
          await exportTemplate(actor, {
            templateId: body.templateId,
            format: body.format as "docx" | "pdf" | "udf",
            matterId: body.matterId,
            bindings: body.bindings,
          }),
        ),
      );
    },
  },
  // SPEC-007 §5 — Backup status (admin-only)
  {
    method: "GET",
    pattern: /^\/api\/backup\.status$/,
    permission: "admin:*" as PermissionScope,
    handler: async () => {
      return Response.json(success(await getBackupStatus()));
    },
  },
  // Slice 6 — reporting overview (admin-only)
  {
    method: "GET",
    pattern: /^\/api\/reports\.overview$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await getReportsOverview(actor)));
    },
  },
  // Slice 6 — deadline risk report (matter:read)
  {
    method: "GET",
    pattern: /^\/api\/reports\.deadline_risk$/,
    permission: "matter:read" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await getDeadlineRiskReport(actor)));
    },
  },
  // Slice 6 — staff workload report (admin-only)
  {
    method: "GET",
    pattern: /^\/api\/reports\.staff_workload$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await getStaffWorkloadReport(actor)));
    },
  },
  // Slice 6 — client portfolio report (matter:read)
  {
    method: "GET",
    pattern: /^\/api\/reports\.client_portfolio$/,
    permission: "matter:read" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await getClientPortfolioReport(actor)));
    },
  },
  // KVKK compliance — tenant export (admin-only)
  {
    method: "POST",
    pattern: /^\/api\/tenant\.export$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await tenantExport(actor)));
    },
  },
  // KVKK compliance — tenant crypto-shred (admin-only, two-step confirmation)
  {
    method: "POST",
    pattern: /^\/api\/tenant\.shred$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { confirmToken?: string }
        | undefined;
      return Response.json(success(await tenantShred(actor, body?.confirmToken)));
    },
  },
  // KVKK compliance — retention policy CRUD (admin-only)
  {
    method: "GET",
    pattern: /^\/api\/retention\.policy\.list$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await listRetentionPolicies(actor)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/retention\.policy\.create$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { resourceType?: string; retainDays?: number; action?: string }
        | undefined;
      if (!body?.resourceType) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "resourceType required"), {
          status: 422,
        });
      }
      return Response.json(
        success(
          await createRetentionPolicy(actor, {
            resourceType: body.resourceType as never,
            retainDays: body.retainDays,
            action: body.action,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/retention\.policy\.update$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { id?: string; retainDays?: number; action?: string; isActive?: boolean }
        | undefined;
      if (!body?.id) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      }
      return Response.json(
        success(
          await updateRetentionPolicy(actor, {
            id: body.id,
            retainDays: body.retainDays,
            action: body.action,
            isActive: body.isActive,
          }),
        ),
      );
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/retention\.policy\.delete$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as
        | { id?: string }
        | undefined;
      if (!body?.id) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "id required"), { status: 422 });
      }
      return Response.json(success(await deleteRetentionPolicy(actor, body.id)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/retention\.run$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      return Response.json(success(await runRetentionSweep(actor)));
    },
  },
  // KVKK m.10 — Privacy notices (aydınlatma & açık rıza) (launch-blocker L2)
  {
    method: "GET",
    pattern: /^\/api\/privacy_notice\.get$/,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const query = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as {
        kind: "aydinlatma" | "acik_riza";
        scope?: string;
      };
      return Response.json(success(await getActiveNotice(actor, query.kind, query.scope)));
    },
  },
  {
    method: "GET",
    pattern: /^\/api\/privacy_notice\.list$/,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const query = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as {
        kind?: "aydinlatma" | "acik_riza";
        scope?: string;
        includeInactive?: boolean;
      };
      return Response.json(success(await listNotices(actor, query ?? {})));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/privacy_notice\.create$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
        kind: "aydinlatma" | "acik_riza";
        scope?: string;
        title: string;
        body: string;
      };
      return Response.json(success(await createNotice(actor, body)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/privacy_notice\.update$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
        id: string;
        title?: string;
        body?: string;
        isActive?: boolean;
      };
      return Response.json(success(await updateNotice(actor, body)));
    },
  },
  // L5 — Processor registry CRUD
  {
    method: "GET",
    pattern: /^\/api\/processor\.list$/,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const query = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as {
        includeInactive?: boolean;
      };
      return Response.json(success(await listProcessors(actor, query?.includeInactive)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/processor\.create$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
        name: string;
        serviceKind: string;
        role: string;
        country?: string;
        region?: string;
        dpaRef?: string;
        transferBasis: string;
        standardContractType?: string;
        standardContractRef?: string;
        subprocessorChain?: Array<{
          name: string;
          country: string;
          role: string;
          transferBasis: string;
        }>;
      };
      return Response.json(success(await createProcessor(actor, body)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/processor\.update$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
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
        subprocessorChain?: Array<{
          name: string;
          country: string;
          role: string;
          transferBasis: string;
        }>;
        isActive?: boolean;
      };
      return Response.json(success(await updateProcessor(actor, body)));
    },
  },
  // KVKK consent management (Mode 2 production hardening)
  {
    method: "GET",
    pattern: /^\/api\/consent\.list$/,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const query = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as {
        subjectClientId?: string;
        scope?: string;
        granted?: boolean;
        includeRevoked?: boolean;
      };
      return Response.json(success(await listConsents(actor, (query as never) ?? {})));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/consent\.grant$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
        subjectClientId?: string;
        scope: string;
        textRef?: string;
      };
      return Response.json(success(await grantConsent(actor, body as never)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/consent\.revoke$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
        id: string;
      };
      return Response.json(success(await revokeConsent(actor, body)));
    },
  },
  // KVKK processing basis management (Mode 2 production hardening)
  {
    method: "GET",
    pattern: /^\/api\/processing_basis\.list$/,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const query = (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery as {
        purpose?: string;
        subjectClientId?: string;
        processorId?: string;
        includeRevoked?: boolean;
      };
      return Response.json(success(await listProcessingBasis(actor, query ?? {})));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/processing_basis\.create$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
        subjectClientId?: string;
        purpose: string;
        processorId?: string;
        legalBasis: string;
        transferBasis: string;
        dataRegion?: string;
        policyVersion: string;
        consentId?: string;
        validUntil?: string;
        notes?: string;
      };
      return Response.json(success(await createProcessingBasis(actor, body as never)));
    },
  },
  {
    method: "POST",
    pattern: /^\/api\/processing_basis\.revoke$/,
    permission: "admin:*" as PermissionScope,
    handler: async (req) => {
      const actor = actorFromRequest(req);
      const body = (req as AuthedRequest & { validatedBody?: unknown }).validatedBody as {
        id: string;
      };
      return Response.json(success(await revokeProcessingBasis(actor, body)));
    },
  },
];

// SPEC-002 §9.1 — Build handler registry from routes[] matched against routeRegistry.
// routeRegistry is the single source of truth for route metadata (pattern, permission, schema, public).
// handlerRegistry maps RPC method names to handler functions for the parity test.
export const handlerRegistry = new Map<string, RouteHandler>();
for (const r of routes) {
  const regEntry = routeRegistry.find(
    (rr) => rr.httpMethod === r.method && rr.pattern.source === r.pattern.source,
  );
  if (regEntry) {
    handlerRegistry.set(regEntry.method, r.handler);
  }
}

async function handleRequest(req: AuthedRequest): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;

  // Calendar feed — token-based auth, bypasses JWT auth (SPEC-009 §7)
  if (method === "GET" && /^\/calendar\/[^/]+\.ics$/.test(path)) {
    const token = path.replace("/calendar/", "").replace(".ics", "");
    try {
      const feed = await getCalendarFeed(token);
      return new Response(feed.ics, {
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Cache-Control": "private, max-age=300",
        },
      });
    } catch (err) {
      const { status, body } = handleError(err);
      return Response.json(body, { status });
    }
  }

  // SSE endpoint — SPEC-010 Part B (D26)
  // EventSource cannot set custom headers, so we accept the JWT from
  // the httpOnly cookie as a fallback to the Authorization header.
  if (method === "GET" && path === "/events") {
    try {
      let authCtx = await authMiddleware(req).catch(() => null);
      if (!authCtx) {
        // Try cookie-based auth for EventSource (can't set Authorization header)
        const cookieHeader = req.headers.get("cookie") ?? "";
        const cookies = Object.fromEntries(
          cookieHeader.split("; ").map((c) => {
            const [k, ...v] = c.split("=");
            return [k, v.join("=")];
          }),
        );
        const token = cookies["hukukai_access_token"];
        if (token) {
          try {
            const claims = await verifySessionJwt(token);
            authCtx = { claims };
          } catch {
            // Invalid cookie token
          }
        }
      }
      if (!authCtx) {
        return Response.json(error(ErrorCodes.UNAUTHENTICATED, "Authentication required"), {
          status: 401,
        });
      }

      const tenantId = authCtx.claims.tenant_id as string;
      const userId = authCtx.claims.sub as string;
      const lastEventId = req.headers.get("Last-Event-ID");

      const stream = new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          let eventId = Number.parseInt(lastEventId ?? "0", 10);

          const send = (event: WebEvent) => {
            eventId++;
            const id = String(eventId);
            const data = JSON.stringify(event);
            controller.enqueue(
              encoder.encode(`id: ${id}\nevent: ${event.type}\ndata: ${data}\n\n`),
            );
          };

          // Subscribe to events for this user+tenant
          const unsubscribe = eventHub.subscribe({
            tenantId,
            userId,
            emit: send,
          });

          // Send initial ping to confirm connection
          send({ type: "ping" });

          // Heartbeat ping every 25s (SPEC-010 §B3)
          const heartbeatInterval = setInterval(() => {
            try {
              send({ type: "ping" });
            } catch {
              // Stream closed
            }
          }, 25_000);

          // Cleanup on cancel
          req.signal?.addEventListener("abort", () => {
            clearInterval(heartbeatInterval);
            unsubscribe();
            try {
              controller.close();
            } catch {
              // Already closed
            }
          });
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
    } catch (err) {
      if (err instanceof AuthError) {
        return Response.json(error(err.code, err.message), { status: 401 });
      }
      throw err;
    }
  }

  // Local storage adapter endpoints. Production S3/R2 adapters should return real signed URLs.
  if (
    (method === "PUT" && path === "/api/storage.upload") ||
    (method === "GET" && path === "/api/storage.download")
  ) {
    try {
      const key = url.searchParams.get("key") ?? "";
      const exp = url.searchParams.get("exp") ?? "";
      const sig = url.searchParams.get("sig") ?? "";
      if (!key || !verifyStorageSignature(key, exp, sig)) {
        return Response.json(error(ErrorCodes.FORBIDDEN, "Invalid or expired storage URL"), {
          status: 403,
        });
      }

      const storage = getStorage();
      if (method === "PUT") {
        const bytes = new Uint8Array(await req.arrayBuffer());
        await storage.putBytes(key, bytes);
        return Response.json(success({ key, byteSize: bytes.byteLength }));
      }

      if (!(await storage.exists(key))) {
        return Response.json(error(ErrorCodes.NOT_FOUND, "Object not found"), { status: 404 });
      }

      return new Response(Buffer.from(await storage.getBytes(key)), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Cache-Control": "private, max-age=300",
        },
      });
    } catch (err) {
      if (err instanceof AuthError) {
        const status = err.code === "UNAUTHENTICATED" ? 401 : 403;
        return Response.json(error(err.code, err.message), { status });
      }
      const { status, body } = handleError(err);
      return Response.json(body, { status });
    }
  }

  // Find matching route from the single source of truth (routeRegistry)
  const route = routeRegistry.find((r) => r.httpMethod === method && r.pattern.test(path));
  const handler = route ? handlerRegistry.get(route.method) : undefined;

  if (!route || !handler) {
    return Response.json(error(ErrorCodes.NOT_FOUND, `No route for ${method} ${path}`), {
      status: 404,
    });
  }

  // Auth check — skip for public routes
  if (!route.public) {
    try {
      const authCtx = await authMiddleware(req);
      if (authCtx) {
        req.auth = authCtx;

        // Permission check
        if (route.permission && !hasPermission(authCtx.claims, route.permission)) {
          return Response.json(
            error(ErrorCodes.FORBIDDEN, `Missing permission: ${route.permission}`),
            { status: 403 },
          );
        }
      }
    } catch (err) {
      if (err instanceof AuthError) {
        const status = err.code === "UNAUTHENTICATED" ? 401 : 403;
        return Response.json(error(err.code, err.message), { status });
      }
      throw err;
    }
  }

  // Rate limit check (SPEC-007 §4, D28) — per-tenant/user/IP token bucket
  const rateLimitResult = checkRateLimit(path, {
    tenantId: req.auth?.claims.tenant_id,
    userId: req.auth?.claims.sub,
    ip: extractIp(req),
  });
  if (!rateLimitResult.allowed) {
    return rateLimitResponse(rateLimitResult.retryAfterSec);
  }

  // Pre-validate request body against contract schema (D11)
  if (method === "POST" && route.requestSchema) {
    const schema = route.requestSchema;
    if (schema) {
      try {
        const body = await req.json().catch(() => ({}));
        const validated = validateWithSchema(schema, body);
        // Attach validated body to request for handler use
        (req as AuthedRequest & { validatedBody?: unknown }).validatedBody = validated;
      } catch (err) {
        const { status, body } = handleError(err);
        return Response.json(body, { status });
      }
    }
  }

  // Pre-validate GET query params against contract schema
  if (method === "GET" && route.requestSchema) {
    const schema = route.requestSchema;
    if (schema) {
      try {
        const rawQuery = paramsObject(req);
        // Coerce numeric strings to numbers for Zod schemas that expect number types
        const query: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(rawQuery)) {
          if (/^\d+$/.test(value)) {
            query[key] = Number(value);
          } else if (value === "true") {
            query[key] = true;
          } else if (value === "false") {
            query[key] = false;
          } else {
            query[key] = value;
          }
        }
        const validated = validateWithSchema(schema, query);
        (req as AuthedRequest & { validatedQuery?: unknown }).validatedQuery = validated;
      } catch (err) {
        const { status, body } = handleError(err);
        return Response.json(body, { status });
      }
    }
  }

  // Execute handler
  try {
    return await handler(req);
  } catch (err) {
    const { status, body } = handleError(err);
    return Response.json(body, { status });
  }
}

// Validate provider configuration at startup
const _startupReport = validateProductionConfig();
logProductionConfigReport(_startupReport);
if (_startupReport.blockingIssues.length > 0) {
  console.error("[config] Refusing to start — fix blocking issues before Mode 2 startup.");
  process.exit(1);
}

Bun.serve({
  port,
  fetch(req: AuthedRequest) {
    return handleRequest(req);
  },
});

// Start Postgres LISTEN/NOTIFY bridge for worker→api events (SPEC-010 §B3)
startNotifyListener().catch((err) => {
  console.error("[api] Failed to start LISTEN/NOTIFY bridge:", err);
});

console.log(`HukukAI API listening on http://localhost:${port}`);
