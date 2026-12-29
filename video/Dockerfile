# The video renderer (TD-20). The tag is playwright-core's version in
# package.json: the browser inside belongs to it (test/versions.test.js).
FROM mcr.microsoft.com/playwright:v1.63.0-noble

# DejaVu and Liberation: every letter a design's own font may lack.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core fonts-liberation \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src

USER pwuser
# A picture at a time touches the file; three quiet minutes mean it hangs.
HEALTHCHECK --interval=60s --timeout=10s --start-period=30s --retries=2 \
  CMD node -e "process.exit(Date.now()-require('fs').statSync(require('os').tmpdir()+'/ivy-video-alive').mtimeMs<180000?0:1)"
CMD ["node", "src/index.js"]
