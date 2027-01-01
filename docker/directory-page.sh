#!/bin/sh
# The first HTML of /vendors, kept the same as what the page shows (NEW-02).
#
# Whether vendors can be searched is a switch in the admin page and the first
# approved profile, not a release. The build writes one page for each answer
# (scripts/prerender-pages.mjs, DIRECTORY_STATES) and this puts the right one
# in place, once a minute. An API that does not answer changes nothing.
#
# Usage: directory-page.sh <html dir> <api base> [once]
HTML_DIR="$1"
API="$2/v1/api/public"
READY="$HTML_DIR/_directory"

state_now() {
  surfaces="$(curl -fsS -m 10 "$API/vendor-surfaces" 2>/dev/null)" || return 1
  vendors="$(curl -fsS -m 10 "$API/vendors?page=0&size=1" 2>/dev/null)" || return 1
  case "$vendors" in *'"totalElements":'*) ;; *) return 1 ;; esac
  case "$surfaces" in *'"directory":false'*) echo closed; return 0 ;; esac
  case "$vendors" in *'"totalElements":0'*) ;; *) echo open; return 0 ;; esac
  case "$surfaces" in *'"intake":false'*) echo empty ;; *) echo invite ;; esac
}

put() {
  for page in "$READY/$1"/*/index.html; do
    [ -f "$page" ] || return 0
    lang="$(basename "$(dirname "$page")")"
    target="$HTML_DIR/$lang/vendors/index.html"
    cmp -s "$page" "$target" && continue
    # Whole or not at all: nobody is given half a page.
    mkdir -p "$(dirname "$target")"
    cp "$page" "$target.new" && chmod 644 "$target.new" && mv "$target.new" "$target"
    echo "[directory] /$lang/vendors is now: $1"
  done
}

while :; do
  state="$(state_now)" && put "$state"
  [ "$3" = once ] && exit 0
  sleep 60
done
