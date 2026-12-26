package com.stockup.backend.domain.auth.service.impl;

import com.stockup.backend.domain.auth.dto.request.RefreshTokenRequest;
import com.stockup.backend.domain.auth.dto.request.RequestOtpRequest;
import com.stockup.backend.domain.auth.dto.request.VerifyOtpRequest;
import com.stockup.backend.domain.auth.dto.request.VerifyAdminFactorRequest;
import com.stockup.backend.domain.auth.dto.response.AuthResponse;
import com.stockup.backend.common.config.properties.AppProperties;
import com.stockup.backend.domain.auth.service.AuthService;
import com.stockup.backend.domain.auth.service.AdminSecondFactor;
import com.stockup.backend.domain.auth.service.AuthSessions;
import com.stockup.backend.domain.auth.service.JwtService.Purpose;
import com.stockup.backend.domain.auth.service.JwtService;
import com.stockup.backend.domain.auth.service.OtpService;
import com.stockup.backend.domain.user.entity.User;
import com.stockup.backend.domain.user.entity.enums.AccountStatus;
import com.stockup.backend.domain.user.entity.enums.Role;
import com.stockup.backend.domain.auth.exception.InvalidTokenException;
import com.stockup.backend.domain.user.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Locale;
import java.util.UUID;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class AuthServiceImpl implements AuthService {

    private final OtpService otpService;
    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final AuthSessions sessions;
    private final AppProperties properties;
    private final AdminSecondFactor adminSecondFactor;

    public AuthServiceImpl(
            OtpService otpService,
            UserRepository userRepository,
            JwtService jwtService,
            AuthSessions sessions,
            AppProperties properties,
            AdminSecondFactor adminSecondFactor
    ) {
        this.otpService = otpService;
        this.userRepository = userRepository;
        this.jwtService = jwtService;
        this.sessions = sessions;
        this.properties = properties;
        this.adminSecondFactor = adminSecondFactor;
    }

    @Override
    public void requestOtp(RequestOtpRequest request) {
        otpService.generateOtp(normalizeEmail(request.email()));
    }

    @Override
    public AuthResponse verifyOtp(VerifyOtpRequest request) {

        String email = normalizeEmail(request.email());
        otpService.verifyOtp(email, request.otp());

        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);

        boolean newUser = false;

        if (user == null) {
            newUser = userRepository.insertVerifiedAccount(UUID.randomUUID(), email) == 1;
            user = userRepository.findByEmailIgnoreCase(email).orElseThrow(InvalidTokenException::new);
        }

        if (user.getAccountStatus() != AccountStatus.ACTIVE) throw new InvalidTokenException();

        var sessionId = sessions.start(user.getId(), Duration.ofSeconds(properties.getJwt().getRefreshTokenExpirySeconds()));
        return new AuthResponse(
                jwtService.issue(user, sessionId, Purpose.ACCESS),
                jwtService.issue(user, sessionId, Purpose.REFRESH),
                newUser
        );
    }

    @Override
    public String refreshAccessToken(RefreshTokenRequest request) {
        var credential = jwtService.validate(request.refreshToken(), Purpose.REFRESH);
        if (credential == null || !sessions.active(credential)) throw new InvalidTokenException();
        var user = userRepository.findByEmail(credential.email())
                .filter(account -> account.getAccountStatus() == AccountStatus.ACTIVE)
                .filter(account -> jwtService.isForAccount(credential, account))
                .orElseThrow(InvalidTokenException::new);
        return jwtService.issue(user, credential.sessionId(), Purpose.ACCESS);
    }

    @Override
    public void logout(RefreshTokenRequest request) {
        var credential = jwtService.validate(request.refreshToken(), Purpose.REFRESH);
        if (credential != null) sessions.revoke(credential);
    }

    @Override
    public UUID beginAdminSignIn(VerifyOtpRequest request) {
        String email = normalizeEmail(request.email());
        otpService.verifyOtp(email, request.otp());
        var user = userRepository.findByEmailIgnoreCase(email)
                .filter(this::isActiveAdmin)
                .orElseThrow(() -> new AccessDeniedException("Admin access required."));
        return adminSecondFactor.begin(user);
    }

    @Override
    public String createAdminSession(VerifyAdminFactorRequest request) {
        UUID accountId = adminSecondFactor.attempt(request.challenge());
        var user = userRepository.findById(accountId)
                .filter(this::isActiveAdmin)
                .orElseThrow(() -> new AccessDeniedException("Admin access required."));
        adminSecondFactor.verify(user, request.challenge(), request.code());
        var sessionId = sessions.start(user.getId(), Duration.ofSeconds(properties.getJwt().getAccessTokenExpirySeconds()));
        return jwtService.issue(user, sessionId, Purpose.ADMIN_MFA);
    }

    private boolean isActiveAdmin(User account) {
        return account.getAccountStatus() == AccountStatus.ACTIVE && account.getRoles().contains(Role.ADMIN);
    }

    @Override
    public void revokeAdminSession(String token) {
        var credential = jwtService.validate(token, Purpose.ADMIN_MFA);
        if (credential != null) sessions.revoke(credential);
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
