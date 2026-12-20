package com.stockup.backend.domain.admin;

import com.stockup.backend.common.security.CurrentUserService;
import com.stockup.backend.domain.admin.dto.AdjustBharosaScoreRequest;
import com.stockup.backend.domain.admin.service.AdminDirectoryService;
import com.stockup.backend.domain.admin.service.AdminService;
import com.stockup.backend.domain.auth.service.AuthSessions;
import com.eatthepath.otp.TimeBasedOneTimePasswordGenerator;
import java.time.Instant;
import javax.crypto.spec.SecretKeySpec;
import org.apache.commons.codec.binary.Base32;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stockup.backend.domain.auth.service.OtpStore;
import com.stockup.backend.domain.auth.service.JwtService;
import com.stockup.backend.domain.auth.service.JwtService.Purpose;
import java.time.Duration;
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
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import jakarta.servlet.http.Cookie;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static com.stockup.backend.domain.auth.controller.AdminSessionController.COOKIE_NAME;

@SpringBootTest(properties = {
        "stockup.admin.email=mfa-admin@example.test",
        "stockup.admin.totp-secret=" + AdminDirectoryTest.TEST_AUTHENTICATOR_KEY
})
@AutoConfigureMockMvc
@Transactional
class AdminDirectoryTest {
    // RFC 6238 public test vector, used only with the disposable test account.
    static final String TEST_AUTHENTICATOR_KEY = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired MerchantRepository merchants;
    @Autowired EntityManager entities;
    @Autowired AccountDeletionService deletion;
    @Autowired JwtService jwt;
    @Autowired OtpStore codes;
    @Autowired MockMvc mvc;
    @Autowired AuthSessions sessions;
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
        var sessionId = sessions.start(user.getId(), Duration.ofMinutes(2));
        String token = jwt.issue(user, sessionId, Purpose.ACCESS);
        String refresh = jwt.issue(user, sessionId, Purpose.REFRESH);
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
        assertThatThrownBy(() -> userDetails.loadForToken(jwt.validate(token, Purpose.ACCESS)))
                .isInstanceOf(UsernameNotFoundException.class);
        assertThatThrownBy(() -> authentication.refreshAccessToken(new RefreshTokenRequest(refresh)))
                .isInstanceOf(com.stockup.backend.domain.auth.exception.InvalidTokenException.class);
    }

    @Test
    void logoutRevokesOnlyTheSignedOutSessionAndItsRefreshedAccess() {
        User user = account(UUID.randomUUID() + "@example.test", Role.CUSTOMER);
        var sessionId = sessions.start(user.getId(), Duration.ofMinutes(2));
        var otherSession = sessions.start(user.getId(), Duration.ofMinutes(2));
        var request = new RefreshTokenRequest(jwt.issue(user, sessionId, Purpose.REFRESH));

        var renewed = jwt.validate(authentication.refreshAccessToken(request), Purpose.ACCESS);
        assertThat(renewed.sessionId()).isEqualTo(sessionId);
        assertThat(sessions.active(renewed)).isTrue();
        assertThatThrownBy(() -> authentication.refreshAccessToken(
                new RefreshTokenRequest(jwt.issue(user, sessionId, Purpose.ACCESS))))
                .isInstanceOf(com.stockup.backend.domain.auth.exception.InvalidTokenException.class);

        authentication.logout(request);
        assertThat(sessions.active(renewed)).isFalse();
        assertThatThrownBy(() -> authentication.refreshAccessToken(request))
                .isInstanceOf(com.stockup.backend.domain.auth.exception.InvalidTokenException.class);
        assertThat(sessions.active(jwt.validate(jwt.issue(user, otherSession, Purpose.ACCESS), Purpose.ACCESS))).isTrue();
    }

    @Test
    void adminNeedsBothFactorsAndLogoutRevokesTheCookie() throws Exception {
        String customer = UUID.randomUUID() + "@example.test";
        User unenrolled = account(customer, Role.CUSTOMER);
        codes.save(customer, "123456");
        mvc.perform(adminSignIn(customer)).andExpect(status().isForbidden());
        unenrolled.addRole(Role.ADMIN);
        users.flush();
        codes.save(customer, "123456");
        mvc.perform(adminSignIn(customer)).andExpect(status().isForbidden());

        String email = "mfa-admin@example.test";
        User adminUser = account(email, Role.MERCHANT);
        adminUser.addRole(Role.ADMIN);
        users.flush();
        codes.save(email, "123456");

        mvc.perform(post("/api/v1/admin/session").header("X-StockUp-Admin", "1")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"mfa-admin@example.test","otp":"123456"}
                        """))
                .andExpect(status().isBadRequest())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));

        UUID challenge = beginAdmin(email);
        mvc.perform(get("/api/v1/admin/session")).andExpect(status().isUnauthorized());

        var generator = new TimeBasedOneTimePasswordGenerator();
        var key = new SecretKeySpec(new Base32().decode(TEST_AUTHENTICATOR_KEY), generator.getAlgorithm());
        Instant now = Instant.now();
        String code = generator.generateOneTimePasswordString(key, now);
        var adjacentCodes = java.util.List.of(generator.generateOneTimePasswordString(key, now.minusSeconds(30)),
                generator.generateOneTimePasswordString(key, now.plusSeconds(30)), code);
        String wrong = java.util.stream.Stream.of("000000", "000001", "000002", "000003")
                .filter(candidate -> !adjacentCodes.contains(candidate)).findFirst().orElseThrow();
        mvc.perform(adminFactor(challenge, wrong)).andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));

        String cookieHeader = mvc.perform(adminFactor(challenge, code))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Secure")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Strict")))
                .andReturn().getResponse().getHeader(HttpHeaders.SET_COOKIE);
        Cookie cookie = new Cookie(COOKIE_NAME, cookieHeader.split(";", 2)[0].substring(COOKIE_NAME.length() + 1));
        mvc.perform(adminFactor(challenge, code)).andExpect(status().isUnauthorized());

        codes.save(email, "123456");
        UUID differentChallenge = beginAdmin(email);
        mvc.perform(adminFactor(differentChallenge, code)).andExpect(status().isUnauthorized());
        for (int attempt = 0; attempt < 4; attempt++) {
            mvc.perform(adminFactor(differentChallenge, wrong)).andExpect(status().isUnauthorized());
        }
        mvc.perform(adminFactor(differentChallenge, code)).andExpect(status().isUnauthorized())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                        .string(containsString("attempt limit")));

        mvc.perform(get("/api/v1/admin/session").cookie(cookie)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/admin/session/logout").cookie(cookie).header("X-StockUp-Admin", "1"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/admin/session").cookie(cookie)).andExpect(status().isUnauthorized());
    }

    private UUID beginAdmin(String email) throws Exception {
        var response = mvc.perform(adminSignIn(email))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andReturn().getResponse();
        return UUID.fromString(json.readTree(response.getContentAsString()).get("data").asText());
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder adminFactor(UUID challenge, String code) {
        return post("/api/v1/admin/session").header("X-StockUp-Admin", "1")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"challenge":"%s", "code":"%s"}
                        """.formatted(challenge, code));
    }

    @Test
    void redisConsumesACodeOnceAndInvalidatesItAfterFiveFailures() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        codes.save(email, "123456");
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var results = executor.invokeAll(java.util.List.<java.util.concurrent.Callable<OtpStore.Verification>>of(
                    () -> codes.consume(email, "123456"),
                    () -> codes.consume(email, "123456")
            ));
            assertThat(java.util.List.of(results.get(0).get(), results.get(1).get()))
                    .containsExactlyInAnyOrder(OtpStore.Verification.ACCEPTED, OtpStore.Verification.EXPIRED);
        }

        codes.save(email, "123456");
        for (int i = 0; i < 5; i++) {
            assertThat(codes.consume(email, "999999")).isEqualTo(OtpStore.Verification.INCORRECT);
        }
        assertThat(codes.consume(email, "123456")).isEqualTo(OtpStore.Verification.EXPIRED);
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder adminSignIn(String email) {
        return post("/api/v1/admin/session/challenge").header("X-StockUp-Admin", "1")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s", "otp":"123456"}
                        """.formatted(email));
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
