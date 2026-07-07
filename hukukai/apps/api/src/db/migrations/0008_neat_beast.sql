ALTER TYPE "public"."job_kind" ADD VALUE 'tenant_export';--> statement-breakpoint
ALTER TYPE "public"."job_kind" ADD VALUE 'tenant_shred';--> statement-breakpoint
ALTER TYPE "public"."job_kind" ADD VALUE 'retention_sweep';