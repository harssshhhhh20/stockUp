package com.stockup.backend.infrastructure.cache.redis;

import com.stockup.backend.domain.auth.exception.OtpRateLimitedException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
public class PickupAttemptLimiter {

    private static final int MAX_ATTEMPTS = 5;
    private static final DefaultRedisScript<Long> RECORD = new DefaultRedisScript<>("""
            local count = redis.call('INCR', KEYS[1])
            if count == 1 then redis.call('EXPIRE', KEYS[1], 600) end
            return count
            """, Long.class);

    private final StringRedisTemplate redis;

    public PickupAttemptLimiter(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public void checkAndRecord(UUID reservationId) {
        Long attempts = redis.execute(RECORD, List.of("pickup:attempts:" + reservationId));
        if (attempts == null) throw new IllegalStateException("Pickup verification did not complete.");
        if (attempts > MAX_ATTEMPTS) {
            throw new OtpRateLimitedException("Too many pickup code attempts. Try again in 10 minutes.");
        }
    }
}
