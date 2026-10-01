DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM nodes WHERE care_type IN ('pediatrics','radiology','functional_diagnostics')) THEN
        RAISE EXCEPTION 'Cannot rollback care type migration while new care types are in use';
    END IF;
END $$;
ALTER TABLE nodes DROP CONSTRAINT IF EXISTS nodes_care_type_check;
ALTER TABLE nodes ALTER COLUMN care_type TYPE varchar(20);
ALTER TABLE nodes ADD CONSTRAINT nodes_care_type_check
    CHECK (COALESCE(care_type, '') IN ('','red','green','blue','purple'));
