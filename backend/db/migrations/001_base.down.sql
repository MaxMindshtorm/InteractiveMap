DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM admins) OR EXISTS (SELECT 1 FROM specialists) OR
       EXISTS (SELECT 1 FROM edges) OR EXISTS (SELECT 1 FROM nodes) OR EXISTS (SELECT 1 FROM floors)
    THEN RAISE EXCEPTION 'Base migration rollback requires empty tables and a verified backup'; END IF;
END $$;
DROP TABLE IF EXISTS admins;
DROP TABLE IF EXISTS specialists;
DROP TABLE IF EXISTS edges;
DROP TABLE IF EXISTS nodes;
DROP TABLE IF EXISTS floors;
