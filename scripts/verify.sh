#!/usr/bin/env bash
set -euo pipefail

PORT=5050
IP_PORT="${IP_PORT:-8081}"
PROJECT="${PROJECT:-what-is-my-ip-f7210}"

cd "$(dirname "$0")/.."

base="http://127.0.0.1:$PORT"
ipbase="http://127.0.0.1:$IP_PORT"
log="emulator.log"
iplog="ip-server.log"

in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
for port in "$PORT" "$IP_PORT"; do
  if in_use "$port"; then
    echo "FAIL port $port is already in use; stop whatever holds it (bun run dev:hosting?)"
    exit 1
  fi
done

bun run test:server
bun run test:web
(cd server && go build -o ../ip-server.bin .)

dump_logs() {
  echo "--- emulator log ---"
  cat "$log"
  echo "--- ip server log ---"
  cat "$iplog"
}
cleanup() {
  status=$?
  kill "$server" "$ipserver" 2>/dev/null || true
  rm -f ip-server.bin
  if [ "$status" -ne 0 ]; then dump_logs; fi
}
trap 'echo "FAIL line $LINENO exited with $?: $BASH_COMMAND"' ERR

LISTEN_HOST=127.0.0.1 PORT="$IP_PORT" ./ip-server.bin > "$iplog" 2>&1 &
ipserver=$!

bunx firebase-tools emulators:start --only hosting \
  --project "$PROJECT" > "$log" 2>&1 &
server=$!
trap cleanup EXIT

up=0
for _ in $(seq 1 120); do
  kill -0 "$server" 2>/dev/null || break
  if curl -sf -o /dev/null "$base/"; then up=1; break; fi
  sleep 0.5
done
if ! kill -0 "$server" 2>/dev/null; then
  echo "FAIL emulator exited before or while starting"
  exit 1
fi
if [ "$up" != "1" ]; then
  echo "FAIL emulator never came up on $base"
  exit 1
fi

# The emulator would proxy /ip to the production Cloud Run service when gcloud
# credentials are present, so /ip is checked on the local build instead.
up=0
for _ in $(seq 1 20); do
  kill -0 "$ipserver" 2>/dev/null || break
  if curl -sf -o /dev/null "$ipbase/ip"; then up=1; break; fi
  sleep 0.5
done
if [ "$up" != "1" ]; then
  echo "FAIL ip server never came up on $ipbase"
  exit 1
fi

fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

check() {
  if [ "$3" = "$2" ]; then ok "$1"; else bad "$1 (expected: $2, got: ${3:-nothing})"; fi
}
fetch() { curl -s -D - "$@" | tr -d '\r'; }
status() { awk 'NR == 1 { print $2 }' <<<"$1"; }
header() {
  awk -v name="$1:" '
    !NF { exit }
    tolower($1) == tolower(name) { sub(/^[^:]*: */, ""); print }
  ' <<<"$2"
}

home="$(fetch "$base/")"
while IFS= read -r line; do
  name="${line%%: *}"
  check "header $name" "${line#*: }" "$(header "$name" "$home")"
done <<'EOF'
Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; img-src 'self'; font-src 'self'; style-src 'self'; script-src 'self' https://t.mlz.no; connect-src 'self' https://t.mlz.no; manifest-src 'self'; upgrade-insecure-requests
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), microphone=(), camera=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Cache-Control: public, max-age=0, must-revalidate
EOF

check "the analytics.mlz.no tracker is in the HTML" \
  'src="https://t.mlz.no/api/script.js"' "$(grep -o 'src="https://[^"]*"' <<<"$home")"

check "social card can be embedded cross-origin" cross-origin \
  "$(header cross-origin-resource-policy "$(fetch -o /dev/null "$base/assets/social/og.png")")"

missing="$(fetch "$base/nope")"
check "unknown path answers 404" 404 "$(status "$missing")"
check "unknown path redirects to /" 'http-equiv="refresh" content="0; url=/"' \
  "$(grep -o 'http-equiv="refresh" content="[^"]*"' <<<"$missing")"

while read -r path cache; do
  asset="$(fetch "$base$path")"
  check "$path is served" 200 "$(status "$asset")"
  check "$path cache policy" "$cache" "$(header cache-control "$asset")"
done <<'EOF'
/assets/icons/favicon.svg public, max-age=86400
/js/main.js public, max-age=0, must-revalidate
/css/style.css public, max-age=0, must-revalidate
EOF

expected=$'203.0.113.7\n'
plain="$(curl -s -H 'X-Forwarded-For: 203.0.113.7' "$ipbase/ip"; echo .)"
plain="${plain%.}"
if [ "$plain" = "$expected" ]; then
  ok "/ip returns a bare address"
else
  bad "/ip did not return the bare address (got: $(printf %q "$plain"))"
fi

ip="$(fetch "$ipbase/ip")"
check "/ip is plain text" "text/plain; charset=utf-8" "$(header content-type "$ip")"
check "/ip is not cached" "no-store, private" "$(header cache-control "$ip")"
check "/ip is noindex" noindex "$(header x-robots-tag "$ip")"

check "/ip refuses a forwarded value that isn't an address" 502 \
  "$(status "$(fetch -H 'X-Forwarded-For: not-an-address' "$ipbase/ip")")"
check "/ip unwraps IPv4-mapped IPv6" 198.51.100.7 \
  "$(curl -s -H 'X-Forwarded-For: ::ffff:198.51.100.7' "$ipbase/ip")"
check "/ip rejects POST" 405 "$(status "$(fetch -X POST "$ipbase/ip")")"

if ! kill -0 "$server" 2>/dev/null; then
  bad "emulator exited during the checks"
fi

if [ "$fail" -ne 0 ]; then exit 1; fi
