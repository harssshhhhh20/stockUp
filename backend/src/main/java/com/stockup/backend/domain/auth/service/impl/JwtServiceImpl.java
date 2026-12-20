package com.stockup.backend.domain.auth.service.impl;

import com.stockup.backend.common.config.properties.AppProperties;
import com.stockup.backend.domain.user.entity.User;
import io.jsonwebtoken.JwtException;
import com.stockup.backend.domain.auth.service.JwtService;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtServiceImpl implements JwtService {

    private final AppProperties appProperties;
    private final SecretKey secretKey;

    public JwtServiceImpl(AppProperties appProperties) {
        this.appProperties = appProperties;

        String secret = appProperties.getJwt().getSecret();

        // A blank value here usually means JWT_SECRET is set to "" somewhere
        // (an empty entry in .env overrides the default rather than falling
        // back to it). Say so, instead of failing with a key-length error.
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(
                    "app.jwt.secret is empty. Remove the empty JWT_SECRET entry "
                            + "from your .env (comment it out to use the default), "
                            + "or set it to a long random value."
            );
        }

        this.secretKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public String issue(User user, UUID sessionId, Purpose purpose) {
        Instant now = Instant.now();
        long lifetime = purpose == Purpose.REFRESH
                ? appProperties.getJwt().getRefreshTokenExpirySeconds()
                : appProperties.getJwt().getAccessTokenExpirySeconds();
        return Jwts.builder()
                .subject(user.getEmail())
                .claim("account_id", user.getId().toString())
                .claim("session_id", sessionId.toString())
                .claim("purpose", purpose.name())
                .issuer(appProperties.getJwt().getIssuer())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(lifetime)))
                .signWith(secretKey)
                .compact();
    }

    @Override
    public Credential validate(String token, Purpose purpose) {
        try {
            var claims = Jwts.parser()
                    .verifyWith(secretKey)
                    .requireIssuer(appProperties.getJwt().getIssuer())
                    .require("purpose", purpose.name())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            String account = claims.get("account_id", String.class);
            String session = claims.get("session_id", String.class);
            if (account == null || session == null || claims.getSubject() == null || claims.getExpiration() == null) {
                return null;
            }
            return new Credential(claims.getSubject(), UUID.fromString(account), UUID.fromString(session));
        } catch (JwtException | IllegalArgumentException invalid) {
            return null;
        }
    }

    @Override
    public boolean isForAccount(Credential credential, User user) {
        return credential.accountId().equals(user.getId());
    }
}
