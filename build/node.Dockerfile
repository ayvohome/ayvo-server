# Für Domains, deren Repository ein Node-Projekt ohne eigenes Dockerfile ist (package.json mit "start", optional "build")
FROM node:24-alpine
WORKDIR /app
COPY . .
RUN rm -rf .git && if [ -f package-lock.json ]; then npm ci; else npm install; fi && npm run build --if-present
RUN mkdir -p /daten && chown node:node /daten
USER node
CMD ["npm", "start"]
