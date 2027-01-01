#!/bin/sh
set -e

# Detect the correct HTML directory where index.html is located
HTML_DIR=/usr/share/nginx/html
# Must match the src in index.html, which is "/public/env.js". Vite also copies
# public/env.js to the build root, so $HTML_DIR/env.js exists as an unrendered
# template — it is a decoy. Nothing loads it, and pointing this at it leaves
# /public/env.js missing: window.__ENV__ never gets defined, getRuntimeEnv()
# silently falls back to the values baked in from vue-project/.env at build
# time, and every variable set here stops having any effect.
ENV_FILE="$HTML_DIR/public/env.js"

mkdir -p "$HTML_DIR/public"
# Defaults
: "${APP_ENV:=prod}"
: "${VITE_KEYCLOAK_REALM:=event-app}"
: "${VITE_KEYCLOAK_CLIENT_ID:=eventFE}"

# Derive all URLs based on APP_ENV — prevents localhost leaking into test/prod
APP_ENV_LOWER="$(printf '%s' "$APP_ENV" | tr '[:upper:]' '[:lower:]')"

# Public envs are the ones a localhost URL must never reach.
case "$APP_ENV_LOWER" in
  test|prod|production) IS_PUBLIC_ENV=true ;;
  *)                    IS_PUBLIC_ENV=false ;;
esac

# True when the value is missing, still an unrendered ${...} template, or —
# in a public env only — points at a developer machine.
#
# The localhost check deliberately does NOT apply locally. It used to, and it
# was harmless only because the derived default happened to equal the value
# passed in. It stops being harmless the moment local needs a second address:
# auth now lives on a different port from the rest of the API, and silently
# rewriting either one back to a single default breaks the other half.
needs_default() {
  value="$1"
  [ -z "$value" ] && return 0
  printf '%s' "$value" | grep -q '\${' && return 0
  [ "$IS_PUBLIC_ENV" = true ] \
    && printf '%s' "$value" | grep -qiE '^https?://(localhost|127\.0\.0\.1)' && return 0
  return 1
}

# Default API base URL based on APP_ENV
if needs_default "${VITE_API_BASE_URL}"; then
  case "$APP_ENV_LOWER" in
    test)       VITE_API_BASE_URL="https://api.test.ivyevents.mk" ;;
    prod|production) VITE_API_BASE_URL="https://api.ivyevents.mk" ;;
    *)          VITE_API_BASE_URL="http://localhost:8081" ;;
  esac
  echo "[entrypoint] Derived VITE_API_BASE_URL=$VITE_API_BASE_URL for APP_ENV=$APP_ENV"
fi

# Default IAM URL based on APP_ENV. Auth lives in zm-iam-service, not in
# ivy-events-be, so this is a second address the app needs and not a variant
# of the first.
if needs_default "${VITE_IAM_BASE_URL}"; then
  case "$APP_ENV_LOWER" in
    test)       VITE_IAM_BASE_URL="https://iam.test.ivyevents.mk" ;;
    prod|production) VITE_IAM_BASE_URL="https://iam.ivyevents.mk" ;;
    *)          VITE_IAM_BASE_URL="http://localhost:8282" ;;
  esac
  echo "[entrypoint] Derived VITE_IAM_BASE_URL=$VITE_IAM_BASE_URL for APP_ENV=$APP_ENV"
fi

# Default Keycloak URL based on APP_ENV
if needs_default "${VITE_KEYCLOAK_URL}"; then
  case "$APP_ENV_LOWER" in
    test)       VITE_KEYCLOAK_URL="https://auth.test.ivyevents.mk" ;;
    prod|production) VITE_KEYCLOAK_URL="https://auth.ivyevents.mk" ;;
    *)          VITE_KEYCLOAK_URL="http://localhost:8181" ;;
  esac
  echo "[entrypoint] Derived VITE_KEYCLOAK_URL=$VITE_KEYCLOAK_URL for APP_ENV=$APP_ENV"
fi

# If env.js exists (from Vite public folder), replace placeholders; otherwise generate a full one
if [ -f "$ENV_FILE" ]; then
  echo "[entrypoint] Rendering env.js with APP_ENV=$APP_ENV VITE_API_BASE_URL=$VITE_API_BASE_URL VITE_KEYCLOAK_URL=$VITE_KEYCLOAK_URL"
  tmpfile=$(mktemp)
  # shellcheck disable=SC2016
  envsubst '${APP_ENV} ${VITE_API_BASE_URL} ${VITE_IAM_BASE_URL} ${VITE_KEYCLOAK_URL} ${VITE_KEYCLOAK_REALM} ${VITE_KEYCLOAK_CLIENT_ID} ${VITE_GOOGLE_MAPS_API_KEY}' < "$ENV_FILE" > "$tmpfile"
  mv "$tmpfile" "$ENV_FILE"
else
  echo "[entrypoint] Creating env.js from scratch"
  cat > "$ENV_FILE" <<EOF
// generated at runtime
window.__ENV__ = {
  APP_ENV: "${APP_ENV}",
  VITE_API_BASE_URL: "${VITE_API_BASE_URL}",
  VITE_IAM_BASE_URL: "${VITE_IAM_BASE_URL}",
  VITE_KEYCLOAK_URL: "${VITE_KEYCLOAK_URL}",
  VITE_KEYCLOAK_REALM: "${VITE_KEYCLOAK_REALM}",
  VITE_KEYCLOAK_CLIENT_ID: "${VITE_KEYCLOAK_CLIENT_ID}"
};
EOF
fi

