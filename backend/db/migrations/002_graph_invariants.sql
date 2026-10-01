ALTER TABLE edges ADD COLUMN IF NOT EXISTS kind varchar(20) NOT NULL DEFAULT 'walk';
ALTER TABLE edges ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

DO $$ DECLARE bad text; BEGIN
    SELECT string_agg(e.id::text, ', ') INTO bad FROM edges e
      JOIN nodes a ON a.id=e.node_a_id JOIN nodes b ON b.id=e.node_b_id
      WHERE a.floor_id <> b.floor_id AND NOT (a.type=b.type AND a.type IN ('stairs','elevator'));
    IF bad IS NOT NULL THEN RAISE EXCEPTION 'Invalid cross-floor edges: %', bad; END IF;
END $$;
UPDATE edges e SET kind = a.type FROM nodes a, nodes b
 WHERE a.id=e.node_a_id AND b.id=e.node_b_id AND a.floor_id<>b.floor_id;

DO $$ DECLARE bad text; BEGIN
    SELECT string_agg(e1.id::text || '/' || e2.id::text, ', ') INTO bad
      FROM edges e1 JOIN edges e2 ON e1.node_a_id=e2.node_b_id AND e1.node_b_id=e2.node_a_id AND e1.id<e2.id
     WHERE e1.weight<>e2.weight OR e1.kind<>e2.kind OR e1.is_active<>e2.is_active;
    IF bad IS NOT NULL THEN RAISE EXCEPTION 'Conflicting reverse edges: %', bad; END IF;
END $$;
DELETE FROM edges e1 USING edges e2
 WHERE e1.node_a_id=e2.node_b_id AND e1.node_b_id=e2.node_a_id AND e1.id>e2.id;

ALTER TABLE nodes ADD CONSTRAINT nodes_coordinates_check CHECK (x BETWEEN 0 AND 100 AND y BETWEEN 0 AND 100);
ALTER TABLE nodes ADD CONSTRAINT nodes_type_check CHECK (type IN ('cabinet','reception','exit','turn','stairs','elevator'));
ALTER TABLE nodes ADD CONSTRAINT nodes_triage_check CHECK (COALESCE(triage,'') IN ('','red','yellow','green'));
ALTER TABLE nodes ADD CONSTRAINT nodes_care_type_check CHECK (COALESCE(care_type,'') IN ('','red','green','blue','purple'));
ALTER TABLE nodes ADD CONSTRAINT nodes_patient_category_check CHECK (COALESCE(patient_category,'') IN ('','adult','child'));
ALTER TABLE edges ADD CONSTRAINT edges_weight_check CHECK (weight > 0 AND weight::text NOT IN ('NaN','Infinity','-Infinity'));
ALTER TABLE edges ADD CONSTRAINT edges_no_self_check CHECK (node_a_id <> node_b_id);
ALTER TABLE edges ADD CONSTRAINT edges_kind_check CHECK (kind IN ('walk','stairs','elevator'));
CREATE UNIQUE INDEX edges_undirected_unique ON edges (LEAST(node_a_id,node_b_id), GREATEST(node_a_id,node_b_id));
CREATE INDEX IF NOT EXISTS edges_node_a_lookup ON edges(node_a_id);
CREATE INDEX IF NOT EXISTS edges_node_b_lookup ON edges(node_b_id);
CREATE INDEX IF NOT EXISTS nodes_floor_lookup ON nodes(floor_id);

CREATE FUNCTION validate_edge_portals() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a_floor bigint; b_floor bigint; a_type text; b_type text;
BEGIN
    SELECT floor_id, type INTO a_floor, a_type FROM nodes WHERE id=NEW.node_a_id;
    SELECT floor_id, type INTO b_floor, b_type FROM nodes WHERE id=NEW.node_b_id;
    IF a_floor=b_floor AND NEW.kind<>'walk' THEN
        RAISE EXCEPTION USING ERRCODE='P2001', MESSAGE='Same-floor edge must be walk';
    ELSIF a_floor<>b_floor AND NOT (NEW.kind IN ('stairs','elevator') AND a_type=NEW.kind AND b_type=NEW.kind) THEN
        RAISE EXCEPTION USING ERRCODE='P2001', MESSAGE='Cross-floor edge requires matching portals';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER edges_portal_guard BEFORE INSERT OR UPDATE ON edges FOR EACH ROW EXECUTE FUNCTION validate_edge_portals();

CREATE FUNCTION validate_node_portals() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM edges e JOIN nodes a ON a.id=e.node_a_id JOIN nodes b ON b.id=e.node_b_id
        WHERE (e.node_a_id=NEW.id OR e.node_b_id=NEW.id)
          AND ((a.floor_id=b.floor_id AND e.kind<>'walk') OR
               (a.floor_id<>b.floor_id AND NOT (e.kind IN ('stairs','elevator') AND a.type=e.kind AND b.type=e.kind)))
    ) THEN RAISE EXCEPTION USING ERRCODE='P2001', MESSAGE='Node change would invalidate an edge'; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER nodes_portal_guard AFTER UPDATE OF floor_id, type ON nodes FOR EACH ROW EXECUTE FUNCTION validate_node_portals();

ALTER TABLE specialists ADD COLUMN IF NOT EXISTS node_id uuid;
DO $$ DECLARE bad text; BEGIN
    SELECT string_agg(s.id::text || ':' || s.cabinet, ', ') INTO bad FROM specialists s
    LEFT JOIN nodes n ON n.name=s.cabinet AND n.type='cabinet'
    GROUP BY s.id, s.cabinet HAVING count(n.id)<>1 LIMIT 1;
    IF bad IS NOT NULL THEN RAISE EXCEPTION 'Ambiguous specialist cabinet mapping: %', bad; END IF;
END $$;
UPDATE specialists s SET node_id=n.id FROM nodes n WHERE n.name=s.cabinet AND n.type='cabinet';
ALTER TABLE specialists ALTER COLUMN node_id SET NOT NULL;
ALTER TABLE specialists ADD CONSTRAINT specialists_node_fk FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE CASCADE;
DROP INDEX IF EXISTS idx_specialists_cabinet;
ALTER TABLE specialists DROP COLUMN cabinet;
CREATE INDEX IF NOT EXISTS specialists_node_lookup ON specialists(node_id);
