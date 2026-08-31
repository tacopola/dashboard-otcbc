FROM node:20-alpine AS base
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .

# Real secrets are supplied at runtime via env_file; next build only needs
# *some* value present so the JWT_SECRET startup check doesn't throw during
# the build's page-data-collection step.
ENV JWT_SECRET=build_time_placeholder
ENV DATABASE_URL=postgres://placeholder:placeholder@localhost:5432/placeholder
RUN npm run build

EXPOSE 3000
CMD ["sh", "-c", "npm run db:migrate && npm start"]
