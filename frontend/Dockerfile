# Build the SPA, then serve it with nginx, which also proxies /api to the backend.
FROM node:24.22.1-alpine AS build
WORKDIR /app
# Same npm major that generated package-lock.json (npm 10 misreads its optional esbuild binaries).
RUN npm install -g npm@11
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY nginx-app.conf /etc/nginx/app.conf
COPY nginx-security-headers.conf /etc/nginx/security-headers.conf
COPY nginx-http.conf /etc/nginx/http.conf
COPY nginx-https.conf.template /etc/nginx/https.conf.template
COPY --chmod=755 40-site.sh /docker-entrypoint.d/40-site.sh
RUN rm -f /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80 443
