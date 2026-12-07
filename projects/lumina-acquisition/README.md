# Lumina acquisition prototype

Ada conducts; Erlang/OTP transfers. No decompression or database import. No host configuration changes. Requires an existing authorized workspace, GNAT and Erlang/OTP 27+ with inets, ssl, crypto and a working CA trust store. No third-party Erlang package dependencies.

From the directory containing both source files:

```sh
gnatmake -gnat2022 lumina_acquire.adb
./lumina_acquire "$HOME/lumina-data/batch-001"
```

The parent directory must exist; the batch directory must not. Run as an ordinary user. The program downloads sequentially, waits five minutes for each, and publishes a READY marker. A failure stops the batch; previously ready archives remain available. Partial files and incomplete directories remain for inspection, not ingestion. Use a new batch directory for another attempt. Ensure enough free space before running. A new batch stores fresh copies of both archives.

Only use archive directories with READY and verify manifest SHA-256 before consuming. The SHA-256 is locally generated, not independently authenticated by the provider. HEAD must return 200 and a positive Content-Length, GET must report saved_to_file, and on-disk size must match. Strong HEAD ETags are used as conditional GET validators when available. Without a strong validator, a same-size source change cannot be ruled out. Redirects are disabled. Gzip signature is checked without decompression; this is not full gzip validation. File contents and manifest are synced, but directory entries and the Ada marker are not explicitly fsynced; after power loss, revalidate before use. No automatic retry or resume. The HTTP request has no overall timeout; a stalled connection may require operator intervention. Run in a private workspace, not a directory writable by untrusted users.

Status: source-reviewed only; the authoring environment lacks GNAT and Erlang, and no full remote archive was downloaded. Test with small fixtures before production. The EDSM archive chosen is the systems-with-coordinates dump, not its full set of dumps. Spansh URL is corroborated by public references, but neither endpoint was live-transfer tested here.
