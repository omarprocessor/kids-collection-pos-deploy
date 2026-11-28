FROM node:20-bookworm AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
COPY client ./client
COPY vite.config.js postcss.config.js tailwind.config.js ./
COPY public ./public
RUN npm ci && npm run build

FROM python:3.12-slim
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY server/requirements.txt ./server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt gunicorn

COPY server ./server
COPY --from=frontend /app/dist ./dist

ENV FLASK_ENV=production
ENV FLASK_DEBUG=0
ENV PYTHONUNBUFFERED=1
WORKDIR /app/server

EXPOSE 10000
CMD gunicorn -b 0.0.0.0:${PORT:-10000} --workers 1 --threads 8 --timeout 120 "app:application"
