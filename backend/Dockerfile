FROM maven:3.9.16-eclipse-temurin-25-noble AS build
WORKDIR /build

ENV MAVEN_ARGS="--batch-mode --no-transfer-progress -Daether.connector.http.retryHandler.count=5 -Daether.connector.http.retryHandler.intervalMax=120000 -Daether.connector.http.retryHandler.serviceUnavailable=429,502,503,504"

# Cache dependencies before copying sources, which change more often.
COPY backend/pom.xml ./
RUN mvn dependency:resolve

COPY backend/src/ src/
RUN mvn -DskipTests package

FROM eclipse-temurin:25-jre-noble
RUN apt-get update \
    && apt-get install -y --only-upgrade --no-install-recommends login passwd perl-base dpkg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /build/target/backend-*.jar /app/backend.jar
COPY backend/start.sh /app/start.sh
COPY admin/index.html admin/console.js /app/public/admin/
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["sh", "/app/start.sh"]
