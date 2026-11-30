-- Änderungsprotokoll ist nur anfügbar (CLAUDE.md, GoBD). SQLite-spezifisch (D-032).
-- PostgreSQL-Gegenstück: CREATE FUNCTION audit_log_append_only() RETURNS trigger AS
--   $$ BEGIN RAISE EXCEPTION 'audit_log is append-only'; END $$ LANGUAGE plpgsql;
--   CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON audit_log
--   FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();
CREATE TRIGGER `audit_log_no_update` BEFORE UPDATE ON `audit_log`
BEGIN
  SELECT RAISE(ABORT, 'audit_log is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `audit_log_no_delete` BEFORE DELETE ON `audit_log`
BEGIN
  SELECT RAISE(ABORT, 'audit_log is append-only');
END;
