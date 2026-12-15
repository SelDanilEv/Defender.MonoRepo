# Defender Data Exchange offline deployment package

This folder holds Compose, firewall, Traefik, and HomeServer topology templates. It makes no HomeServer or live infrastructure changes.

## Package files

- `compose.yml`: digest-pinned blue and green API slots plus one-shot migration job.
- `runtime.env.example` and `migration.env.example`: separate PostgreSQL credentials.
- `firewall/exchange-docker-user.rules`: scoped inbound and outbound filter rules.
- `scripts/exchange-firewall-apply.sh` and `systemd/exchange-firewall.service`: templates that re-apply the rules after reboot or Docker restart.
- `homeserver-overlay/traefik/`: additive static config and one dynamic route file per slot.
- `homeserver-overlay/topology/exchange.json`: topology node and edge overlay.
- `scripts/stage-home-server-map.mjs`: reads HomeServer docs and writes generated private and sanitized public maps under ignored `staged/`.
- `scripts/validate-release.sh`: rejects placeholder or invalid image digests.

## HomeServer topology staging

HomeServer source remains authoritative. Do not edit its source or runtime from this package.
Run this command from any directory with Node.js installed:

```bash
node src/Defender.ExchangeService/deploy/scripts/stage-home-server-map.mjs E:/MyApps/Defender.HomeServer
```

The script reads both topology files, both map generators, and the private map template.
It writes staged copies under `src/Defender.ExchangeService/deploy/staged/homeserver/` only.
It adds the Exchange node, its layout position, its Docker group membership, and four edges.
It updates only public `defender-apps` meta and details to describe Kubernetes and container workloads.
It validates private node IDs, edges, positions, generated maps, and public data patterns.
The ignored staging output is reproducible and contains HomeServer inventory data.

## Network and routes

| Part | Address or rule |
| --- | --- |
| Docker host | `192.168.1.40` |
| Traefik LXC | `192.168.1.32` |
| PostgreSQL LXC | `192.168.1.33:5432` |
| DNS | `192.168.1.31:53` |
| Exchange bridge | `172.29.240.0/29`, gateway `172.29.240.1` |
| Blue slot | `192.168.1.40:8091` to container `:8080` |
| Green slot | `192.168.1.40:8092` to container `:8080` |
| Tunnel-only Traefik entrypoint | `127.0.0.1:8088` |
| Private Traefik metrics | `127.0.0.1:8089/metrics` |

Check Docker routes for a subnet conflict before creating the bridge. Keep DNS set to `192.168.1.31` on both slots and the migration job.
The firewall template allows new backend connections only from Traefik `.32` to the matching published port.
It scopes established traffic and outbound rules to `172.29.240.0/29`.
It drops other Exchange egress and bridge traffic to host-local services.
Outbound DNS allows TCP and UDP port `53` to `.31`; PostgreSQL allows TCP `5432` to `.33`.
No Docker provider route is used. Both fixed backend servers use `.40` and their slot port.

Traefik loads static config from `/etc/traefik/traefik.yml` and dynamic files from `/etc/traefik/dynamic/`.
The files carry no `observability` blocks because Traefik 3.2.0 rejects them.
Merge `static-exchange.fragment.yml` into the static config, then stage one slot route as `exchange-active.yml`.
Never load `exchange-blue.yml` and `exchange-green.yml` together; they share router and middleware names.
The fragment binds the new entrypoint and metrics endpoint to loopback only.
Add `exchange.coded-by-danil.dev -> http://127.0.0.1:8088` to the Cloudflare Tunnel hostname list.
Keep its final catch-all `http_status:404` ingress rule.
These changes need an approved HomeServer and Cloudflare release step.

Traefik routes only these public requests:

- `POST /api/transfers`
- `POST /api/transfers/redeem`
- `GET /`
- `GET /assets/*`

The route does not publish `/health/live`, `/health/ready`, or metrics.
Health checks use backend `/health/ready` over the private fixed server route.
Configure a Cloudflare Cache Rule to bypass cache for the full `exchange.coded-by-danil.dev` hostname.
The `exchange-no-store` middleware runs before each rate limiter, so API error responses also disable caching.
Upload limits are 2 requests per client per minute, burst 2, and 8 global per minute, burst 4.
Redeem limits are 3 per client per minute, burst 5, and 30 global per minute, burst 10.
Client buckets use `CF-Connecting-IP`; global buckets use the request host.
Each Traefik instance keeps its own in-memory buckets. Keep one active instance unless limits move to a shared store.

## Database roles and TLS

Create login roles `exchange_runtime` and `exchange_migrator` with separate SCRAM passwords.
Create `defender_exchange` with owner `exchange_migrator` and an explicit UTF8 encoding, because the cluster default is `SQL_ASCII`; that role needs `CREATE SCHEMA` for migrations.
Revoke default `PUBLIC` database access, then grant `CONNECT` to both service roles:

