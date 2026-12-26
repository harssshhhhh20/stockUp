package com.stockup.backend.common.security;

import com.stockup.backend.common.web.HealthController;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

@Configuration
public class SecurityConfig {

    static final RequestMatcher LIVENESS_GET =
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, HealthController.PATH);

    private static final PathPatternRequestMatcher.Builder PATHS = PathPatternRequestMatcher.withDefaults();
    static final RequestMatcher ADMIN_API = PATHS.matcher("/api/v1/admin/**");

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RestAccessDeniedHandler restAccessDeniedHandler;
    private final RestAuthenticationEntryPoint restAuthenticationEntryPoint;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            RestAccessDeniedHandler restAccessDeniedHandler,
            RestAuthenticationEntryPoint restAuthenticationEntryPoint
    ) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.restAccessDeniedHandler = restAccessDeniedHandler;
        this.restAuthenticationEntryPoint = restAuthenticationEntryPoint;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {

        http
                .cors(Customizer.withDefaults())

                .csrf(csrf -> csrf.disable())

                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

                .authorizeHttpRequests(auth -> auth
                        // CORS preflight carries no credentials — it must never be authorized.
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(LIVENESS_GET).permitAll()
                        .requestMatchers(HttpMethod.GET, "/admin/stockup.png").permitAll()
                        .requestMatchers(HttpMethod.HEAD, "/admin/stockup.png").permitAll()

                        .requestMatchers(
                                "/actuator/health",
                                "/admin/index.html",
                                "/admin/console.js",
                                "/api/v1/auth/request-otp",
                                "/api/v1/auth/verify-otp",
                                "/api/v1/auth/refresh",
                                "/api/v1/auth/logout"
                        ).permitAll()

                        // Menu card photos, so <Image> can load them without a token.
                        .requestMatchers(HttpMethod.GET, "/api/v1/stores/*/menu-images/*").permitAll()

                        // Cookie-authenticated writes require a non-simple header. Admin CORS allows only same-origin traffic.
                        .requestMatchers(request -> ADMIN_API.matches(request)
                                && !HttpMethod.GET.matches(request.getMethod())
                                && !HttpMethod.HEAD.matches(request.getMethod())
                                && !"1".equals(request.getHeader("X-StockUp-Admin"))).denyAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/session", "/api/v1/admin/session/challenge",
                                "/api/v1/admin/session/logout").permitAll()
                        .requestMatchers(ADMIN_API).hasAuthority("ADMIN")

                        .anyRequest().authenticated()
                )

                .exceptionHandling(exceptionHandling -> exceptionHandling
                        .authenticationEntryPoint(restAuthenticationEntryPoint)
                        .accessDeniedHandler(restAccessDeniedHandler)
                )

                .httpBasic(httpBasic -> httpBasic.disable())

                .formLogin(form -> form.disable())

                .logout(logout -> logout.disable())
                .addFilterBefore(
                        jwtAuthenticationFilter,
                        UsernamePasswordAuthenticationFilter.class
                );

        return http.build();
    }
}
