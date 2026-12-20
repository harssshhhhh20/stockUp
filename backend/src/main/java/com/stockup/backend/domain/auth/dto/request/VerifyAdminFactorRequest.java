package com.stockup.backend.domain.auth.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;

public record VerifyAdminFactorRequest(
        @NotNull UUID challenge,
        @NotBlank @Pattern(regexp = "[0-9]{6}", message = "Enter the six-digit authenticator code.") String code
) {}
