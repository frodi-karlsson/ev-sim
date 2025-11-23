FROM node:24-bullseye AS build

RUN npm install -g pnpm@10.18.1

WORKDIR /app

COPY rest/package.json rest/pnpm-lock.yaml* ./rest/
COPY protobuf/ ./protobuf/
COPY migrations ./migrations/

WORKDIR /app/rest
RUN pnpm install

COPY rest/ ./

RUN pnpm run build

FROM node:24-bullseye-slim

WORKDIR /app

ENV NODE_ENV=production

COPY --from=build /app/rest/node_modules ./node_modules
COPY --from=build /app/rest/dist ./dist
COPY --from=build /app/protobuf ./protobuf

EXPOSE 8001

CMD ["node", "dist/src/index.js"]
