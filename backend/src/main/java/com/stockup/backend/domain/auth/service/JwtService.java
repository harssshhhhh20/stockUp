package com.stockup.backend.domain.auth.service;

import com.stockup.backend.domain.user.entity.User;
import java.util.UUID;

public interface JwtService {

    enum Purpose { ACCESS, REFRESH, ADMIN_MFA }

    record Credential(String email, UUID accountId, UUID sessionId) {}

    String issue(User user, UUID sessionId, Purpose purpose);

    Credential validate(String token, Purpose purpose);

    boolean isForAccount(Credential credential, User user);
}
