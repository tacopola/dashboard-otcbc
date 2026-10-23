FROM node:24.22.1-alpine
WORKDIR /app
ENV NODE_ENV=production

# su-exec: start as root only to fix the uploads folder's owner, then drop to "node".
RUN apk add --no-cache su-exec
# Same npm major that generated package-lock.json (npm 10 misreads its optional esbuild binaries).
RUN npm install -g npm@11
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
RUN chmod +x docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["sh", "-c", "npm run db:migrate && npm start"]
