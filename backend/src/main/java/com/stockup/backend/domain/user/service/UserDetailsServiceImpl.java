package com.stockup.backend.domain.user.service;

import com.stockup.backend.domain.user.entity.User;
import com.stockup.backend.domain.user.entity.enums.AccountStatus;
import com.stockup.backend.domain.auth.service.JwtService;
import com.stockup.backend.domain.user.repository.UserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class UserDetailsServiceImpl implements UserDetailsService {

    private final UserRepository userRepository;

    private final JwtService jwtService;

    public UserDetailsServiceImpl(UserRepository userRepository, JwtService jwtService) {
        this.userRepository = userRepository;
        this.jwtService = jwtService;
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        return details(findAccount(email));
    }

    public UserDetails loadForToken(JwtService.Credential credential) {
        User user = findAccount(credential.email());
        if (!jwtService.isForAccount(credential, user)) throw new UsernameNotFoundException("Account has changed.");
        return details(user);
    }

    private User findAccount(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new UsernameNotFoundException("User not found: " + email)
                );
    }

    private UserDetails details(User user) {
        return org.springframework.security.core.userdetails.User
                .withUsername(user.getEmail())
                .password("")
                .authorities(user.getRoles().stream()
                        .map(Enum::name)
                        .toArray(String[]::new))
                .accountLocked(false)
                .disabled(user.getAccountStatus() != AccountStatus.ACTIVE)
                .build();
    }
}