# nginx workers run as an unprivileged user, but everything above ran as root:
# mktemp makes the file 0600 and a heredoc inherits root's umask. Without this
# the browser gets 403 on env.js, window.__ENV__ never exists, and the app
# silently falls back to whatever API URL was baked in at build time — which
# looks like the backend being down rather than a permissions problem.
chmod 644 "$ENV_FILE"

# Print the resulting env.js for debugging
echo "[entrypoint] Final env.js:" && cat "$ENV_FILE" || true

# ── Content-Security-Policy, report-only (IVA-14.3) ─────────────────────────
# The policy names the backends, and those differ per environment, so it is
# written here and not baked into the image. Report-only: the browser logs what
# the policy WOULD block and blocks nothing. Enforcing is IVA-14.4.
CSP_FILE=/etc/nginx/ivy/csp.conf

# scheme://host[:port] of a URL; empty for anything that is not http(s).
origin_of() {
  printf '%s' "$1" | sed -n 's#^\(https\{0,1\}://[^/ ;"]*\).*#\1#p'
}

write_csp() {
  # In test and prod the app derives its backends from the hostname
  # (services/baseUrl.js, iamBaseUrl.js, env.js), so those are named outright;
  # the variables are added on top and matter locally.
  case "$APP_ENV_LOWER" in
    test)            ROOT_BACKENDS="https://api.test.ivyevents.mk https://iam.test.ivyevents.mk https://auth.test.ivyevents.mk" ;;
    prod|production) ROOT_BACKENDS="https://api.ivyevents.mk https://iam.ivyevents.mk https://auth.ivyevents.mk" ;;
    *)               ROOT_BACKENDS="http://localhost:8081 http://localhost:8282 http://localhost:8181" ;;
  esac
  API_O="$(origin_of "$VITE_API_BASE_URL")"
  IAM_O="$(origin_of "$VITE_IAM_BASE_URL")"
  KC_O="$(origin_of "$VITE_KEYCLOAK_URL")"
  case "$APP_ENV_LOWER" in
    test)            KC_ROOT="https://auth.test.ivyevents.mk" ;;
    prod|production) KC_ROOT="https://auth.ivyevents.mk" ;;
    *)               KC_ROOT="http://localhost:8181" ;;
  esac
  # Unique, space separated.
  BACKENDS="$(printf '%s\n' $ROOT_BACKENDS $API_O $IAM_O $KC_O | awk 'NF && !seen[$0]++' | tr '\n' ' ' | sed 's/ $//')"
  KEYCLOAK="$(printf '%s\n' $KC_ROOT $KC_O | awk 'NF && !seen[$0]++' | tr '\n' ' ' | sed 's/ $//')"

  # A quote, a semicolon or a dollar in a value would break out of the nginx
  # string. Origins never contain them; if one does, write no policy at all.
  case "$BACKENDS$KEYCLOAK" in
    *\"*|*\;*|*\$*|*\\*|*\'*) echo "[entrypoint] CSP skipped: unexpected character in a backend URL"; : > "$CSP_FILE"; return 0 ;;
  esac

  GA="https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com"
  IMAGES="https://*.amazonaws.com https://images.unsplash.com https://api.qrserver.com https://maps.gstatic.com https://maps.googleapis.com https://*.googleusercontent.com"

  POLICY="default-src 'self'"
  POLICY="$POLICY; script-src 'self' https://maps.googleapis.com https://www.googletagmanager.com"
  POLICY="$POLICY; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"
  POLICY="$POLICY; font-src 'self' data: https://fonts.gstatic.com"
  POLICY="$POLICY; img-src 'self' data: blob: $BACKENDS $IMAGES $GA"
  POLICY="$POLICY; media-src 'self' blob: $BACKENDS https://*.amazonaws.com"
  POLICY="$POLICY; connect-src 'self' $BACKENDS https://maps.googleapis.com https://places.googleapis.com https://*.amazonaws.com $GA"
  POLICY="$POLICY; frame-src 'self' https://open.spotify.com https://www.youtube-nocookie.com https://player.vimeo.com $KEYCLOAK"
  POLICY="$POLICY; form-action 'self' https://*.cpay.com.mk $KEYCLOAK"
  POLICY="$POLICY; worker-src 'self'"
  POLICY="$POLICY; manifest-src 'self'"
  POLICY="$POLICY; object-src 'none'"
  POLICY="$POLICY; base-uri 'self'"
  POLICY="$POLICY; frame-ancestors 'self'"

  printf 'add_header Content-Security-Policy-Report-Only "%s" always;\n' "$POLICY" > "$CSP_FILE"
}

mkdir -p /etc/nginx/ivy
: > "$CSP_FILE"
# Never let the policy stop the site: any failure leaves the file empty, and a
# file nginx refuses is emptied again before the real start.
( write_csp ) || { echo "[entrypoint] CSP not written"; : > "$CSP_FILE"; }
if ! nginx -t >/dev/null 2>&1; then
  echo "[entrypoint] nginx refused the CSP file, starting without it"
  : > "$CSP_FILE"
fi
echo "[entrypoint] CSP (report-only):" && cat "$CSP_FILE" || true

# What /vendors says before the app runs follows the admin's switch (NEW-02).
/directory-page.sh "$HTML_DIR" "${VITE_API_BASE_URL%/}" &

# Start nginx in foreground
exec nginx -g 'daemon off;'
