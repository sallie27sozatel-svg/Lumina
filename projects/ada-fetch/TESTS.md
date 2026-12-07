# Test evidence: native Ada/libcurl candidate
Previous v0.1 local utility checks: gzip validity/truncation rejection, OpenSSL SHA-256 agreement, hard-link no replacement. GNAT frontend absent.
v0.2: C bridge and test_bridge.c compiled and executed in Linux sandbox with libcurl 8.10.1, C11, -Wall -Wextra -Werror. Output: PASS: typed bridge, negative offset rejection, HTTPS-only protocol rejection, no output written.
Test checks curl initialization, negative resume offset rejection, file:// blocked, HTTP status remains 0 and output remains empty. It does not establish successful HTTPS, real resume behavior, TLS trust-store compatibility or throughput.
Ada sources and test_native.adb not compiled or executed (GNAT unavailable). test.sh is an unexecuted offline integration harness; previous executable-curl mock removed. Fedora and FreeBSD compatibility pending. No catalogue download or formal proof.
