# Build the React app, then serve it with nginx (which also proxies /api)
FROM node:24.22.1-alpine AS build
WORKDIR /app
# npm 11, same as the lock file (npm 10 breaks the esbuild install)
RUN npm install -g npm@11
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stable branch, pinned to the patch release; bump it with every nginx security release
FROM nginx:1.30.6-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY nginx-app.conf /etc/nginx/app.conf
COPY nginx-security-headers.conf /etc/nginx/security-headers.conf
COPY nginx-http.conf /etc/nginx/http.conf
COPY nginx-https.conf.template /etc/nginx/https.conf.template
COPY --chmod=755 40-site.sh /docker-entrypoint.d/40-site.sh
RUN rm -f /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80 443
