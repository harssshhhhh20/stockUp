package com.stockup.backend.domain.auth.service.impl;

import com.stockup.backend.common.config.properties.AppProperties;
import com.stockup.backend.domain.auth.service.JwtService.Purpose;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceImplTest {

    private JwtServiceImpl jwtService;

    @BeforeEach
    void setUp() {

        AppProperties properties = new AppProperties();

        properties.getJwt().setIssuer("stockup");
        properties.getJwt().setSecret("this-is-a-very-long-secret-key-for-testing-only-please-change");
        properties.getJwt().setAccessTokenExpirySeconds(900);
        properties.getJwt().setRefreshTokenExpirySeconds(604800);

        jwtService = new JwtServiceImpl(properties);
    }

    @Test
    void shouldGenerateValidAccessToken() {

        var user = new com.stockup.backend.domain.user.entity.User("abc@gmail.com");
        org.springframework.test.util.ReflectionTestUtils.setField(user, "id", java.util.UUID.randomUUID());
        UUID sessionId = UUID.randomUUID();
        String token = jwtService.issue(user, sessionId, Purpose.ACCESS);

        assertNotNull(token);
        var credential = jwtService.validate(token, Purpose.ACCESS);
        assertNotNull(credential);
        assertEquals("abc@gmail.com", credential.email());
        assertEquals(sessionId, credential.sessionId());
        assertNull(jwtService.validate(token, Purpose.REFRESH));
        assertNull(jwtService.validate(token, Purpose.ADMIN_MFA));
        assertNull(jwtService.validate(jwtService.issue(user, sessionId, Purpose.REFRESH), Purpose.ACCESS));
        assertNull(jwtService.validate(jwtService.issue(user, sessionId, Purpose.ADMIN_MFA), Purpose.ACCESS));
    }

    @Test
    void shouldRejectInvalidToken() {

        String invalidToken = "invalid.jwt.token";

        assertNull(jwtService.validate(invalidToken, Purpose.ACCESS));
    }
}