FROM oven/bun:1.4.2-alpine AS dependencies
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM dependencies AS development
COPY . .
USER bun
EXPOSE 5173
CMD ["bun", "run", "dev", "--host", "0.0.0.0"]

FROM dependencies AS builder
COPY . .
RUN bun run build

FROM nginxinc/nginx-unprivileged:1.27.5-alpine AS production
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.inc /etc/nginx/security-headers.inc
EXPOSE 8080
