#!/bin/sh
# Container start: fresh database from the seed (stored offers, no accounts), then the usual launcher
# (AI service + website + offer collection every 6 h).
set -e
cd /home/node/app

[ -f prisma/dev.db ] || cp prisma/seed.db prisma/dev.db

# the collector reads .env; AUTH_SECRET comes from the Space secret if set, otherwise the launcher creates one
cat > .env <<EOF
DATABASE_URL="file:./dev.db"
SMARTSTAY_API_URL="$SMARTSTAY_API_URL"
PYTHON="$PYTHON"
EOF
if [ -n "$AUTH_SECRET" ]; then echo "AUTH_SECRET=\"$AUTH_SECRET\"" >> .env; fi

npx prisma db push --skip-generate
exec node scripts/lancer.mjs start
