package com.stockup.backend.domain.auth.service;

import java.time.Duration;
import java.util.UUID;

public interface AuthSessions {

    UUID start(UUID accountId, Duration lifetime);

    boolean active(JwtService.Credential credential);

    void revoke(JwtService.Credential credential);
}
