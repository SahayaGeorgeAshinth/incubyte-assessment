# syntax=docker/dockerfile:1

# ---- build the static SPA ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Same-origin by default: nginx proxies /api to the backend, so no CORS is needed.
ARG VITE_API_URL=/api
ARG VITE_CURRENCY=INR
ARG VITE_LOCALE=en-IN
ENV VITE_API_URL=$VITE_API_URL VITE_CURRENCY=$VITE_CURRENCY VITE_LOCALE=$VITE_LOCALE
RUN npm run build

# ---- serve with nginx ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
