# Für Domains, deren Repository nur aus fertigen Dateien besteht (index.html, kein eigenes Dockerfile)
FROM caddy:2-alpine
COPY . /srv
RUN rm -rf /srv/.git /srv/.github && find /srv -name '.env*' -delete && test -f /srv/index.html
CMD exec caddy file-server --root /srv --listen ":${PORT:-3000}"
