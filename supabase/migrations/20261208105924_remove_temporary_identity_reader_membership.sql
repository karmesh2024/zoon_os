-- ZOON 007: Remove administrative membership from the PostgreSQL application role.
--
-- This is a defensive cleanup after the 006 reader role is created. The
-- identity reader remains NOLOGIN and must be granted only to its dedicated
-- runtime login principal when that credential is provisioned.
revoke zoon_identity_reader from postgres;
