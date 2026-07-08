import { aiModule } from "./ai";
import { auditModule } from "./audit";
import { complianceModule } from "./compliance";
import { deadlinesModule } from "./deadlines";
import { documentsModule } from "./documents";
import { financeModule } from "./finance";
import { identityModule } from "./identity";
import { jobsModule } from "./jobs";
import { kararlarModule } from "./kararlar";
import { mattersModule } from "./matters";
import { notificationsModule } from "./notifications";
import { observabilityModule } from "./observability";
import { onboardingModule } from "./onboarding";
import { operationsModule } from "./operations";
import { reportsModule } from "./reports";
import { templatesModule } from "./templates";
import { transcriptionModule } from "./transcription";
import { uyapModule } from "./uyap";
import { viewerModule } from "./viewer";

export const apiModuleRegistry = [
  identityModule,
  mattersModule,
  documentsModule,
  uyapModule,
  aiModule,
  kararlarModule,
  financeModule,
  auditModule,
  jobsModule,
  notificationsModule,
  viewerModule,
  onboardingModule,
  templatesModule,
  deadlinesModule,
  transcriptionModule,
  operationsModule,
  observabilityModule,
  complianceModule,
  reportsModule,
] as const;

export type ApiModuleName = (typeof apiModuleRegistry)[number]["name"];
