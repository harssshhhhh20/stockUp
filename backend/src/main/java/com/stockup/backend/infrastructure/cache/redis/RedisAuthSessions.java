package com.stockup.backend.infrastructure.cache.redis;

import com.stockup.backend.domain.auth.service.AuthSessions;
import com.stockup.backend.domain.auth.service.JwtService;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.UUID;

@Component
public class RedisAuthSessions implements AuthSessions {

    private final StringRedisTemplate redis;

    public RedisAuthSessions(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public UUID start(UUID accountId, Duration lifetime) {
        UUID sessionId = UUID.randomUUID();
        redis.opsForValue().set(key(sessionId), accountId.toString(), lifetime);
        return sessionId;
    }

    @Override
    public boolean active(JwtService.Credential credential) {
        return credential.accountId().toString().equals(redis.opsForValue().get(key(credential.sessionId())));
    }

    @Override
    public void revoke(JwtService.Credential credential) {
        redis.delete(key(credential.sessionId()));
    }

    private String key(UUID sessionId) {
        return "auth:session:" + sessionId;
    }
}
