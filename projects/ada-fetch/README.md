# Lumina Galaxy Fetch — Ada prototype v0.1

Portable command-line acquisition of the full compressed Galaxy JSON archive, not the smaller systems-only dump. The configured endpoint is https://downloads.spansh.co.uk/galaxy.json.gz (confirm availability before a large run). No production download is performed by this project or by its creation.

## Build and run
Requires GNAT (Ada 2012 or newer), curl, gzip, openssl and POSIX ln. Fedora and FreeBSD are target platforms; compiler/runtime package availability must be checked on each. No FUSE, systemd, Linux-only syscall or database dependency. GNAT.OS_Lib is compiler-specific, but supports both targets when built with a compatible GNAT runtime.

```sh
gnatmake -gnat2012 -gnata -O2 galaxy_fetch.adb
./galaxy_fetch /path/to/existing/archive-directory
```

Use a trusted dedicated destination directory, owned by the operator, on a filesystem supporting hard links (e.g. ZFS). Never run as root. The program acquires a cooperative lock directory, downloads to galaxy.json.gz.part, validates gzip, then publishes via a same-directory hard link and unlinks the partial. Existing archives and partial files are not overwritten by a fresh run. A crash may leave a lock; inspect processes and files before removing a stale empty lock. Publication is atomic for cooperating readers, but not a guarantee of power-loss durability (fsync not implemented).

For a known independently obtained SHA-256 digest:
```sh
./galaxy_fetch /path/to/archive --sha256 EXPECTED_64_HEX
./galaxy_fetch /path/to/archive --resume EXPECTED_64_HEX
./galaxy_fetch /path/to/archive --verify EXPECTED_64_HEX
```
Resume is explicit and requires the trusted expected digest of the intended snapshot, because a rolling URL can change between attempts. A mismatch retains the partial for investigation. If the server rejects byte-range resumption, do not force it; archive the partial and start fresh. --verify checks an existing complete partial without network transfer. Without an expected digest, a fresh transfer can only establish successful HTTP transfer and gzip integrity, not publisher authenticity or snapshot identity. Do not assume Spansh publishes a digest without verifying.

## Model and next steps
Network transfer is one streaming connection. The theoretical lower bound is compressed bytes / sustained effective network bytes per second; gzip validation and optional SHA-256 add sequential read passes. On 1 Gbps nominal link the ceiling is 125 MB/s before overhead; real throughput is unmeasured. No 4–8–4 here: parallel pipeline belongs in the separate decompression/parser/index stage. Do not read the full archive into RAM. curl and gzip use bounded streaming, but no measured RAM cap or full archive timing yet.

Future v0.2: GNAT/SPARK pure state-machine contracts, authenticated snapshot metadata, disk-space preflight, fsync/publication durability, controlled range/resume tests, optional libcurl Ada binding, FreeBSD and Fedora build/fixture checks. No automatic download schedule, no deletion of prior snapshots, no changes to the existing SpanshFS code.

Status: Ada source drafted and statically inspected; GNAT compiler not available in creation environment, so no build or end-to-end Ada test claimed. Test with tiny synthetic fixtures and mock curl before live transfer. Read curl docs https://curl.se/docs/manpage.html for resume, HTTPS and retry behavior. KISS. Show work. Preserve evidence.
