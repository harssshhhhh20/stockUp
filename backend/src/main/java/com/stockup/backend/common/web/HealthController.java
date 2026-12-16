package com.stockup.backend.common.web;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

    public static final String PATH = "/api/health";

    @GetMapping(path = PATH, produces = MediaType.TEXT_PLAIN_VALUE)
    public String liveness() {
        return "UP";
    }
}
