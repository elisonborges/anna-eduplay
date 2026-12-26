\set ON_ERROR_STOP on
CREATE ROLE anna_central_runtime NOLOGIN;
\i migrations/003_institutional_library.sql
DO $$
BEGIN
 IF has_table_privilege('anna_central_runtime','eduplay.library_versions','SELECT') OR has_table_privilege('anna_central_runtime','eduplay.library_versions','INSERT') OR has_table_privilege('anna_central_runtime','eduplay.library_versions','UPDATE') OR has_table_privilege('anna_central_runtime','eduplay.library_versions','DELETE') THEN RAISE EXCEPTION 'runtime direct access'; END IF;
 IF NOT has_function_privilege('anna_central_runtime','eduplay.read_library(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'runtime cannot read'; END IF;
END $$;
SET ROLE anna_central_runtime;
DO $$
DECLARE a uuid:='00000000-0000-0000-0000-000000000001'; b uuid:='00000000-0000-0000-0000-000000000002'; u uuid:='00000000-0000-0000-0000-000000000003'; v uuid:='00000000-0000-0000-0000-000000000004'; r record; s jsonb:='{"quizzes":[],"questions":[],"draft":null}'; t jsonb:='{"quizzes":[],"questions":[],"draft":{"title":"synthetic"}}';
BEGIN
 SELECT * INTO r FROM eduplay.append_library(a,u,0,s); IF r.result<>'saved' OR r.revision<>1 THEN RAISE EXCEPTION 'first'; END IF;
 SELECT * INTO r FROM eduplay.append_library(a,u,0,s); IF r.result<>'unchanged' OR r.revision<>1 THEN RAISE EXCEPTION 'retry'; END IF;
 SELECT * INTO r FROM eduplay.append_library(a,u,0,t); IF r.result<>'conflict' OR r.revision<>1 THEN RAISE EXCEPTION 'conflict'; END IF;
 SELECT * INTO r FROM eduplay.append_library(a,u,1,t); IF r.result<>'saved' OR r.revision<>2 THEN RAISE EXCEPTION 'second version'; END IF;
 SELECT * INTO r FROM eduplay.read_library(a,u); IF r.snapshot<>t OR r.revision<>2 THEN RAISE EXCEPTION 'read'; END IF;
 IF EXISTS(SELECT 1 FROM eduplay.read_library(b,u)) OR EXISTS(SELECT 1 FROM eduplay.read_library(a,v)) THEN RAISE EXCEPTION 'isolation'; END IF;
END $$;
RESET ROLE;
DO $$BEGIN IF (SELECT count(*) FROM eduplay.library_versions)<>2 THEN RAISE EXCEPTION 'history'; END IF;END$$;
