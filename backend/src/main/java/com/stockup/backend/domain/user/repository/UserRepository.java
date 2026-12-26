package com.stockup.backend.domain.user.repository;

import com.stockup.backend.domain.user.entity.User;
import com.stockup.backend.domain.user.entity.enums.Role;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedByEmail(String email);

    @Query(value = """
            SELECT id FROM users WHERE id IN (:ids) AND account_status = 'ACTIVE'
            ORDER BY id FOR SHARE
            """, nativeQuery = true)
    List<UUID> lockActiveAccounts(@Param("ids") List<UUID> ids);

    Optional<User> findByPhone(String phone);

    /**
     * Is this number already claimed by a *different* account on the same side
     * of the marketplace? Shopkeepers and shoppers are counted separately, so
     * one person can run a shop and shop with the same number.
     */
    @Query("""
            SELECT COUNT(u) > 0 FROM User u
            WHERE u.phone = :phone
              AND u.id <> :excludingUserId
              AND ((:merchant = TRUE AND :merchantRole MEMBER OF u.roles)
                OR (:merchant = FALSE AND :merchantRole NOT MEMBER OF u.roles))
            """)
    boolean existsByPhoneInRole(
            @Param("phone") String phone,
            @Param("excludingUserId") UUID excludingUserId,
            @Param("merchant") boolean merchant,
            @Param("merchantRole") Role merchantRole);

    @EntityGraph(attributePaths = "roles")
    Optional<User> findByEmail(String email);

    @Modifying
    @Query(value = """
            INSERT INTO users (id, email, account_status, created_at, updated_at)
            VALUES (:id, :email, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON CONFLICT DO NOTHING
            """, nativeQuery = true)
    int insertVerifiedAccount(@Param("id") UUID id, @Param("email") String email);

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByPhone(String phone);

    boolean existsByEmail(String email);
}
