FROM node:20-bullseye AS build

RUN npm install -g pnpm@10.18.1

WORKDIR /app

COPY rest/package.json rest/pnpm-lock.yaml* ./
RUN pnpm install

COPY rest/ ./
COPY protobuf/ ./protobuf

# Run buf generate and TypeScript compile with PATH including node_modules/.bin
RUN export PATH=$PATH:/app/node_modules/.bin \
    && cd protobuf && buf generate \
    && cd /app && tsc

FROM node:20-bullseye-slim

WORKDIR /app

ENV NODE_ENV=production

COPY rest/package.json rest/pnpm-lock.yaml* ./
RUN npm install -g pnpm@10.18.1 && pnpm install --prod --frozen-lockfile --prefer-offline

COPY --from=build /app/dist ./dist
COPY --from=build /app/protobuf ./protobuf

EXPOSE 8001

CMD ["node", "dist/src/index.js"]
