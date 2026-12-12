# StockUp backend performance and readiness

Measured on 12 December 2026. All measurements are from local test environments. No cloud deployment has been made.

## Connection pool and SQL profiling

The same 512-user workload ran on three local versions against fresh databases in one disposable PostgreSQL instance. Each burst used 256 shopper–merchant pairs over two rounds. Separate instrumentation included Hikari timers, PostgreSQL activity sampled about every 100 ms, `pg_stat_statements`, and PostgreSQL lock logging with a 25 ms threshold. Mean acquisition and hold times are Hikari counter deltas over the burst and cover all connections, including authentication and background work. Query times are PostgreSQL-side.

| 512-user metric | Before profiling fix | Trial with 16 connections and joined roles | Final with 12 connections and combined customer check |
|---|---:|---:|---:|
| Mean connection acquisition wait | 81.9 ms | 70.1 ms | 65.3 ms |
| Mean connection hold time | 12.5 ms | 24.1 ms | 13.1 ms |
| Peak sampled connections active | 10 | 16 | 12 |
| Peak sampled callers waiting | 196 | 184 | 156 |
| Samples with a PostgreSQL lock wait | 0 / 305 | 0 / 361 | 0 / 304 |
| Peak sampled PostgreSQL internal lightweight-lock waits | 5 | 15 | 10 |
| Basket ownership and lock query mean | 0.089 ms | 0.139 ms | 0.101 ms |
| Reservation insert query mean | 0.580 ms | 0.896 ms | 0.250 ms |
| Standalone role lookup calls | 7,046 | 0 | 0 |
| Reservation API p95 | 525.4 ms | 471.1 ms | 379.8 ms |
| Merchant inbox p95 | 14.76 s | 20.08 s | 14.79 s |
| Workflows per minute | 1006.4 | 846.8 | 1000.5 |
| Completed workflows | 512 / 512 | 512 / 512 | 512 / 512 |


The original pool reached its 10-connection limit and quickly accumulated waiting callers. The basket lock query and reservation insert were short on average. No sampled database lock wait was observed in the original burst. The larger 16-connection trial raised internal PostgreSQL contention, so the final patch sets the default to 12, configurable with `STOCKUP_DB_POOL_SIZE`. It also loads account roles in the email query and uses the authenticated email to verify ownership in the existing basket-lock statement. The basket owner becomes the reservation customer only after that check succeeds.

- **16-connection longer trial.** 800 of 800 workflows completed at 591.8 per minute. Reservation API p95 was 591.4 ms and merchant inbox p95 was 18.27 s.
- **12-connection longer confirmation.** 800 of 800 workflows completed at 680.8 per minute. Reservation API p95 was 755.3 ms and merchant inbox p95 was 15.19 s.
- **Correctness.** The final same-basket race saved 1 reservation from 32 simultaneous attempts. The remaining 31 attempts returned HTTP 409. All 60 backend regression tests passed.

These measurements are local. No production deployment or hosted capacity test was performed.

## Reservation optimization follow-up

The reservation path now loads the offer, recipient, store, merchant and offer items together after locking the basket. Broadcast notification rows are flushed together, and their push outbox jobs are inserted in a single statement. Ownership checks, basket locking, the 10-second broadcast delay and response contracts stayed in place.

The baseline in this section is the broadcast-optimized build. The comparison uses the same local test, with three recipient shops per basket and one responding merchant. The first replay completed all 2,193 workflows with zero duplicate reservations. All 60 backend tests passed. In a separate race, 32 simultaneous attempts on one basket returned one success and 31 HTTP 409 conflicts, and PostgreSQL saved exactly one reservation.

