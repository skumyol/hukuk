CREATE TYPE "public"."court_source" AS ENUM('yargitay', 'danistay', 'aym', 'emsal', 'uyusmazlik', 'bedesten');--> statement-breakpoint
CREATE TABLE "deadline_override" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"deadline_id" uuid NOT NULL,
	"override_kind" "deadline_override_kind" NOT NULL,
	"old_value" text,
	"new_value" text NOT NULL,
	"reason" text NOT NULL,
	"legal_basis" text,
	"before_due_date" date NOT NULL,
	"after_due_date" date NOT NULL,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"body" text NOT NULL,
	"variables" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"jurisdiction" text,
	"version" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"lawyer_reviewed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legal_deadline_rule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_key" text NOT NULL,
	"jurisdiction" "jurisdiction" NOT NULL,
	"procedure_type" text,
	"trigger_event" "trigger_event" NOT NULL,
	"duration_value" integer NOT NULL,
	"duration_unit" "duration_unit" NOT NULL,
	"counting_method" "counting_method" NOT NULL,
	"trigger_day_included" boolean DEFAULT false NOT NULL,
	"last_day_holiday_policy" text DEFAULT 'roll_forward' NOT NULL,
	"judicial_vacation_policy" "judicial_vacation_policy" NOT NULL,
	"legal_basis" text NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"exceptions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "rule_status" DEFAULT 'draft' NOT NULL,
	"requires_lawyer_review" boolean DEFAULT true NOT NULL,
	"confidence_level" "confidence_level" DEFAULT 'lawyer_draft' NOT NULL,
	"source_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legal_holiday_calendar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"name" text NOT NULL,
	"type" "holiday_type" NOT NULL,
	"year" smallint NOT NULL,
	"source_ref" text
);
--> statement-breakpoint
CREATE TABLE "pinned_precedent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"matter_id" uuid,
	"decision_id" text NOT NULL,
	"court" "court_source" NOT NULL,
	"daire" text,
	"date" text,
	"esas_no" text,
	"karar_no" text,
	"snippet" text NOT NULL,
	"source_url" text,
	"pinned_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"legal_hold" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deadline" ADD COLUMN "rule_version_id" uuid;--> statement-breakpoint
ALTER TABLE "deadline" ADD COLUMN "compute_steps" jsonb;--> statement-breakpoint
ALTER TABLE "deadline" ADD COLUMN "warnings" jsonb;--> statement-breakpoint
ALTER TABLE "deadline" ADD COLUMN "is_overridden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "document_chunk" ADD COLUMN "audio_start_sec" numeric(10, 3);--> statement-breakpoint
ALTER TABLE "document_chunk" ADD COLUMN "audio_end_sec" numeric(10, 3);--> statement-breakpoint
ALTER TABLE "deadline_override" ADD CONSTRAINT "deadline_override_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deadline_override" ADD CONSTRAINT "deadline_override_deadline_id_deadline_id_fk" FOREIGN KEY ("deadline_id") REFERENCES "public"."deadline"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deadline_override" ADD CONSTRAINT "deadline_override_actor_user_id_app_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_template" ADD CONSTRAINT "document_template_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_precedent" ADD CONSTRAINT "pinned_precedent_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_precedent" ADD CONSTRAINT "pinned_precedent_matter_id_matter_id_fk" FOREIGN KEY ("matter_id") REFERENCES "public"."matter"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_precedent" ADD CONSTRAINT "pinned_precedent_pinned_by_user_id_app_user_id_fk" FOREIGN KEY ("pinned_by_user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deadline_override_tenant_deadline_idx" ON "deadline_override" USING btree ("tenant_id","deadline_id");--> statement-breakpoint
CREATE INDEX "document_template_tenant_category_idx" ON "document_template" USING btree ("tenant_id","category");--> statement-breakpoint
CREATE INDEX "legal_deadline_rule_juris_rule_trigger_idx" ON "legal_deadline_rule" USING btree ("jurisdiction","rule_key","trigger_event");--> statement-breakpoint
CREATE INDEX "legal_deadline_rule_effective_idx" ON "legal_deadline_rule" USING btree ("effective_from","effective_to");--> statement-breakpoint
CREATE INDEX "legal_holiday_calendar_date_idx" ON "legal_holiday_calendar" USING btree ("date");--> statement-breakpoint
CREATE INDEX "legal_holiday_calendar_year_type_idx" ON "legal_holiday_calendar" USING btree ("year","type");--> statement-breakpoint
CREATE INDEX "pinned_precedent_tenant_court_idx" ON "pinned_precedent" USING btree ("tenant_id","court");--> statement-breakpoint
CREATE INDEX "pinned_precedent_tenant_matter_idx" ON "pinned_precedent" USING btree ("tenant_id","matter_id");--> statement-breakpoint
CREATE INDEX "pinned_precedent_tenant_decision_idx" ON "pinned_precedent" USING btree ("tenant_id","decision_id");--> statement-breakpoint
CREATE INDEX "mevzuat_cache_title_article_no_idx" ON "mevzuat_cache" USING btree ("title","article_no");