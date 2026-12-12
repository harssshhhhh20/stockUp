# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

- Shoppers ask neighbourhood grocery shops what they can supply, compare replies, and reserve items to collect.
- Shopkeepers triage time-limited requests, reply with the quantities they can supply, and manage pickups.
- Internal administrators review merchants, stores, and reservations in a separate web console.

## Product Purpose

Help people confirm what is available before travelling to a nearby shop, and give shopkeepers a quick way to answer real requests.

## Positioning

A customer sends a basket to nearby or selected shops. Merchant replies establish availability. The customer reserves from one shop and collects in person.

## Capabilities and Constraints

- Expo SDK 58 customer and merchant app on iOS, Android, and web. The standalone web admin console remains a separate authorized surface.
- Groceries is the only category for new requests in the Expo app. Existing food requests and reservations remain readable. Existing restaurant merchants can manage their own menu pages.
- Merchant replies support Available, Partial and Not Available. Partial requires the available quantity. An existing optional quote remains available.
- Preserve role-based access, authentication, API contracts, and all existing workflows through the redesign.
- The current frontend contract provides merchant performance aggregates. Product inventory, live per-item pricing, delivery ETAs, and product-level demand analytics are outside that contract.

## Brand Commitments

StockUp is approachable, trustworthy, local, practical, and modern. It has an original identity grounded in neighbourhood pickup. The design brief specifies Plus Jakarta Sans and a forest green, warm off-white, yellow, and charcoal palette.

## Product Principles

1. Make the next action clear in every request state.
2. Keep making a basket easy to reach, including during an active request or pickup.
3. Put time-sensitive work first for merchants.
4. Show confirmed availability, quotes and pickup expectations only when the underlying flow provides them.
