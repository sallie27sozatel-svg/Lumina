# Nightglass
An evidence-first research toolkit for stellar catalogue analysis, developed within Lumina.

## Goals
- Preserve complete source system and body records, exact identifiers and provenance.
- Import into PostgreSQL using bulk COPY, not per-record INSERT statements.
- Keep unknown values distinct from explicit zero.
- Enable optional columnar exports with DuckDB and Parquet.
- Test astrophysical and exobiological hypotheses against observations without preselecting favorable outcomes.

## Proposed architecture
Immutable catalogue → streaming OCaml reader → PostgreSQL bulk load → indexes and validation → SQL research → optional Parquet export. Common Lisp provides an independent audit layer.

This starter project does not provision storage, import a production catalogue, or change the existing SpanshFS application. The example SQL operates only on synthetic data in a transaction that is rolled back. Production schema integration, source-unit validation, resource measurements and full-catalogue benchmarks remain future work.

## First experiment
Count explicitly landable helium-labelled bodies, retain missing signal counts, and report temperature and gravity extrema. Do not infer species-level observations from genus-level data.

Run the synthetic smoke test against an authorized PostgreSQL test database:
```sh
psql -X -v ON_ERROR_STOP=1 -d YOUR_TEST_DATABASE -f projects/nightglass/sql/helium-smoke.sql
```

Do not commit catalogue dumps, credentials, private journals, personal machine configuration or API keys. Use synthetic fixtures in this public repository.

KISS. Show work. Preserve evidence.
