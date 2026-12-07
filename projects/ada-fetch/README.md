# Lumina Galaxy Fetch — native Ada/libcurl v0.2

Acquires the compressed full Galaxy JSON archive. Configured URL: https://downloads.spansh.co.uk/galaxy.json.gz (confirm endpoint before a large run). Fedora and FreeBSD are target platforms; no FUSE, systemd or external curl executable. Native libcurl (7.85.0+) provides HTTPS. Ada owns handle initialization/cleanup, file lifecycle, response checking and resume offset. A minimal C bridge uses the installed curl.h for typed calls to the variadic curl_easy_setopt/getinfo ABI instead of hard-coded option numbers. gzip, openssl and ln remain external integrity/publication utilities. GNAT.OS_Lib is compiler-specific but supported on both targets subject to toolchain availability.

## Build
Requires GNAT, a C compiler, pkg-config, libcurl headers and library, gzip, OpenSSL, POSIX ln. Use compatible toolchains on the target platform. No root privileges required.
```sh
cc -std=c11 -Wall -Wextra $(pkg-config --cflags libcurl) -c curl_bridge.c -o curl_bridge.o
gnatmake -gnat2012 -gnata -O2 galaxy_fetch.adb -largs curl_bridge.o $(pkg-config --libs libcurl)
sh test.sh
```

## Run (only after tests)
```sh
./galaxy_fetch /path/to/existing/archive-directory
./galaxy_fetch /path/to/archive --sha256 EXPECTED_64_HEX
./galaxy_fetch /path/to/archive --resume EXPECTED_64_HEX
./galaxy_fetch /path/to/archive --verify EXPECTED_64_HEX
```
Use a trusted dedicated directory, cooperative mkdir lock, same-directory partial archive, and same-directory hard-link publication without replacement. A crash may leave a lock; inspect before removing it. Existing archive/partial refused on fresh start. Resume uses signed 64-bit offset and accepts only HTTP 206 for positive offsets; final expected SHA-256 required before publication. Fresh accepts HTTP 200. No retry loop; a failure retains partial. --verify checks local partial without network. Expected digest must independently identify intended snapshot; gzip integrity alone does not authenticate the publisher. No fsync guarantee or disk-space preflight yet. No auto-decompression of HTTP content; write binary archive directly through libcurl default writer. HTTPS only, redirect HTTPS only, TLS verification enabled, connection and low-speed limits; installed trust store required. Network/TLS/range correctness needs actual integration tests. Single-transfer process; not thread-safe concurrent global lifecycle. No 4–8–4 fetching: parser is separate.

## Verification
The C bridge compiled against libcurl 8.10.1 with warnings treated as errors and passed a negative-offset and HTTPS-only rejection test without network or output bytes. GNAT frontend not available in creation environment. Ada binding, offline integration script and FreeBSD build have not been executed. No throughput measurements or production download. test.sh replaces the previous mock curl script and deliberately avoids all real network calls. For future live tests use a controlled HTTPS fixture and verify successful 200/206, range rejection, truncation, disk-full and changed-snapshot handling. References: https://curl.se/libcurl/c/curl_easy_setopt.html and https://curl.se/libcurl/c/CURLOPT_RESUME_FROM_LARGE.html.

KISS. Show work. Preserve evidence.
