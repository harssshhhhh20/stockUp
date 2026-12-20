package com.stockup.backend.domain.auth.service;

import com.eatthepath.otp.TimeBasedOneTimePasswordGenerator;
import com.stockup.backend.domain.auth.exception.AdminFactorException;
import com.stockup.backend.domain.user.entity.User;
import com.stockup.backend.infrastructure.cache.redis.AdminFactorChallenges;
import org.apache.commons.codec.binary.Base32;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.security.InvalidKeyException;
import java.time.Instant;
import java.util.UUID;

@Service
public class AdminSecondFactor {

    private final AdminFactorChallenges challenges;
    private final TimeBasedOneTimePasswordGenerator totp = new TimeBasedOneTimePasswordGenerator();
    private final String adminEmail;
    private final SecretKey secret;

    public AdminSecondFactor(AdminFactorChallenges challenges,
                             @Value("${stockup.admin.email:}") String adminEmail,
                             @Value("${stockup.admin.totp-secret:}") String encodedSecret) {
        this.challenges = challenges;
        this.adminEmail = adminEmail.trim();

        if (encodedSecret.isBlank()) {
            this.secret = null;
        } else {
            String normalized = encodedSecret.trim().toUpperCase(java.util.Locale.ROOT);
            if (!normalized.matches("[A-Z2-7]{32}")) {
                throw new IllegalStateException("ADMIN_TOTP_SECRET must be a 32-character Base32 authenticator key.");
            }
            this.secret = new SecretKeySpec(new Base32().decode(normalized), totp.getAlgorithm());
        }
    }

    public UUID begin(User account) {
        requireEnrollment(account);
        return challenges.start(account.getId());
    }

    public UUID attempt(UUID challenge) {
        UUID accountId = challenges.attempt(challenge);
        if (accountId == null) {
            throw new AdminFactorException("This sign-in expired or reached its attempt limit. Start again.");
        }
        return accountId;
    }

    public void verify(User account, UUID challenge, String code) {
        requireEnrollment(account);
        long seconds = totp.getTimeStep().toSeconds();
        long currentStep = Instant.now().getEpochSecond() / seconds;
        int supplied = Integer.parseInt(code);

        for (long timeStep : new long[]{currentStep, currentStep - 1, currentStep + 1}) {
            if (matches(supplied, Instant.ofEpochSecond(timeStep * seconds))) {
                if (!challenges.claimCode(account.getId(), timeStep)) {
                    throw new AdminFactorException("That code was already used. Try the next authenticator code.");
                }
                if (!challenges.consume(challenge)) {
                    throw new AdminFactorException("This sign-in expired. Start again.");
                }
                return;
            }
        }
        throw new AdminFactorException("That authenticator code didn’t match. Try again.");
    }

    private void requireEnrollment(User account) {
        if (secret == null || !adminEmail.equalsIgnoreCase(account.getEmail())) {
            throw new AccessDeniedException("Authenticator setup is required for this admin.");
        }
    }

    private boolean matches(int code, Instant at) {
        try {
            return totp.validateOneTimePassword(secret, at, code);
        } catch (InvalidKeyException invalid) {
            throw new IllegalStateException("Could not verify the admin authenticator.", invalid);
        }
    }
}
