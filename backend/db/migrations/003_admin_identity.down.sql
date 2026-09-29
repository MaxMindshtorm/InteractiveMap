DROP INDEX IF EXISTS admins_name_unique;
ALTER TABLE admins DROP COLUMN IF EXISTS credential_version;
UPDATE admins SET role = name;
ALTER TABLE admins ADD CONSTRAINT admins_role_key UNIQUE(role);
ALTER TABLE admins DROP COLUMN IF EXISTS name;
