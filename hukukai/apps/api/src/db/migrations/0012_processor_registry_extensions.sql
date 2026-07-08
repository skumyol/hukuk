-- L3/L5 — Add standard_contract_type, standard_contract_ref, subprocessor_chain to processor_registry
-- Per counsel review: populate processor_registry with standard_contract_type for KVKK m.9 compliance

ALTER TABLE "processor_registry"
  ADD COLUMN IF NOT EXISTS "standard_contract_type" text,
  ADD COLUMN IF NOT EXISTS "standard_contract_ref" text,
  ADD COLUMN IF NOT EXISTS "subprocessor_chain" jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Seed default global processor entries (tenant_id = NULL = system defaults)
-- These are the processors HukukAI uses across all tenants

INSERT INTO "processor_registry" ("tenant_id", "name", "service_kind", "role", "country", "region", "dpa_ref", "transfer_basis", "standard_contract_type", "standard_contract_ref", "subprocessor_chain", "is_active")
VALUES
  (
    NULL, 'OpenAI', 'llm', 'processor', 'US', 'eu',
    'DPA pending — L3/L4 blocker',
    'standard_contract_controller_to_processor',
    'KVKK Board SCC Controller-to-Processor',
    'To be signed — L4 blocker',
    '[{"name":"Microsoft Azure","country":"eu","role":"hosting","transferBasis":"standard_contract_processor_to_processor"}]'::jsonb,
    true
  ),
  (
    NULL, 'Azure AI Document Intelligence', 'ocr', 'processor', 'eu', 'eu',
    'DPA pending — L3/L4 blocker',
    'standard_contract_controller_to_processor',
    'KVKK Board SCC Controller-to-Processor',
    'To be signed — L4 blocker',
    '[]'::jsonb,
    true
  ),
  (
    NULL, 'Hetzner Online GmbH', 'hosting', 'processor', 'DE', 'eu',
    'DPA pending — L3/L4 blocker',
    'standard_contract_controller_to_processor',
    'KVKK Board SCC Controller-to-Processor',
    'To be signed — L4 blocker',
    '[]'::jsonb,
    true
  ),
  (
    NULL, 'Postmark', 'email', 'processor', 'US', 'eu',
    'DPA pending — L3/L4 blocker',
    'standard_contract_controller_to_processor',
    'KVKK Board SCC Controller-to-Processor',
    'To be signed — L4 blocker',
    '[{"name":"AWS","country":"US","role":"hosting","transferBasis":"standard_contract_processor_to_processor"}]'::jsonb,
    true
  ),
  (
    NULL, 'Ory (Kratos)', 'auth', 'processor', 'US', 'eu',
    'DPA pending — L3/L4 blocker',
    'standard_contract_controller_to_processor',
    'KVKK Board SCC Controller-to-Processor',
    'To be signed — L4 blocker',
    '[]'::jsonb,
    true
  )
ON CONFLICT DO NOTHING;
