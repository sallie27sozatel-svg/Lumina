#!/bin/sh
# Run from projects/ada-fetch. No real network traffic.
set -eu
gnatmake -gnat2012 -gnata -O2 galaxy_fetch.adb
exe="$(pwd)/galaxy_fetch"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/mock" "$tmp/fresh" "$tmp/resume" "$tmp/verify" "$tmp/bad" "$tmp/corrupt" "$tmp/locked"
printf '[{"id64":18446744073709551615,"name":"Synthetic"}]\n' | gzip -c > "$tmp/fixture.gz"
FETCH_FIXTURE="$tmp/fixture.gz"; export FETCH_FIXTURE
expected=$(openssl dgst -sha256 -r "$FETCH_FIXTURE" | cut -d ' ' -f1)
wrong=$(printf '%064d' 0)
cat > "$tmp/mock/curl" <<'SH'
#!/bin/sh
set -eu
out= resume=no
while [ "$#" -gt 0 ]; do
  case "$1" in
    --output) out=$2; shift 2;;
    --continue-at) resume=yes; shift 2;;
    *) shift;;
  esac
done
test -n "$out"
if [ "$resume" = yes ]; then
  offset=$(wc -c < "$out" | tr -d ' ')
  dd if="$FETCH_FIXTURE" bs=1 skip="$offset" 2>/dev/null >> "$out"
else
  cp "$FETCH_FIXTURE" "$out"
fi
SH
chmod +x "$tmp/mock/curl"
PATH="$tmp/mock:$PATH"; export PATH
"$exe" "$tmp/fresh" --sha256 "$expected"
cmp "$FETCH_FIXTURE" "$tmp/fresh/galaxy.json.gz"
test ! -e "$tmp/fresh/galaxy.json.gz.part"
if "$exe" "$tmp/fresh"; then echo 'ERROR: overwrite accepted'; exit 1; fi
head -c 12 "$FETCH_FIXTURE" > "$tmp/resume/galaxy.json.gz.part"
"$exe" "$tmp/resume" --resume "$expected"
cmp "$FETCH_FIXTURE" "$tmp/resume/galaxy.json.gz"
cp "$FETCH_FIXTURE" "$tmp/verify/galaxy.json.gz.part"
"$exe" "$tmp/verify" --verify "$expected"
cmp "$FETCH_FIXTURE" "$tmp/verify/galaxy.json.gz"
if "$exe" "$tmp/bad" --sha256 "$wrong"; then echo 'ERROR: wrong digest accepted'; exit 1; fi
test -f "$tmp/bad/galaxy.json.gz.part"
test ! -e "$tmp/bad/galaxy.json.gz"
head -c 12 "$FETCH_FIXTURE" > "$tmp/corrupt/galaxy.json.gz.part"
truncated=$(openssl dgst -sha256 -r "$tmp/corrupt/galaxy.json.gz.part" | cut -d ' ' -f1)
if "$exe" "$tmp/corrupt" --verify "$truncated"; then echo 'ERROR: broken gzip accepted'; exit 1; fi
test ! -e "$tmp/corrupt/galaxy.json.gz"
mkdir "$tmp/locked/.galaxy-fetch.lock"
if "$exe" "$tmp/locked"; then echo 'ERROR: existing lock accepted'; exit 1; fi
test -d "$tmp/locked/.galaxy-fetch.lock"
echo 'PASS: mocked-transfer integration scenarios'
