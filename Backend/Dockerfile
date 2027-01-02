FROM node:22-alpine AS build
WORKDIR /app

RUN npm install --global pnpm@9
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig*.json ./
COPY src ./src
RUN pnpm build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

RUN npm install --global pnpm@9
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile

RUN addgroup -S hems && adduser -S hems -G hems && mkdir -p /app/uploads && chown -R hems:hems /app
COPY --from=build --chown=hems:hems /app/dist ./dist
USER hems

EXPOSE 4000
CMD ["node", "dist/server.js"]
