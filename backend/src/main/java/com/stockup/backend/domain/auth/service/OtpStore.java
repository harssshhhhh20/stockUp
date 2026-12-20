package com.stockup.backend.domain.auth.service;

public interface OtpStore {

    enum Verification { ACCEPTED, INCORRECT, EXPIRED }

    void save(String email, String otp);

    Verification consume(String email, String otp);
}
