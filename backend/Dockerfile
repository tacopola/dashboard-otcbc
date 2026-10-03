FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# Same npm major that generated package-lock.json (npm 10 misreads its optional esbuild binaries).
RUN npm install -g npm@11
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 3000
CMD ["sh", "-c", "npm run db:migrate && npm start"]
