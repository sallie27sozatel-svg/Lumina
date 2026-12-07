# Stellar benchmark — 4–8–4 model, phase 0

## Research question
Compare OCaml, Rust and Ada/SPARK using the same immutable source, record format, storage configuration and resource limits. No FUSE in the measured baseline. A language is not a performance result.

## Model
4 readers, 8 workers, 4 writers are logical stage slots, not 16 guaranteed physical cores. With 12 logical CPU equivalents and 16 GiB total memory, execution competes for the same CPU budget. For capacities R=4, W=8, T=4, bounded queues Q1,Q2, and average per-slot rates r,w,t, ideal throughput <= min(4r,8w,4t, source read bandwidth/mean record bytes, destination write bandwidth/mean output bytes). Rates are unknown until measured. Queue capacity changes burst absorption and memory, not steady-state bottleneck capacity. With a maximum chunk B, payload budget <= (R+W+T+Q1+Q2)*B ONLY if each slot retains one chunk and ownership transfer is copy-free; add decoder scratch, runtime, output expansion, cache and metadata separately. Illustrative Q1=Q2=16, B=2 MiB gives 96 MiB of input payload, not a bound on total process memory. Set an explicit oversized-record policy.

Conservation: issued = reader_active + queue1 + worker_active + queue2 + writer_active + completed. Complete run additionally requires exact identity/ordinal reconciliation, source EOF, no errors, correct output and durable publication. Counts alone cannot detect substitution. Model queues as records for the oracle and chunks for future throughput tests; do not conflate units.

Fixed-width 32-byte sorted ID index: at historical N=201,167,674, 6,437,365,568 bytes (~5.995 GiB). Binary lower bound worst-case comparisons ceil(log2(N+1))=28. File slices require offset <= file_size and length <= file_size-offset; avoid modular overflow of offset+length. Full index must be strictly increasing or duplicates must be explicitly resolved. Equal ID is verified before reading a record. No claim of O(1) binary search.

## Executed reference model
Run `node oracle.mjs` in this directory. The same JavaScript function was actually executed in a V8 isolate: 14,336 lookup comparisons against exact linear reference (all subsets of ten boundary IDs, 14 keys each); 1,000 slice cases; 3,968 reachable bounded-pipeline states, 13,812 transitions, one terminal state, no conservation/capacity/deadlock failures, max in-flight ten tokens. Queue model uses N=10, capacity 2 per queue; does not cover crashes, ordering, real threads, fairness, I/O errors, or full-size queues. Exact BigInt values include >2^53 and unsigned 64-bit maximum.

## Ada/SPARK candidate
`ada/index_contracts.ads` and `ada/index_contracts.adb` specify bounds and binary lower-bound contracts. This is a proof candidate, NOT GNATprove-verified or compiled. GNAT/GNATprove, OCaml and Rust compilers were not available in the test sandbox. The quadratic sortedness precondition is for specification; do not run it per lookup at production scale. Prove the immutable sorted-index invariant once on construction or validate sequentially, then use an abstract validated index type. Later prove concurrency/queue contracts separately from non-SPARK I/O. Empty index handling and integration remain TODO.

## Controlled experiments
1. Synthetic fixture: duplicate IDs, missing fields, malformed/truncated input, escaped strings, boundary-sized records, negative coordinates and oversized records.
2. Equal 1M then 5M system sample; same input/output byte contract. Record wall/user/system time, records/sec, logical and physical bytes, peak cgroup memory and CPU throttling, queue high-water marks and errors. Compare per-record exact output using an independent oracle. Repeat at least three times; report cold/warm cache separately without destructive global cache flushing.
3. Test 4–8–4 against 2–6–2 and 4–4–4 with same 12 CPU-equivalent cap. Sweep chunk/queue sizes. Full catalogue only after correctness and resource checks.
4. Separate native ZFS index/read benchmark from PostgreSQL import/export. On ZFS report recordsize, compression, pool topology, ARC settings and concurrent load; do not claim overlay filesystem tests are ZFS performance.

No real data, private paths, credentials, or production operations in this public project. No language throughput result yet. Existing SpanshFS and main branch remain untouched. KISS. Show work. Preserve evidence.
