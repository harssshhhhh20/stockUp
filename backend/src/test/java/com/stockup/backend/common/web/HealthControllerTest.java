package com.stockup.backend.common.web;

import com.stockup.backend.common.security.CorsConfig;
import com.stockup.backend.common.security.RestAccessDeniedHandler;
import com.stockup.backend.common.security.RestAuthenticationEntryPoint;
import com.stockup.backend.common.security.SecurityConfig;
import com.stockup.backend.domain.auth.service.JwtService;
import com.stockup.backend.domain.user.service.UserDetailsServiceImpl;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.User;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(HealthController.class)
@Import({SecurityConfig.class, CorsConfig.class, RestAccessDeniedHandler.class, RestAuthenticationEntryPoint.class})
class HealthControllerTest {

    @Autowired MockMvc mvc;
    @MockitoBean JwtService jwtService;
    @MockitoBean UserDetailsServiceImpl userDetailsService;

    @Test
    void getHealthIsPublicAndReturnsPlainText() throws Exception {
        mvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_PLAIN))
                .andExpect(content().string("UP"));
        verifyNoInteractions(jwtService, userDetailsService);
    }

    @Test
    void healthDoesNotResolveBearerCredentials() throws Exception {
        mvc.perform(get("/api/health").header(HttpHeaders.AUTHORIZATION, "Bearer fixture"))
                .andExpect(status().isOk())
                .andExpect(content().string("UP"));
        verifyNoInteractions(jwtService, userDetailsService);
    }

    @Test
    void rootOtherHealthMethodsAndPrivateRoutesStillRequireAuthentication() throws Exception {
        mvc.perform(get("/")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/health")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/health/details")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/users/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/users")).andExpect(status().isUnauthorized());
    }

    @Test
    void authenticatedCustomerStillCannotAccessAdminRoutes() throws Exception {
        String email = "customer@example.test";
        when(jwtService.isTokenValid("fixture")).thenReturn(true);
        when(jwtService.extractEmail("fixture")).thenReturn(email);
        when(userDetailsService.loadForToken(email, "fixture")).thenReturn(
                User.withUsername(email).password("").authorities("CUSTOMER").build());

        mvc.perform(get("/api/v1/admin/users").header(HttpHeaders.AUTHORIZATION, "Bearer fixture"))
                .andExpect(status().isForbidden());
    }
}
