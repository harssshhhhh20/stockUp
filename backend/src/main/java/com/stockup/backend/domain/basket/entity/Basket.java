package com.stockup.backend.domain.basket.entity;

import com.stockup.backend.common.persistence.entity.AuditableEntity;
import com.stockup.backend.domain.basket.enums.BasketCategory;
import com.stockup.backend.domain.basket.enums.BasketItemUnit;
import com.stockup.backend.domain.basket.enums.BasketStatus;
import com.stockup.backend.domain.basket.enums.BasketTargetMode;
import com.stockup.backend.domain.store.entity.Store;
import com.stockup.backend.domain.user.entity.User;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "baskets")
@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Basket extends AuditableEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private User customer;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_mode", nullable = false)
    private BasketTargetMode targetMode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private BasketCategory category = BasketCategory.GROCERY;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BasketStatus status;

    @Column(name = "search_radius")
    private Integer searchRadiusMeters;

    @Column(name = "basket_latitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal basketLatitude;

    @Column(name = "basket_longitude", nullable = false, precision = 10, scale = 7)
    private BigDecimal basketLongitude;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "broadcast_at", nullable = false)
    private Instant broadcastAt;

    @OneToMany(
            mappedBy = "basket",
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    @Builder.Default
    private List<BasketItem> items = new ArrayList<>();

    @OneToMany(
            mappedBy = "basket",
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    @Builder.Default
    private List<BasketTargetStore> targetStores = new ArrayList<>();

    public void addItem(
            String productName,
            BigDecimal quantity,
            BasketItemUnit unit,
            String brand,
            String notes,
            BigDecimal expectedUnitPrice
    ) {
        BasketItem item = BasketItem.builder()
                .basket(this)
                .productName(productName)
                .quantity(quantity)
                .unit(unit)
                .brand(brand)
                .notes(notes)
                .expectedUnitPrice(expectedUnitPrice)
                .build();

        items.add(item);
    }

    /**
     * What the shopper thinks this list costs — the sum of the lines they
     * priced. Null when nobody priced anything, so a shop is never shown a
     * total built from a single item out of twelve.
     */
    public BigDecimal expectedTotal() {
        BigDecimal sum = BigDecimal.ZERO;
        boolean any = false;
        for (BasketItem item : items) {
            BigDecimal line = item.expectedLineTotal();
            if (line != null) {
                sum = sum.add(line);
                any = true;
            }
        }
        return any ? sum : null;
    }

    /** True once enough of the list is priced for a total to mean anything. */
    public boolean hasUsableExpectedTotal() {
        if (items.isEmpty()) return false;
        long priced = items.stream().filter(i -> i.getExpectedUnitPrice() != null).count();
        // Over half the lines, or it is a guess dressed up as a number.
        return priced * 2 > items.size();
    }


    public void addTargetStore(Store store) {
        BasketTargetStore targetStore = BasketTargetStore.builder()
                .basket(this)
                .store(store)
                .build();

        targetStores.add(targetStore);
    }

    public static Basket create(
            User customer,
            BasketCategory category,
            BasketTargetMode targetMode,
            Integer searchRadiusMeters,
            BigDecimal basketLatitude,
            BigDecimal basketLongitude
    ) {
        Instant broadcastAt = Instant.now().plusSeconds(10);

        return Basket.builder()
                .customer(customer)
                .category(category)
                .targetMode(targetMode)
                .status(BasketStatus.PENDING_BROADCAST)
                .broadcastAt(broadcastAt)
                .searchRadiusMeters(searchRadiusMeters)
                .basketLatitude(basketLatitude)
                .basketLongitude(basketLongitude)
                .expiresAt(broadcastAt.plus(15, ChronoUnit.MINUTES))
                .build();
    }

    public void reserve() {
        requireStatus(BasketStatus.ACTIVE);
        this.status = BasketStatus.RESERVED;
    }
    /**
     * Puts the list back in front of the shops that replied.
     *
     * Reserving closes a list so it can't be promised to two shops at once, but
     * a reservation that falls through — cancelled inside the grace window, or
     * abandoned by the shop — must not take the list down with it. Without this
     * the shopper is left holding a basket nobody can fulfil and no way to
     * choose again.
     */
    public void reopen() {
        requireStatus(BasketStatus.RESERVED);
        this.status = BasketStatus.ACTIVE;
    }

    public void expire() {
        requireStatus(BasketStatus.ACTIVE);
        this.status = BasketStatus.EXPIRED;
    }

    public void cancel() {
        requireStatus(BasketStatus.ACTIVE);
        this.status = BasketStatus.CANCELLED;
    }
    public void markNoMatchingStores() {
        requireStatus(BasketStatus.PENDING_BROADCAST);
        this.status = BasketStatus.NO_MATCHING_STORES;
    }

    public void publish() {
        requireStatus(BasketStatus.PENDING_BROADCAST);
        this.status = BasketStatus.ACTIVE;
    }
    private void requireStatus(BasketStatus expectedStatus) {
        if (status != expectedStatus) {
            throw new IllegalStateException(
                    "Expected basket status " + expectedStatus + " but was " + status + "."
            );
        }
    }
}