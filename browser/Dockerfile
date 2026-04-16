FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV DISPLAY=:99
ENV TARGET_URL=https://example.com

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fluxbox \
    supervisor \
    websockify \
    x11vnc \
    xvfb \
    novnc \
    ca-certificates \
    fonts-liberation \
    xdg-utils \
    procps \
    && rm -rf /var/lib/apt/lists/*

COPY supervisord.conf /etc/supervisor/conf.d/traceless.conf
COPY start-browser.sh /usr/local/bin/start-browser.sh

RUN chmod +x /usr/local/bin/start-browser.sh

EXPOSE 6080 9222

CMD ["/usr/bin/supervisord", "-n", "-c", "/etc/supervisor/supervisord.conf"]

