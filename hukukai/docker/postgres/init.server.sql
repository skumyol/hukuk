-- Postgres init: enable extensions required by SPEC-001 §3
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;

-- Kratos uses its own database; create it here so init runs once
CREATE DATABASE kratos;

-- The POSTGRES_USER (hukukai) is a superuser by default, which bypasses RLS.
-- Create a separate app role without SUPERUSER or BYPASSRLS for the application.
-- Migrations run as hukukai (superuser); the app connects as hukukai_app.
CREATE ROLE hukukai_app WITH LOGIN PASSWORD 'nakpgHHAuH3qo3LlqXIAITAh7l78igw' NOSUPERUSER NOBYPASSRLS;
GRANT ALL PRIVILEGES ON DATABASE hukukai TO hukukai_app;
