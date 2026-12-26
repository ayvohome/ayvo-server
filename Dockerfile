# Server-Verwaltung: braucht den Docker-Socket und das Projekt-Verzeichnis (für Updates mit git und docker compose)
FROM node:24-alpine
RUN apk add --no-cache docker-cli docker-cli-compose git openssh-client
RUN git config --system --add safe.directory '*'
WORKDIR /app
COPY access.js konsole.js lib.js mail.js server.js sites.js ./
COPY build ./build
COPY public ./public
ENV PORT=3100
EXPOSE 3100
CMD ["node", "server.js"]
