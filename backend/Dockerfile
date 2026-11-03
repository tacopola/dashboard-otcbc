FROM node:24.22.1-alpine
WORKDIR /app
ENV NODE_ENV=production

# su-exec lets the entrypoint switch from root to "node"
RUN apk add --no-cache su-exec
# npm 11, same as the lock file (npm 10 breaks the esbuild install)
RUN npm install -g npm@11
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
RUN chmod +x docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
# Migrations run in the compose "migrate" service, as the table owner
CMD ["npm", "start"]
