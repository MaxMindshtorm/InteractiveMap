CREATE TABLE IF NOT EXISTS floors (
    id bigserial PRIMARY KEY,
    number bigint NOT NULL UNIQUE,
    name varchar(50) NOT NULL,
    image_path varchar(255) NOT NULL
);
CREATE TABLE IF NOT EXISTS nodes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    floor_id bigint NOT NULL REFERENCES floors(number) ON DELETE CASCADE,
    name varchar(100) NOT NULL,
    type varchar(20) NOT NULL,
    x numeric NOT NULL,
    y numeric NOT NULL,
    created_at timestamptz DEFAULT now(),
    triage varchar(20), care_type varchar(20), patient_category varchar(20)
);
CREATE TABLE IF NOT EXISTS edges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    node_a_id uuid NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
    node_b_id uuid NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
    weight numeric NOT NULL
);
CREATE TABLE IF NOT EXISTS specialists (
    id bigserial PRIMARY KEY,
    cabinet text NOT NULL,
    last_name text NOT NULL,
    first_name text NOT NULL,
    middle_name text NOT NULL,
    specialty text NOT NULL
);
CREATE TABLE IF NOT EXISTS admins (
    id bigserial PRIMARY KEY,
    role text NOT NULL UNIQUE,
    password_hash text NOT NULL
);
