package com.stockup.backend.infrastructure.cache.redis;

import com.stockup.backend.common.config.properties.AppProperties;
import com.stockup.backend.domain.auth.service.OtpStore;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import org.springframework.data.redis.core.script.DefaultRedisScript;

@Component
public class RedisOtpStore implements OtpStore {

    private static final String OTP_PREFIX = "otp:email:";
    private static final int MAX_VERIFICATION_FAILURES = 5;
    private static final DefaultRedisScript<Long> VERIFY = new DefaultRedisScript<>("""
            local value = redis.call('GET', KEYS[1])
            if not value then return 0 end
            local code, failures = string.match(value, '^(%d+):(%d+)$')
            if not code then code, failures = value, 0 end
            if code == ARGV[1] then
                redis.call('DEL', KEYS[1])
                return 1
            end
            failures = tonumber(failures) + 1
            if failures >= tonumber(ARGV[2]) then
                redis.call('DEL', KEYS[1])
            else
                redis.call('SET', KEYS[1], code .. ':' .. failures, 'KEEPTTL')
            end
            return -1
            """, Long.class);

    private final StringRedisTemplate redisTemplate;
    private final AppProperties appProperties;

    public RedisOtpStore(
            StringRedisTemplate redisTemplate,
            AppProperties appProperties
    ) {
        this.redisTemplate = redisTemplate;
        this.appProperties = appProperties;
    }

    @Override
    public void save(String email, String otp) {

        redisTemplate.opsForValue().set(
                key(email),
                otp,
                Duration.ofSeconds(appProperties.getOtp().getExpirySeconds())
        );
    }

    @Override
    public Verification consume(String email, String otp) {
        Long result = redisTemplate.execute(VERIFY, List.of(key(email)), otp, String.valueOf(MAX_VERIFICATION_FAILURES));
        if (result == null) throw new IllegalStateException("OTP verification did not complete.");
        if (result == 1L) return Verification.ACCEPTED;
        if (result == -1L) return Verification.INCORRECT;
        return Verification.EXPIRED;
    }

    private String key(String email) {
        return OTP_PREFIX + email;
    }
}