| Phase | Users | Reservation API p95 before | After | Merchant inbox p95 before | After | Completed |
|---|---:|---:|---:|---:|---:|---:|
| Smoke | 2 | 51.2 ms | 46.4 ms | 11.26 s | 11.26 s | 1 / 1 |
| Load | 32 | 98.9 ms | 1164.6 ms | 11.39 s | 12.36 s | 32 / 32 |
| Load | 96 | 134.0 ms | 153.0 ms | 11.46 s | 11.53 s | 96 / 96 |
| Stress burst | 192 | 277.1 ms | 332.5 ms | 11.63 s | 11.55 s | 192 / 192 |
| Stress burst | 320 | 478.2 ms | 488.5 ms | 15.61 s | 14.37 s | 320 / 320 |
| Stress burst | 512 | 672.2 ms | 493.0 ms | 17.41 s | 18.84 s | 512 / 512 |
| Short soak | 96 | 221.6 ms | 138.1 ms | 11.54 s | 11.62 s | 240 / 240 |
| Longer confirmation | 320 | 704.2 ms | 2129.9 ms | 13.88 s | 14.73 s | 800 / 800 |

The 512-user burst improved reservation p95, but the first longer 320-user replay regressed across several endpoints, including merchant view and reply. A second replay used a fresh database to check whether the result repeated.

| Fresh-database repeat | Users | Reservation API p95 | Merchant inbox p95 | Workflow p95 | Completed |
|---|---:|---:|---:|---:|---:|
| warm-up | 96 | 216.8 ms | 12.27 s | 12.70 s | 96 / 96 |
| 512-user repeat | 512 | 1744.8 ms | 19.54 s | 20.30 s | 512 / 512 |
| 320-user longer repeat | 320 | 677.5 ms | 13.84 s | 13.94 s | 800 / 800 |

These local runs cover reservation creation and in-app merchant visibility. Live push delivery, pickup completion and hosted capacity remain outside the benchmark. Nothing was deployed.

## Broadcast optimization baseline

- **Largest verified burst: 512 simulated users**, consisting of 256 shoppers and 256 responding merchants. All 512 workflows across two rounds reached reservation creation. Merchant inbox p95 improved from **20.51 s to 17.41 s** (15.1% lower). Throughput rose from **784.3 to 867.9 completed workflows per minute**.
- **Longer verification: 320 simulated users**, consisting of 160 shopper–merchant pairs across five rounds. All 800 workflows completed in **71.05 s**, versus 85.75 s before optimization. Merchant inbox p95 improved from **18.17 s to 13.88 s** (23.6% lower). Throughput went from **559.8 to 675.6 completed workflows per minute**.
- **Correctness: 2,193 optimized-run workflows completed, with zero failed workflows and zero duplicate reservations.** The main test recorded 1,393 baskets, 4,179 merchant recipients, 4,179 in-app basket notifications, 1,393 merchant replies and 1,393 reservations. The confirmation recorded another 800 baskets and 800 reservations.
- **Regression suite: 60 tests passed**, with zero failures, errors or skipped tests.

These figures describe the tested workload and local machine. They establish a verified burst size and a five-round load level. The saturation point, longer-duration capacity and hosted capacity remain unmeasured.

## Changes under test

- The basket scheduler polls every 200 ms, selects only the IDs of due baskets in indexed order, and dispatches up to 32 per batch to four dedicated workers.
- Each worker publishes in its own transaction. The existing basket lock and status check prevent a second broadcast for the same basket. Failed jobs remain pending and are deferred briefly while healthy jobs proceed.
- The 10-second basket broadcast delay was kept in both runs. The partial database index covers the due-basket lookup for pending broadcasts.
- RabbitMQ handles push jobs for basket alerts, reservation activation and pickup updates. PostgreSQL holds the notification and its outbox job in the same transaction. The publisher waits for broker confirmation, the consumer skips obsolete jobs, and failed deliveries can be retried and routed to a failed-message queue. Redis continues to support sign-in OTP storage and throttling.

## Mixed workload and method

The benchmark used authenticated HTTP requests against an isolated local backend with disposable PostgreSQL data and a dedicated RabbitMQ virtual host. It ran the same scenario before and after the scheduler change. Each pair submitted a three-item grocery basket to three shops. One merchant opened each request and submitted a partial reply, incorporating the mandatory **mark viewed** action. The shopper then created a reservation. The two roles worked in sequence within each pair, so the user count represents participating accounts, while the pair count represents concurrent workflows.

