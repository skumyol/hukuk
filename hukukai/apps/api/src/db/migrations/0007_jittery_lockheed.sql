CREATE TYPE "public"."template_risk_level" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."template_status" AS ENUM('draft_internal', 'lawyer_review_pending', 'lawyer_reviewed', 'active', 'deprecated', 'archived');--> statement-breakpoint
ALTER TYPE "public"."job_kind" ADD VALUE 'holiday_sync';--> statement-breakpoint
ALTER TABLE "document_template" ADD COLUMN "risk_level" "template_risk_level" DEFAULT 'high' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_template" ADD COLUMN "schema" jsonb DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "document_template" ADD COLUMN "status" "template_status" DEFAULT 'draft_internal' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_template" ADD COLUMN "reviewing_lawyer" jsonb;--> statement-breakpoint
ALTER TABLE "document_template" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "legal_holiday_calendar" ADD CONSTRAINT "legal_holiday_calendar_date_unique" UNIQUE("date");