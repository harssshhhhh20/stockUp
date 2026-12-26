FROM maven:3.9.16-eclipse-temurin-25-noble AS build
WORKDIR /build

RUN <<'SETUP'
cat > /usr/local/bin/mvn-build <<'SCRIPT'
#!/bin/sh
set -eu

log=$(mktemp)
trap 'rm -f "$log"' EXIT
for delay in 5 10 20 0; do
    status=0
    mvn --settings /build/.mvn/settings.xml --batch-mode --no-transfer-progress \
        --strict-checksums -Daether.connector.http.retryHandler.count=0 \
        -U "$@" >"$log" 2>&1 || status=$?
    cat "$log"
    [ "$status" -eq 0 ] && exit 0
    if [ "$delay" -eq 0 ] || ! grep -Eiq \
        '(status code|HTTP(/[^ ]+)?)[^[:digit:]]*(429|502|503|504)\b|timed out|connection reset|temporary failure in name resolution' "$log"; then
        exit "$status"
    fi
    echo "Transient Maven download error. Retrying in ${delay}s."
    sleep "$delay"
done
SCRIPT
chmod +x /usr/local/bin/mvn-build
SETUP

# Cache dependencies before copying sources, which change more often.
COPY backend/pom.xml ./
COPY backend/.mvn/settings.xml .mvn/settings.xml
RUN mvn-build dependency:go-offline

COPY backend/src/ src/
RUN mvn-build -DskipTests package

FROM eclipse-temurin:25-jre-noble
RUN apt-get update \
    && apt-get install -y --only-upgrade --no-install-recommends login passwd perl-base dpkg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /build/target/backend-*.jar /app/backend.jar
COPY backend/start.sh /app/start.sh
COPY admin/index.html admin/console.js admin/stockup.png /app/public/admin/
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["sh", "/app/start.sh"]
