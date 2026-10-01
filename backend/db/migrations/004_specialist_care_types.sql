ALTER TABLE nodes ALTER COLUMN care_type TYPE varchar(32);
ALTER TABLE nodes DROP CONSTRAINT IF EXISTS nodes_care_type_check;
ALTER TABLE nodes ADD CONSTRAINT nodes_care_type_check
    CHECK (COALESCE(care_type, '') IN ('','red','green','blue','purple','pediatrics','radiology','functional_diagnostics'));
