# =========================
# Build stage (Vue build)
# =========================
FROM node:20-alpine AS build
WORKDIR /frontend

COPY vue-project/package*.json ./
RUN npm ci

COPY vue-project/ ./
RUN npm run build

# Ready-made HTML for the static public pages: landing, design catalogue and
# its categories, every design's demo, packages, FAQ. For crawlers that run no
# JavaScript (Bing, AI assistants, link previews). Needs no API, so it runs in
# every build; it warns and never fails the build.
ARG PRERENDER_API_BASE=""
RUN timeout 300 npm run prerender:static || echo "[prerender] static pages left out"

# Ready-made HTML for vendor profiles and blog posts (IVA-16.6), for crawlers
# that run no JavaScript. Only where the build is told which API to read; an
# API that does not answer leaves the pages out and never fails the build.
RUN if [ -n "$PRERENDER_API_BASE" ]; then \
      timeout 300 npm run prerender || echo "[prerender] vendors left out"; \
      timeout 300 npm run prerender:blog || echo "[prerender] blog left out"; \
    fi


# =========================
# Runtime stage (Nginx)
# =========================
FROM nginx:alpine

# Install envsubst for runtime env injection
RUN apk add --no-cache gettext curl

# Copy built frontend
COPY --from=build /frontend/dist /usr/share/nginx/html

# Copy static resources (e.g., favicon/logo) referenced from index.html
COPY vue-project/resources /usr/share/nginx/html/resources

# The CSP include is written by the entrypoint at start; it must exist before
# that so `nginx -t` and a start without the entrypoint both work.
RUN mkdir -p /etc/nginx/ivy && : > /etc/nginx/ivy/csp.conf

# Copy nginx config (simple static server)
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

# Copy runtime entrypoint to generate env.js from environment variables
COPY docker/entrypoint.sh /entrypoint.sh
# Strip CR: a checkout with core.autocrlf=true (Windows) writes CRLF, and
# "/bin/sh\r" does not exist, so the container restarted forever with
# "exec /entrypoint.sh: no such file or directory".
COPY docker/directory-page.sh /directory-page.sh
RUN sed -i "s/\r$//" /entrypoint.sh /directory-page.sh && chmod +x /entrypoint.sh /directory-page.sh

EXPOSE 80

# First run entrypoint (creates env.js), then start nginx
ENTRYPOINT ["/entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
