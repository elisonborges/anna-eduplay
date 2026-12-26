BEGIN;
CREATE SCHEMA IF NOT EXISTS eduplay;
REVOKE ALL ON SCHEMA eduplay FROM PUBLIC;
CREATE TABLE IF NOT EXISTS eduplay.library_versions(
 organization_id uuid NOT NULL,
 author_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object' AND octet_length(snapshot::text)<=2097152),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,author_id,revision)
);
REVOKE ALL ON eduplay.library_versions FROM PUBLIC,anna_central_runtime;
ALTER TABLE eduplay.library_versions ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION eduplay.read_library(p_org uuid,p_author uuid)
RETURNS TABLE(revision bigint,snapshot jsonb,created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,eduplay AS $$
 SELECT revision,snapshot,created_at FROM eduplay.library_versions WHERE organization_id=p_org AND author_id=p_author ORDER BY revision DESC LIMIT 1
$$;
CREATE OR REPLACE FUNCTION eduplay.append_library(p_org uuid,p_author uuid,p_expected bigint,p_snapshot jsonb)
RETURNS TABLE(result text,revision bigint,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,eduplay AS $$
DECLARE last_revision bigint; last_snapshot jsonb; last_created timestamptz;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||':'||p_author::text,0));
 SELECT lv.revision,lv.snapshot,lv.created_at INTO last_revision,last_snapshot,last_created FROM eduplay.library_versions lv
 WHERE lv.organization_id=p_org AND lv.author_id=p_author ORDER BY lv.revision DESC LIMIT 1;
 last_revision:=COALESCE(last_revision,0);
 IF last_revision>0 AND last_snapshot=p_snapshot THEN RETURN QUERY SELECT 'unchanged'::text,last_revision,last_created; RETURN; END IF;
 IF p_expected<>last_revision THEN RETURN QUERY SELECT 'conflict'::text,last_revision,last_created; RETURN; END IF;
 INSERT INTO eduplay.library_versions(organization_id,author_id,revision,snapshot) VALUES(p_org,p_author,last_revision+1,p_snapshot)
 RETURNING library_versions.revision,library_versions.created_at INTO last_revision,last_created;
 RETURN QUERY SELECT 'saved'::text,last_revision,last_created;
END $$;
REVOKE ALL ON FUNCTION eduplay.read_library(uuid,uuid),eduplay.append_library(uuid,uuid,bigint,jsonb) FROM PUBLIC;
GRANT USAGE ON SCHEMA eduplay TO anna_central_runtime;
GRANT EXECUTE ON FUNCTION eduplay.read_library(uuid,uuid),eduplay.append_library(uuid,uuid,bigint,jsonb) TO anna_central_runtime;
COMMIT;
