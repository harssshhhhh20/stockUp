package com.stockup.backend.domain.admin;

import com.stockup.backend.common.security.CurrentUserService;
import com.stockup.backend.domain.admin.dto.AdjustBharosaScoreRequest;
import com.stockup.backend.domain.admin.service.AdminDirectoryService;
import com.stockup.backend.domain.admin.service.AdminService;
import com.stockup.backend.domain.auth.service.JwtService;
import com.stockup.backend.domain.auth.dto.request.RefreshTokenRequest;
import com.stockup.backend.domain.bharosa.BharosaService;
import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.merchant.repository.MerchantRepository;
import com.stockup.backend.domain.user.entity.User;
import com.stockup.backend.domain.user.entity.enums.AccountStatus;
import com.stockup.backend.domain.user.entity.enums.Role;
import com.stockup.backend.domain.user.repository.UserRepository;
import com.stockup.backend.domain.user.service.AccountDeletionService;
import com.stockup.backend.domain.user.service.UserDetailsServiceImpl;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class AdminDirectoryTest {
    @Autowired UserRepository users;
    @Autowired MerchantRepository merchants;
    @Autowired EntityManager entities;
    @Autowired AccountDeletionService deletion;
    @Autowired JwtService jwt;
    @Autowired com.stockup.backend.domain.auth.service.AuthService authentication;
    @Autowired UserDetailsServiceImpl userDetails;
    @Autowired AdminDirectoryService directory;
    @Autowired AdminService admin;
    @Autowired BharosaService bharosa;
    @MockitoBean CurrentUserService currentUser;

    @Test
    void deletionRemovesProfileAndTokensDoNotSurviveEmailReuse() {
        String email = UUID.randomUUID() + "@example.test";
        User user = account(email, Role.CUSTOMER);
        String token = jwt.generateAccessToken(user);
        String refresh = jwt.generateRefreshToken(user);
        UUID id = user.getId();

        deletion.delete(id);
        entities.flush();
        assertThat(user.getAccountStatus()).isEqualTo(AccountStatus.DEACTIVATED);
        assertThat(user.getEmail()).isNull();
        assertThat(user.getFirstName()).isNull();
        assertThat(user.getPhone()).isNull();
        assertThat(user.getRoles()).isEmpty();
        assertThat(directory.users(email, PageRequest.of(0, 10))).isEmpty();

        User replacement = account(email, Role.CUSTOMER);
        assertThat(replacement.getId()).isNotEqualTo(id);
        assertThatThrownBy(() -> userDetails.loadForToken(email, token))
                .isInstanceOf(UsernameNotFoundException.class);
        assertThatThrownBy(() -> authentication.refreshAccessToken(new RefreshTokenRequest(refresh)))
                .isInstanceOf(com.stockup.backend.domain.auth.exception.InvalidTokenException.class);
    }

    @Test
    void merchantAdjustmentIsAuditedAndSurvivesRecompute() {
        User administrator = account(UUID.randomUUID() + "@example.test", Role.CUSTOMER);
        administrator.addRole(Role.ADMIN);
        when(currentUser.getCurrentUser()).thenReturn(administrator);
        User owner = account(UUID.randomUUID() + "@example.test", Role.MERCHANT);
        Merchant merchant = merchants.saveAndFlush(new Merchant(owner));

        int base = bharosa.recompute(merchant.getId());
        admin.adjustBharosaScore(merchant.getId(), new AdjustBharosaScoreRequest(-5, "Dispute reviewed"));
        bharosa.recompute(merchant.getId());
        var detail = directory.user(owner.getId());

        assertThat(detail.user().roles()).containsExactly("MERCHANT");
        assertThat(detail.user().bharosaScore()).isEqualTo(base - 5);
        assertThat(detail.activity()).hasSize(30);
        assertThat(detail.scoreAdjustments()).singleElement()
                .satisfies(change -> assertThat(change.reason()).isEqualTo("Dispute reviewed"));
        assertThat(directory.user(administrator.getId()).activity()).hasSize(30);
        assertThat(directory.feed()).isNotNull();
    }

    private User account(String email, Role role) {
        var user = new User(email);
        user.verify();
        user.chooseRole(role);
        users.saveAndFlush(user);
        user.updateProfile("Ada", "Example", "9876543210");
        return users.saveAndFlush(user);
    }
}
