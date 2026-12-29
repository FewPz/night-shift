# Everything that runs in production. Build it from the root of the repository, see docs/DEPLOYMENT.md.
FROM oven/bun:1.4.0-alpine AS bun

# The game server and Vite need Node.js, the api needs Bun.
FROM node:24-alpine AS source
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock tsconfig.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/game-server/package.json apps/game-server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY art/package.json art/
COPY e2e/package.json e2e/
RUN bun install --frozen-lockfile
COPY packages packages
COPY apps apps

FROM source AS api
USER node
WORKDIR /app/apps/api
CMD ["bun", "src/main.ts"]

FROM source AS game-server
USER node
WORKDIR /app/apps/game-server
CMD ["node", "--import", "tsx", "src/main.ts"]

# The addresses become part of the code that browsers load, so another domain needs another build.
FROM source AS web
ARG VITE_API_URL
ARG VITE_GAME_SERVER_URL
RUN VITE_API_URL=$VITE_API_URL VITE_GAME_SERVER_URL=$VITE_GAME_SERVER_URL bun run build
USER node
WORKDIR /app/apps/web
# Bun serves the `fetch` of the default export.
CMD ["bun", "dist/server/server.js"]

FROM caddy:2-alpine AS caddy
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web /app/apps/web/dist/client /srv