```sql
CREATE DATABASE defender_exchange OWNER exchange_migrator
  ENCODING 'UTF8' LC_COLLATE 'C.UTF-8' LC_CTYPE 'C.UTF-8' TEMPLATE template0;
REVOKE CONNECT ON DATABASE defender_exchange FROM PUBLIC;
GRANT CONNECT ON DATABASE defender_exchange TO exchange_runtime;
GRANT CONNECT ON DATABASE defender_exchange TO exchange_migrator;
```

Do not give the runtime role schema or table creation rights.
The migration job runs the exact image digest selected for the incoming slot.
Set `Exchange__RuntimeRole` to the actual runtime role in `migration.env`; migration grants only required Exchange DML and migration-ledger read access.
The runtime file holds only the runtime connection string.
Mount the PostgreSQL CA at `/run/secrets/postgres-ca.pem` as a read-only bind.

Default Docker bridge NAT sends PostgreSQL traffic from Docker host `192.168.1.40`.
Use this ordered HBA block before every broad rule and every other rule for either role:

```text
hostssl defender_exchange exchange_runtime 192.168.1.40/32 scram-sha-256
host all exchange_runtime 0.0.0.0/0 reject
host all exchange_runtime ::/0 reject
hostssl defender_exchange exchange_migrator 192.168.1.40/32 scram-sha-256
host all exchange_migrator 0.0.0.0/0 reject
host all exchange_migrator ::/0 reject
```

The allow rules require TLS, SCRAM, database name, role, and NAT source.
The reject rules block other databases, plaintext, and other IPv4 or IPv6 sources for these roles.
Set `password_encryption = 'scram-sha-256'`, use SCRAM passwords, and reload PostgreSQL after HBA changes.
Use `SSL Mode=VerifyFull;Root Certificate=/run/secrets/postgres-ca.pem` in each connection string.
Set `Host` to a DNS name served by `.31` and present in the PostgreSQL certificate SAN.
The examples use `Host=postgres`; verify that SAN before deployment.
Do not replace `VerifyFull` with `Require` or disable certificate validation.

PostgreSQL uses a private CA (ECDSA P-256). The server certificate SAN covers `postgres`, `localhost`, and `192.168.1.33`.
The CA key stays off all servers, in ignored MonoRepo `secrets/postgres-ca/`. Only the CA certificate is deployed.

Verify actual source and TLS while each role has an open connection:

```sql
SELECT activity.usename, activity.datname, activity.client_addr,
       connection.ssl, connection.version, connection.cipher
FROM pg_stat_activity AS activity
JOIN pg_stat_ssl AS connection USING (pid)
WHERE activity.usename IN ('exchange_runtime', 'exchange_migrator')
ORDER BY activity.usename;
```

Run it while the API is ready and while the migration job runs.
Confirm `defender_exchange`, `192.168.1.40`, and `ssl = true` for each role.
If source differs, stop and derive HBA scope from the observed route; do not assume the bridge subnet reaches PostgreSQL unchanged.

Database snapshots and restores must target `defender_exchange`.

## Prepare and validate

1. Copy `.env.example` to `.env`, then replace every zero digest with a registry digest.
2. Set `EXCHANGE_MIGRATION_IMAGE` to the incoming slot's exact digest.
3. Copy runtime and migration examples to ignored `runtime.env` and `migration.env` files.
4. Set strong separate passwords and the certificate-matching PostgreSQL host in both files.
5. Set `EXCHANGE_POSTGRES_CA_FILE` to the CA file and confirm Docker can read it.
6. Set `EXCHANGE_HOST_IP=192.168.1.40` or the approved Docker host address.
7. Run `scripts/validate-release.sh .env` and `docker compose --env-file .env config --quiet`.
8. Load the exact digest images on the Docker host. Confirm each image reports the expected `RepoDigest`.
9. Check `ip route`, Docker network ranges, VM memory, Docker disk, and PostgreSQL disk headroom.
10. Review firewall, HBA, Traefik, Tunnel, cache, and recovery diffs. Obtain approval before any live change.

The deploy directory on the Docker host is `/opt/defender-exchange`.
Apply the firewall file only after approval. Serialize it with Docker firewall changes.
Test the rules first. Stop if syntax, chain, or interface checks fail.

```bash
iptables-restore --test --noflush < firewall/exchange-docker-user.rules
while iptables -C DOCKER-USER -j EXCHANGE-DOCKER-USER 2>/dev/null; do
  iptables -D DOCKER-USER -j EXCHANGE-DOCKER-USER
done
while iptables -C INPUT -i br-exchange -s 172.29.240.0/29 -j DROP 2>/dev/null; do
  iptables -D INPUT -i br-exchange -s 172.29.240.0/29 -j DROP
done
iptables-restore --noflush < firewall/exchange-docker-user.rules
```

