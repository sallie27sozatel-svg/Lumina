#!/bin/sh
# Offline tests only. No real download or mock executable curl.
set -eu
cc -std=c11 -Wall -Wextra -Werror $(pkg-config --cflags libcurl) -c curl_bridge.c -o curl_bridge.o
cc -std=c11 -Wall -Wextra -Werror $(pkg-config --cflags libcurl) test_bridge.c curl_bridge.o $(pkg-config --libs libcurl) -o test_bridge
./test_bridge
gnatmake -gnat2012 -gnata -O2 galaxy_fetch.adb -largs curl_bridge.o $(pkg-config --libs libcurl)
gnatmake -gnat2012 -gnata -O2 test_native.adb -largs curl_bridge.o $(pkg-config --libs libcurl)
exe="$(pwd)/galaxy_fetch"
native="$(pwd)/test_native"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
(cd "$tmp" && "$native")
mkdir "$tmp/verify" "$tmp/bad" "$tmp/corrupt" "$tmp/locked"
printf '[{"id64":18446744073709551615,"name":"Synthetic"}]\n' | gzip -c > "$tmp/fixture.gz"
expected=$(openssl dgst -sha256 -r "$tmp/fixture.gz" | cut -d ' ' -f1)
wrong=$(printf '%064d' 0)
cp "$tmp/fixture.gz" "$tmp/verify/galaxy.json.gz.part"
"$exe" "$tmp/verify" --verify "$expected"
cmp "$tmp/fixture.gz" "$tmp/verify/galaxy.json.gz"
test ! -e "$tmp/verify/galaxy.json.gz.part"
if "$exe" "$tmp/verify"; then echo 'ERROR: overwrite accepted'; exit 1; fi
cp "$tmp/fixture.gz" "$tmp/bad/galaxy.json.gz.part"
if "$exe" "$tmp/bad" --verify "$wrong"; then echo 'ERROR: wrong digest accepted'; exit 1; fi
test -f "$tmp/bad/galaxy.json.gz.part"
test ! -e "$tmp/bad/galaxy.json.gz"
head -c 12 "$tmp/fixture.gz" > "$tmp/corrupt/galaxy.json.gz.part"
truncated=$(openssl dgst -sha256 -r "$tmp/corrupt/galaxy.json.gz.part" | cut -d ' ' -f1)
if "$exe" "$tmp/corrupt" --verify "$truncated"; then echo 'ERROR: broken gzip accepted'; exit 1; fi
test ! -e "$tmp/corrupt/galaxy.json.gz"
mkdir "$tmp/locked/.galaxy-fetch.lock"
if "$exe" "$tmp/locked"; then echo 'ERROR: existing lock accepted'; exit 1; fi
test -d "$tmp/locked/.galaxy-fetch.lock"
echo 'PASS: offline native integration scenarios'
