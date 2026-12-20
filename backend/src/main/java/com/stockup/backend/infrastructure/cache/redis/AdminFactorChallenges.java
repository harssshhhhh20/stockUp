package com.stockup.backend.infrastructure.cache.redis;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

@Component
public class AdminFactorChallenges {

    private static final Duration CHALLENGE_TTL = Duration.ofMinutes(5);
    private static final Duration REPLAY_TTL = Duration.ofMinutes(2);
    private static final int MAX_ATTEMPTS = 5;
    private static final DefaultRedisScript<String> ATTEMPT = new DefaultRedisScript<>("""
            local value = redis.call('GET', KEYS[1])
            if not value then return nil end
            local account, attempts = string.match(value, '^([^:]+):(%d+)$')
            attempts = tonumber(attempts)
            if attempts >= tonumber(ARGV[1]) then return nil end
            redis.call('SET', KEYS[1], account .. ':' .. (attempts + 1), 'KEEPTTL')
            return account
            """, String.class);

    private final StringRedisTemplate redis;

    public AdminFactorChallenges(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public UUID start(UUID accountId) {
        UUID challenge = UUID.randomUUID();
        redis.opsForValue().set(key(challenge), accountId + ":0", CHALLENGE_TTL);
        return challenge;
    }

    public UUID attempt(UUID challenge) {
        String accountId = redis.execute(ATTEMPT, List.of(key(challenge)), String.valueOf(MAX_ATTEMPTS));
        return accountId == null ? null : UUID.fromString(accountId);
    }

    public boolean claimCode(UUID accountId, long timeStep) {
        return Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(
                "auth:admin-totp:" + accountId + ":" + timeStep, "1", REPLAY_TTL));
    }

    public boolean consume(UUID challenge) {
        return redis.opsForValue().getAndDelete(key(challenge)) != null;
    }

    private String key(UUID challenge) {
        return "auth:admin-challenge:" + challenge;
    }
}
