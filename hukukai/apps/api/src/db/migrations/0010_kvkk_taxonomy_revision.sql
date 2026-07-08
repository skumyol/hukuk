-- KVKK taxonomy revision per counsel review (docs/legal/kvkk-counsel-review.md)
-- Update consent_scope, legal_basis, and transfer_basis enums

-- consent_scope: replace old values with new granular scopes
ALTER TYPE "consent_scope" ADD VALUE IF NOT EXISTS 'cloud_ai_processing';
ALTER TYPE "consent_scope" ADD VALUE IF NOT EXISTS 'cloud_ai_cross_border_transfer';
ALTER TYPE "consent_scope" ADD VALUE IF NOT EXISTS 'cloud_ocr_processing';
ALTER TYPE "consent_scope" ADD VALUE IF NOT EXISTS 'cloud_ocr_cross_border_transfer';
ALTER TYPE "consent_scope" ADD VALUE IF NOT EXISTS 'cloud_storage_cross_border_transfer';
ALTER TYPE "consent_scope" ADD VALUE IF NOT EXISTS 'special_category_processing';
ALTER TYPE "consent_scope" ADD VALUE IF NOT EXISTS 'product_analytics_optional';

-- legal_basis: add new KVKK m.5/m.6 bases per counsel review
ALTER TYPE "legal_basis" ADD VALUE IF NOT EXISTS 'law_explicitly_provided';
ALTER TYPE "legal_basis" ADD VALUE IF NOT EXISTS 'vital_interests';
ALTER TYPE "legal_basis" ADD VALUE IF NOT EXISTS 'made_public_by_data_subject';
ALTER TYPE "legal_basis" ADD VALUE IF NOT EXISTS 'special_category_explicit_consent';
ALTER TYPE "legal_basis" ADD VALUE IF NOT EXISTS 'special_category_legal_basis';
ALTER TYPE "legal_basis" ADD VALUE IF NOT EXISTS 'not_personal_data';
ALTER TYPE "legal_basis" ADD VALUE IF NOT EXISTS 'other_do_not_use_without_legal_review';

-- transfer_basis: add granular standard contract types and m.9 exceptions per counsel review
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'not_personal_data';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'adequacy_decision';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'standard_contract_controller_to_controller';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'standard_contract_controller_to_processor';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'standard_contract_processor_to_processor';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'standard_contract_processor_to_controller';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'undertaking_board_permission';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'public_body_agreement_board_permission';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'exceptional_explicit_consent_informed_risks';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'exceptional_contract_with_data_subject';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'exceptional_contract_for_data_subject_benefit';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'exceptional_overriding_public_interest';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'exceptional_claims';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'exceptional_vital_interests';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'exceptional_public_register';
ALTER TYPE "transfer_basis" ADD VALUE IF NOT EXISTS 'other_do_not_use_without_legal_review';

-- Migrate existing data from old enum values to new ones
UPDATE "consent_record" SET scope = 'cloud_ai_processing' WHERE scope = 'cloud_ai';
UPDATE "consent_record" SET scope = 'cloud_ocr_processing' WHERE scope = 'cloud_ocr';
UPDATE "consent_record" SET scope = 'cloud_storage_cross_border_transfer' WHERE scope = 'data_processing';

UPDATE "processing_basis_record" SET "legal_basis" = 'made_public_by_data_subject' WHERE "legal_basis" = 'public_data';
UPDATE "processing_basis_record" SET "legal_basis" = 'other_do_not_use_without_legal_review' WHERE "legal_basis" = 'other';

UPDATE "processing_basis_record" SET "transfer_basis" = 'adequacy_decision' WHERE "transfer_basis" = 'adequacy';
UPDATE "processing_basis_record" SET "transfer_basis" = 'standard_contract_controller_to_processor' WHERE "transfer_basis" = 'standard_contract';
UPDATE "processing_basis_record" SET "transfer_basis" = 'undertaking_board_permission' WHERE "transfer_basis" = 'undertaking';
UPDATE "processing_basis_record" SET "transfer_basis" = 'other_do_not_use_without_legal_review' WHERE "transfer_basis" = 'other_safeguard';

UPDATE "processor_registry" SET "transfer_basis" = 'adequacy_decision' WHERE "transfer_basis" = 'adequacy';
UPDATE "processor_registry" SET "transfer_basis" = 'standard_contract_controller_to_processor' WHERE "transfer_basis" = 'standard_contract';
UPDATE "processor_registry" SET "transfer_basis" = 'undertaking_board_permission' WHERE "transfer_basis" = 'undertaking';
UPDATE "processor_registry" SET "transfer_basis" = 'other_do_not_use_without_legal_review' WHERE "transfer_basis" = 'other_safeguard';
