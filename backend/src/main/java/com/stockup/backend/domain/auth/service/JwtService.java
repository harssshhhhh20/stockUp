package com.stockup.backend.domain.auth.service;

import com.stockup.backend.domain.user.entity.User;

public interface JwtService {

    String generateAccessToken(User user);

    String generateRefreshToken(User user);

    String extractEmail(String token);

    boolean isTokenValid(String token);

    boolean isForAccount(String token, User user);
}