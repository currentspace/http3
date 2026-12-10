#!/bin/sh
set -eu

case "${1:-}" in
  https://*) ;;
  *) echo 'Usage: sh check-route.sh https://host/path' >&2; exit 2 ;;
esac

check() {
  flag=$1
  expected=$2
  if ! actual=$(curl --disable "$flag" --globoff --silent --show-error --output /dev/null \
    --connect-timeout 5 --max-time 15 --write-out '%{http_version} %{response_code}' -- "$url"); then
    printf '%s: request failed (expected %s)\n' "$flag" "$expected" >&2
    return 1
  fi
  printf '%s: HTTP version and status = %s (expected %s)\n' "$flag" "$actual" "$expected"
  [ "$actual" = "$expected" ]
}

url=$1
status=0
check --http3-only '3 200' || status=1
check --http2 '2 200' || status=1
exit "$status"
