-- Register the module only; no institution, commercial or individual entitlement.
INSERT INTO public.modules (code,name,status)
VALUES ('anna-eduplay','AnnA EduPlay','available')
ON CONFLICT (code) DO NOTHING;
