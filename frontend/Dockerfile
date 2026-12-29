# ─────────────────────────────────────────────
# Frontend Dockerfile – React + Vite (Node 20)
# Development stage only (no production build yet)
# ─────────────────────────────────────────────

FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Copy source
COPY . .

# Expose Vite dev server port
EXPOSE 5173

# Install deps at runtime (writes into the named volume)
# then start the Vite dev server
CMD sh -c "npm install && npm run dev -- --host 0.0.0.0"
