FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY --chown=nginx:nginx site/ /srv/skyticket/
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=4s --retries=3 \
  CMD wget -q -T 3 -O /dev/null http://127.0.0.1:8080/ || exit 1
ENTRYPOINT ["nginx", "-g", "daemon off;"]
