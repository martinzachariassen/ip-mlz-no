#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-5050}"
IP_PORT="${IP_PORT:-8081}"
PROJECT="${PROJECT:-what-is-my-ip-f7210}"

cd "$(dirname "$0")/.."

base="http://127.0.0.1:$PORT"
ipbase="http://127.0.0.1:$IP_PORT"
log="emulator.log"
iplog="ip-server.log"

bun run test:server
bun run test:web
(cd server && go build -o ../ip-server.bin .)

LISTEN_HOST=127.0.0.1 PORT="$IP_PORT" ./ip-server.bin > "$iplog" 2>&1 &
ipserver=$!

bunx firebase-tools emulators:start --only hosting \
  --project "$PROJECT" > "$log" 2>&1 &
server=$!
trap 'kill "$server" "$ipserver" 2>/dev/null || true; rm -f ip-server.bin' EXIT

up=0
for _ in $(seq 1 120); do
  if curl -sf -o /dev/null "$base/"; then up=1; break; fi
  sleep 0.5
done
if [ "$up" != "1" ]; then
  echo "FAIL emulator never came up on $base (port taken?)"
  echo "--- emulator log ---"
  cat "$log"
  exit 1
fi

# The Hosting emulator can't run Cloud Run, so /ip is checked on the Go server.
for _ in $(seq 1 20); do
  curl -sf -o /dev/null "$ipbase/ip" && break
  sleep 0.5
done

fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

headers() { curl -s -D - -o /dev/null "$1"; }

for header in content-security-policy strict-transport-security x-content-type-options x-frame-options referrer-policy permissions-policy cross-origin-opener-policy cross-origin-resource-policy; do
  if headers "$base/" | grep -qi "^$header:"; then
    ok "header $header present"
  else
    bad "header $header missing"
  fi
done

if headers "$base/" | grep -qi '^cross-origin-resource-policy: same-origin'; then
  ok "resources are same-origin by default"
else
  bad "resources are not same-origin by default"
fi

csp="$(headers "$base/" | grep -i '^content-security-policy:')"
if curl -s "$base/" | grep -qF 'src="https://t.mlz.no/api/script.js"' &&
  echo "$csp" | grep -qi "script-src 'self' https://t.mlz.no;" &&
  echo "$csp" | grep -qi "connect-src 'self' https://t.mlz.no;"; then
  ok "the analytics.mlz.no tracker loads and the CSP allows it"
else
  bad "the analytics.mlz.no tracker is missing or the CSP blocks it"
fi

if headers "$base/assets/social/og.png" | grep -qi '^cross-origin-resource-policy: cross-origin'; then
  ok "social card can be embedded cross-origin"
else
  bad "social card is not cross-origin"
fi

status="$(curl -s -o /dev/null -w '%{http_code}' "$base/nope")"
if [ "$status" = "404" ] && curl -s "$base/nope" | grep -q 'http-equiv="refresh" content="0; url=/"'; then
  ok "unknown path answers 404 and redirects to /"
else
  bad "unknown path did not answer 404 with a redirect to / (status $status)"
fi

if [ "$(curl -s -o /dev/null -w '%{http_code}' "$base/firebase.json")" = "404" ]; then
  ok "firebase.json is not served"
else
  bad "firebase.json is served"
fi

if headers "$base/" | grep -qi '^cache-control:.*must-revalidate'; then
  ok "HTML is revalidated"
else
  bad "HTML is not revalidated"
fi

# 200 is checked first so a missing file can't pass the immutable check.
favicon="$base/assets/icons/favicon.svg"
if [ "$(curl -s -o /dev/null -w '%{http_code}' "$favicon")" != "200" ]; then
  bad "favicon is not served (cannot check its cache policy)"
elif headers "$favicon" | grep -qi '^cache-control:.*immutable'; then
  bad "favicon marked immutable"
else
  ok "favicon is served and not immutable"
fi

plain="$(curl -s "$ipbase/ip")"
if echo "$plain" | grep -qE '^[0-9a-fA-F:.]+$'; then
  ok "/ip returns a bare address as plain text"
else
  bad "/ip did not return a bare address (got: $plain)"
fi

if headers "$ipbase/ip" | grep -qi '^cache-control:.*no-store'; then
  ok "/ip is not cached"
else
  bad "/ip is missing no-store"
fi

if headers "$ipbase/ip" | grep -qi '^x-robots-tag:.*noindex'; then
  ok "/ip is noindex"
else
  bad "/ip is missing X-Robots-Tag: noindex"
fi

status="$(curl -s -o /dev/null -w '%{http_code}' \
  -H 'X-Forwarded-For: not-an-address' "$ipbase/ip")"
if [ "$status" = "502" ]; then
  ok "/ip refuses a forwarded value that isn't an address"
else
  bad "/ip accepted a forwarded value that isn't an address (status $status)"
fi

mapped="$(curl -s -H 'X-Forwarded-For: ::ffff:198.51.100.7' "$ipbase/ip")"
if [ "$mapped" = "198.51.100.7" ]; then
  ok "/ip unwraps IPv4-mapped IPv6"
else
  bad "/ip did not unwrap IPv4-mapped IPv6 (got: $mapped)"
fi

status="$(curl -s -o /dev/null -w '%{http_code}' -X POST "$ipbase/ip")"
if [ "$status" = "405" ]; then
  ok "/ip rejects POST"
else
  bad "/ip accepted POST (status $status)"
fi

if [ "$fail" -ne 0 ]; then
  echo "--- emulator log ---"
  cat "$log"
  echo "--- ip server log ---"
  cat "$iplog"
fi
exit "$fail"
