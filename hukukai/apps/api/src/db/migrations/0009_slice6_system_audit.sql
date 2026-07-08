ALTER TABLE "audit_event" ALTER COLUMN "tenant_id" DROP NOT NULL;--> statement-breakpoint

DROP POLICY IF EXISTS audit_event_system_rows ON audit_event;--> statement-breakpoint
DROP POLICY IF EXISTS audit_event_system_select ON audit_event;--> statement-breakpoint
DROP POLICY IF EXISTS audit_event_system_insert ON audit_event;--> statement-breakpoint
CREATE POLICY audit_event_system_select ON audit_event
  FOR SELECT USING (tenant_id IS NULL);--> statement-breakpoint
CREATE POLICY audit_event_system_insert ON audit_event
  FOR INSERT
  WITH CHECK (tenant_id IS NULL);--> statement-breakpoint
