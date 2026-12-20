package com.stockup.backend.common.web;

import com.stockup.backend.common.security.CorsConfig;
import com.stockup.backend.common.security.RestAccessDeniedHandler;
import com.stockup.backend.common.security.RestAuthenticationEntryPoint;
import com.stockup.backend.common.security.SecurityConfig;
import com.stockup.backend.domain.auth.service.AuthSessions;
import com.stockup.backend.domain.auth.service.JwtService;
import com.stockup.backend.domain.auth.service.JwtService.Purpose;
import jakarta.servlet.http.Cookie;
import java.util.UUID;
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
    @MockitoBean AuthSessions sessions;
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
    void mobileBearerIsIgnoredByAdminRoutes() throws Exception {
        mvc.perform(get("/api/v1/admin/users").header(HttpHeaders.AUTHORIZATION, "Bearer fixture"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(jwtService, sessions, userDetailsService);
    }

    @Test
    void anAdminCookieLosesAccessWhenTheAdminRoleIsRemoved() throws Exception {
        String email = "former-admin@example.test";
        var credential = new JwtService.Credential(email, UUID.randomUUID(), UUID.randomUUID());
        when(jwtService.validate("fixture", Purpose.ADMIN_MFA)).thenReturn(credential);
        when(sessions.active(credential)).thenReturn(true);
        when(userDetailsService.loadForToken(credential)).thenReturn(
                User.withUsername(email).password("").authorities("CUSTOMER").build());

        mvc.perform(get("/api/v1/admin/users").cookie(new Cookie("__Secure-stockup-admin", "fixture")))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCookieAloneCannotAuthorizeWrites() throws Exception {
        String email = "admin@example.test";
        var credential = new JwtService.Credential(email, UUID.randomUUID(), UUID.randomUUID());
        when(jwtService.validate("fixture", Purpose.ADMIN_MFA)).thenReturn(credential);
        when(sessions.active(credential)).thenReturn(true);
        when(userDetailsService.loadForToken(credential)).thenReturn(
                User.withUsername(email).password("").authorities("ADMIN").build());

        mvc.perform(post("/api/v1/admin/users/" + UUID.randomUUID() + "/suspend")
                        .cookie(new Cookie("__Secure-stockup-admin", "fixture")))
                .andExpect(status().isForbidden());
    }

    @Test
    void unauthorizedOriginCannotPreflightAnAdminWrite() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options("/api/v1/admin/session")
                        .header(HttpHeaders.ORIGIN, "https://other.example.test")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "X-StockUp-Admin"))
                .andExpect(status().isForbidden());
    }
}
