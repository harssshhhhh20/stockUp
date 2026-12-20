package com.stockup.backend.domain.auth.service;

import com.stockup.backend.domain.auth.dto.request.RefreshTokenRequest;
import com.stockup.backend.domain.auth.dto.request.RequestOtpRequest;
import com.stockup.backend.domain.auth.dto.request.VerifyOtpRequest;
import com.stockup.backend.domain.auth.dto.request.VerifyAdminFactorRequest;
import java.util.UUID;
import com.stockup.backend.domain.auth.dto.response.AuthResponse;

public interface AuthService {

    void requestOtp(RequestOtpRequest request);

    AuthResponse verifyOtp(VerifyOtpRequest request);

    UUID beginAdminSignIn(VerifyOtpRequest request);

    String createAdminSession(VerifyAdminFactorRequest request);

    void revokeAdminSession(String token);

    void logout(RefreshTokenRequest request);

    String refreshAccessToken(RefreshTokenRequest request);

}