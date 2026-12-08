# One image: builds the React client, then Express serves client + API + sockets on a single port.
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY . .
RUN npm -w server run tenant:schema && npx -w server prisma generate && npm -w client run build && npm prune --omit=dev

FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
WORKDIR /app/server
EXPOSE 10000
# db push is non-destructive here (no --accept-data-loss): it aborts instead of dropping data.
CMD ["sh", "-c", "node ../node_modules/prisma/build/index.js db push --skip-generate && node scripts/tenant-sync.js && node prisma/seed.js && node src/index.js"]
