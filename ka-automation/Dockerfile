# Use the official Playwright image — includes Chromium and all OS dependencies
FROM mcr.microsoft.com/playwright:v1.59.1-jammy

WORKDIR /app

# Install dependencies first (layer cache)
COPY package*.json ./
RUN npm ci

# Copy source and build
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD curl -sf http://localhost:${PORT:-4000}/health || exit 1

EXPOSE 4000

# Run as non-root (node user exists in the Playwright base image)
USER pwuser

CMD ["node", "dist/server.js"]
