package com.stockup.backend.common.security;

import com.stockup.backend.domain.auth.service.AuthSessions;
import com.stockup.backend.domain.auth.service.JwtService;
import com.stockup.backend.domain.auth.service.JwtService.Purpose;
import com.stockup.backend.domain.auth.controller.AdminSessionController;
import jakarta.servlet.http.Cookie;
import org.springframework.web.util.WebUtils;
import com.stockup.backend.domain.user.service.UserDetailsServiceImpl;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final AuthSessions sessions;
    private final UserDetailsServiceImpl userDetailsService;

    public JwtAuthenticationFilter(
            JwtService jwtService,
            AuthSessions sessions,
            UserDetailsServiceImpl userDetailsService
    ) {
        this.jwtService = jwtService;
        this.sessions = sessions;
        this.userDetailsService = userDetailsService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return SecurityConfig.LIVENESS_GET.matches(request);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        boolean admin = SecurityConfig.ADMIN_API.matches(request);
        String token;
        if (admin) {
            Cookie cookie = WebUtils.getCookie(request, AdminSessionController.COOKIE_NAME);
            token = cookie == null ? null : cookie.getValue();
        } else {
            String header = request.getHeader("Authorization");
            token = header != null && header.startsWith("Bearer ") ? header.substring(7) : null;
        }

        var credential = token == null ? null : jwtService.validate(token, admin ? Purpose.ADMIN_MFA : Purpose.ACCESS);
        if (credential == null || !sessions.active(credential)) {
            filterChain.doFilter(request, response);
            return;
        }

        UserDetails userDetails;
        try {
            userDetails = userDetailsService.loadForToken(credential);
        } catch (UsernameNotFoundException e) {
            filterChain.doFilter(request, response);
            return;
        }

        if (!userDetails.isEnabled() || !userDetails.isAccountNonLocked()) {
            filterChain.doFilter(request, response);
            return;
        }

        var authentication =
                new UsernamePasswordAuthenticationToken(
                        userDetails,
                        null,
                        userDetails.getAuthorities()
                );

        SecurityContextHolder.getContext()
                .setAuthentication(authentication);

        filterChain.doFilter(request, response);
    }
}
