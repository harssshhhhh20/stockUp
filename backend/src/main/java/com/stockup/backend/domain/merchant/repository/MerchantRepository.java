package com.stockup.backend.domain.merchant.repository;

import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface MerchantRepository extends JpaRepository<Merchant, UUID> {

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query(value = """
            UPDATE merchants
            SET bharosa_score = greatest(0, least(100, :base + bharosa_adjustment)),
                updated_at = now()
            WHERE id = :id
            """, nativeQuery = true)
    void refreshScore(@org.springframework.data.repository.query.Param("id") UUID id,
                      @org.springframework.data.repository.query.Param("base") int base);

    Optional<Merchant> findByUser(User user);

    boolean existsByUser(User user);

}