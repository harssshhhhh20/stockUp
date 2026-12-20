package com.stockup.backend.domain.auth.exception;

import com.stockup.backend.common.exceptions.model.BaseException;
import org.springframework.http.HttpStatus;

public class AdminFactorException extends BaseException {

    public AdminFactorException(String message) {
        super(message, HttpStatus.UNAUTHORIZED);
    }
}
