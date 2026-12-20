FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
COPY backend/.mvn/ .mvn/
COPY backend/mvnw backend/pom.xml ./
COPY backend/src/ src/
RUN ./mvnw --batch-mode -DskipTests package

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
