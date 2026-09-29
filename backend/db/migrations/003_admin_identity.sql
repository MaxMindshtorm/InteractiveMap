ALTER TABLE admins ADD COLUMN IF NOT EXISTS name text;
UPDATE admins SET name = role WHERE name IS NULL;
ALTER TABLE admins ALTER COLUMN name SET NOT NULL;
ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_role_key;
UPDATE admins SET role = 'admin';
CREATE UNIQUE INDEX IF NOT EXISTS admins_name_unique ON admins(name);
ALTER TABLE admins ADD COLUMN IF NOT EXISTS credential_version bigint NOT NULL DEFAULT 1;
