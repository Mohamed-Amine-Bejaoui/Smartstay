# SmartStay Tunis — one container: website (Next.js, port 7860) + AI service (Python, internal port 8000)
# Built for Hugging Face Spaces (Docker SDK), works on any Docker host.
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# AI service dependencies (CatBoost model)
COPY ai/requirements.txt /tmp/requirements.txt
RUN python3 -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir -r /tmp/requirements.txt

# Hugging Face runs the container as user 1000 (= "node" in this image)
USER node
WORKDIR /home/node/app
ENV NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_URL="file:./dev.db"

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node prisma/schema.prisma prisma/schema.prisma
RUN npm ci

COPY --chown=node:node . .
RUN cp prisma/seed.db prisma/dev.db && npm run build && rm prisma/dev.db \
 && chmod +x docker/start.sh

ENV NODE_ENV=production \
    PORT=7860 \
    PYTHON=/opt/venv/bin/python \
    SMARTSTAY_API_URL="http://127.0.0.1:8000" \
    COOKIE_IN_IFRAME=1
EXPOSE 7860
CMD ["docker/start.sh"]
