package com.stockup.backend.domain.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record AdjustBharosaScoreRequest(

        @NotNull(message = "Delta is required.")
        @jakarta.validation.constraints.Min(-100)
        @jakarta.validation.constraints.Max(100)
        Integer delta,

        @NotBlank(message = "Reason is required.")
        @jakarta.validation.constraints.Size(max = 240)
        String reason

) {
}