Check `iptables -S DOCKER-USER` and `iptables -S INPUT` after apply. Confirm one Exchange jump and one bridge guard.
Do not use `iptables-restore` without `--noflush`; that can remove unrelated Docker and host rules.

Persist the rules with `exchange-firewall.service`:
install `scripts/exchange-firewall-apply.sh` as `/usr/local/sbin/exchange-firewall-apply.sh` (mode 0755) and `systemd/exchange-firewall.service` under `/etc/systemd/system/`, then run `systemctl enable --now exchange-firewall`.
The unit is a oneshot that runs after `docker.service` and re-runs when Docker restarts. The script is idempotent.

The Compose limits each slot and migration job to `671088640` bytes, 128 processes, and 75 seconds shutdown grace.
Two running slots reserve up to 1.25 GiB before Docker and database overhead.
The HomeServer source records an 8 GiB RAM and 64 GiB disk Docker VM.
Require at least 2.5 GiB `MemAvailable` before a two-slot rollout and at least 20% free disk on the Docker and PostgreSQL volumes.
Stop if either check fails or if required recovery space is unavailable.

## Blue-green rollout

1. Record current slot, image digest, Traefik route, database migration version, and health responses.
2. Take a PostgreSQL recovery snapshot and verify its timestamp and restore instructions.
3. Keep migrations backward-compatible with the active slot. Do not use this procedure for destructive schema changes.
4. Set the incoming slot and migration image to the same immutable digest.
5. Run `docker compose --env-file .env --profile ops run --rm exchange-migrate`.
6. Start only the inactive slot with `docker compose --env-file .env up -d exchange-green` or `exchange-blue`.
7. Wait for Docker health `healthy`; query `/health/ready` directly on its host port.
8. Install the matching slot file as `exchange-active.tmp`, then rename it to `exchange-active.yml`.
9. Verify the active route, UI, upload, redeem, and `Cache-Control: no-store` responses.
10. Keep the former slot running through observation. Stop it only after approved verification and the rollback window.

Never move a live route until the incoming slot is healthy. Keep the previous image digest and slot available.
Traefik watches its dynamic directory, so rename the non-YAML `.tmp` file on the same filesystem for an atomic route switch.

```bash
install -m 0644 homeserver-overlay/traefik/exchange-green.yml /etc/traefik/dynamic/exchange-active.tmp
mv -f /etc/traefik/dynamic/exchange-active.tmp /etc/traefik/dynamic/exchange-active.yml
```

## Rollback and recovery

For an application rollback, atomically restore the previous slot's Traefik file while its container still runs.
Verify `/health/ready` on that old slot, then verify the active host route and old-code behavior.
Only then stop the failed slot with the 75-second Compose grace period.
Keep the migrated database when schema remains backward-compatible; do not restore a snapshot for routine code rollback.

If database recovery requires snapshot restore, get explicit approval first.
Stop both Exchange slots and the migration job, restore the approved `defender_exchange` snapshot, and start only the matching code digest.
Snapshot restore loses writes accepted after the snapshot time.
Verify old-code health and transfer behavior before reopening the public route.

## Monitoring and response

The API exposes no Prometheus counters. Check private `GET /health/live`, database-backed `GET /health/ready`, container health, and logs.
Traefik metrics stay on loopback `127.0.0.1:8089/metrics`.
Use `traefik_router_requests_total` by `router` and `code` to count 429 and 503 responses.
Use `traefik_service_server_up` to detect unhealthy backends; alert on a zero server value.
Review 429 rates against expected client/global buckets. Review 503 rates with backend health and Docker restarts.
Do not publish health or Prometheus endpoints through the Tunnel.

Check cleanup lag, reservation limits, and table size with read-only SQL:

```sql
SELECT count(*), min(expires_at)
FROM exchange.transfers
WHERE expires_at <= clock_timestamp();

SELECT reserved_codes, reserved_bytes
FROM exchange.reservation_counters
WHERE singleton;

SELECT pg_total_relation_size('exchange.transfers');
SELECT pg_database_size('defender_exchange');
```

Cleanup runs at startup and every five minutes. Each run deletes at most 100 expired transfers.
Track expired-row count and oldest `expires_at` as cleanup lag.
Track `reserved_codes` against 50 and `reserved_bytes` against 536,870,912.
Track accepted hourly bytes against 268,435,456 and investigate unexpected plateaus or drops.
Track Docker VM and PostgreSQL volume free bytes, Docker log usage, and backup age.
Use `docker system df` and `df -h`; do not prune Exchange images or database volumes during recovery.

## Approval gate

This package stages files only. It does not change HomeServer source, runtime, Tunnel routes, DNS, firewall, PostgreSQL, or public traffic.
Get explicit approval in the current task before any HBA, firewall, Traefik, Tunnel, DNS, deployment, or public smoke-test action.
