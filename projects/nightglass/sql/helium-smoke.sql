-- Nightglass: synthetic helium census smoke test.
-- No persistent tables or writes to production datasets.
\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE ng_fixture (
  body_id numeric(20,0) PRIMARY KEY,
  landable boolean,
  atmosphere_type text,
  temperature_k numeric,
  gravity_g numeric,
  biological_signals integer CHECK (biological_signals >= 0)
);
INSERT INTO ng_fixture VALUES
  (18446744073709551615, true, 'Helium', 120, 0.1, 1),
  (2, true, 'Helium', 300, 0.5, 0),
  (3, true, 'Helium', NULL, NULL, NULL),
  (4, false, 'Helium', 200, 1, 1),
  (5, true, 'Argon', 50, 0.2, 1),
  (6, NULL, 'Helium', 100, 0.1, NULL);
CREATE TEMP VIEW ng_helium AS
SELECT count(*) AS bodies,
       count(*) FILTER (WHERE biological_signals > 0) AS bio_positive,
       count(*) FILTER (WHERE biological_signals = 0) AS bio_zero,
       count(*) FILTER (WHERE biological_signals IS NULL) AS bio_unknown,
       min(temperature_k) AS min_temperature_k,
       max(temperature_k) AS max_temperature_k,
       min(gravity_g) AS min_gravity_g,
       max(gravity_g) AS max_gravity_g
FROM ng_fixture
WHERE landable IS TRUE AND lower(atmosphere_type) = 'helium';
TABLE ng_helium;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM ng_helium
                 WHERE bodies=3 AND bio_positive=1 AND bio_zero=1 AND bio_unknown=1
                   AND min_temperature_k=120 AND max_temperature_k=300
                   AND min_gravity_g=0.1 AND max_gravity_g=0.5) THEN
    RAISE EXCEPTION 'Nightglass helium fixture failed';
  END IF;
END $$;
ROLLBACK;
