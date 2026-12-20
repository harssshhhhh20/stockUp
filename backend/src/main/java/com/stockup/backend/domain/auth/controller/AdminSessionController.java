package com.stockup.backend.domain.auth.controller;

import com.stockup.backend.common.config.properties.AppProperties;
import com.stockup.backend.common.response.ApiResponseFactory;
import com.stockup.backend.common.response.ResponseMessage;
import com.stockup.backend.domain.auth.dto.request.VerifyOtpRequest;
import com.stockup.backend.domain.auth.dto.request.VerifyAdminFactorRequest;
import com.stockup.backend.domain.auth.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.time.Duration;

@RestController
@RequestMapping("/api/v1/admin/session")
public class AdminSessionController {

    public static final String COOKIE_NAME = "__Secure-stockup-admin";

    private final AuthService auth;
    private final AppProperties properties;

    public AdminSessionController(AuthService auth, AppProperties properties) {
        this.auth = auth;
        this.properties = properties;
    }

    @PostMapping("/challenge")
    public ResponseEntity<?> challenge(@Valid @RequestBody VerifyOtpRequest request) {
        return ApiResponseFactory.success(ResponseMessage.SUCCESS, auth.beginAdminSignIn(request));
    }

    @PostMapping
    public ResponseEntity<Void> open(@Valid @RequestBody VerifyAdminFactorRequest request) {
        String token = auth.createAdminSession(request);
        Duration lifetime = Duration.ofSeconds(properties.getJwt().getAccessTokenExpirySeconds());
        return withCookie(token, lifetime);
    }

    @GetMapping
    public ResponseEntity<?> session(Principal principal) {
        return ApiResponseFactory.success(ResponseMessage.SUCCESS, principal.getName());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> close(@CookieValue(name = COOKIE_NAME, required = false) String token) {
        auth.revokeAdminSession(token);
        return withCookie("", Duration.ZERO);
    }

    private ResponseEntity<Void> withCookie(String value, Duration lifetime) {
        var cookie = ResponseCookie.from(COOKIE_NAME, value)
                .secure(true)
                .httpOnly(true)
                .sameSite("Strict")
                .path("/api/v1/admin")
                .maxAge(lifetime)
                .build();
        return ResponseEntity.noContent()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .build();
    }
}