**Merchant inbox p95** measures the observed time from starting basket submission until the polling client sees the basket in the merchant inbox. It includes the 10-second delay and polling time. **Workflow p95** ends at successful reservation creation. **Completed workflows per minute** is the observed rate for the phase, including its wait time.

## Before and after

| Phase | Users | Rounds | Completed | Inbox p95 before | Inbox p95 after | Workflow p95 before | Workflow p95 after | Workflows/min before → after |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Smoke | 2 | 1 | 1 / 1 | 11.95 s | 11.26 s | 12.25 s | 11.49 s | 4.9 → 5.2 |
| Load | 32 | 2 | 32 / 32 | 12.21 s | 11.39 s | 12.33 s | 11.55 s | 79.9 → 83.7 |
| Load | 96 | 2 | 96 / 96 | 11.45 s | 11.46 s | 11.68 s | 11.75 s | 246.2 → 246.6 |
| Stress | 192 | 2 | 192 / 192 | 13.55 s | 11.63 s | 13.58 s | 12.11 s | 423.1 → 475.6 |
| Stress | 320 | 2 | 320 / 320 | 14.37 s | 15.61 s | 14.42 s | 16.01 s | 641.9 → 632.2 |
| Stress | 512 | 2 | 512 / 512 | 20.51 s | 17.41 s | 20.56 s | 18.26 s | 784.3 → 867.9 |
| Short soak | 96 | 5 | 240 / 240 | 12.42 s | 11.54 s | 12.49 s | 11.92 s | 231.7 → 245.6 |
| Longer confirmation | 320 | 5 | 800 / 800 | 18.17 s | 13.88 s | 18.22 s | 14.07 s | 559.8 → 675.6 |

The 96-user load phase was effectively unchanged at the inbox. The shorter 320-user stress phase was slower after the change, with inbox p95 increasing by 1.24 s. The longer confirmation at the same user count improved by 4.29 s. These are measurements from individual runs on local infrastructure.

## 512-user HTTP latency

| Operation | p95 before | p95 after |
|---|---:|---:|
| Submit basket | 932.5 ms | 794.2 ms |
| Poll merchant inbox | 559.5 ms | 588.9 ms |
| Mark request viewed | 163.4 ms | 538.4 ms |
| Submit partial reply | 209.6 ms | 672.7 ms |
| Create reservation | 137.6 ms | 672.2 ms |

At 512 users, the full workflow p95 decreased from 20.56 s to 18.26 s. Several merchant and reservation HTTP calls had higher tail latency even though merchants saw baskets earlier overall. At 320 users in the longer confirmation, reservation API p95 also increased from 182.3 ms to 704.2 ms. Worker and database contention should be measured before increasing the worker count.

## Earlier read-only benchmark

This separate test used authenticated nearby-store discovery and basket-history reads on a mostly empty local database. It predates the scheduler comparison.

| Phase | Concurrent request workers | Requests/sec | p95 latency | Errors |
|---|---:|---:|---:|---:|
| Ramp | 4 | 671.0 | 12.0 ms | 0 |
| Load | 16 | 1,133.6 | 28.9 ms | 0 |
| Stress | 48 | 730.0 | 143.6 ms | 0 |
| 30-second soak | 16 | 451.2 | 90.3 ms | 0 |

These workers generated repeated reads. Their throughput is a separate measurement from shopper and merchant workflow capacity.

## Verification and remaining work

- Automated coverage includes basket publication, reservation rules, duplicate pickup confirmation, RabbitMQ publishing and consumption of an obsolete alert, and broadcast retry behavior. The mixed benchmark ended at reservation creation, before pickup.
- Live push delivery, push latency at volume, production OTP delivery, and broker failure recovery under mixed load still need verification. The benchmark counted in-app alerts and did not send external push deliveries.
- On the chosen host, verify the production container and infrastructure, run the same workload against a larger dataset, then run a longer soak. Track inbox delay, write p95, database pool usage, worker backlog, RabbitMQ outbox age and failed jobs.
- Public deployment remains paused pending approval. The hosted backend, hosted admin role activation and cellular verification are still pending.
