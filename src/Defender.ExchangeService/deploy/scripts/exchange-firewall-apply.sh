#!/usr/bin/env bash
# Idempotently applies the Exchange DOCKER-USER rules. Safe to run repeatedly; never flushes other rules.
set -euo pipefail

rules_file=/opt/defender-exchange/firewall/exchange-docker-user.rules

iptables-restore --test --noflush < "$rules_file"

while iptables -C DOCKER-USER -j EXCHANGE-DOCKER-USER 2>/dev/null; do
  iptables -D DOCKER-USER -j EXCHANGE-DOCKER-USER
done
while iptables -C INPUT -i br-exchange -s 172.29.240.0/29 -j DROP 2>/dev/null; do
  iptables -D INPUT -i br-exchange -s 172.29.240.0/29 -j DROP
done

iptables-restore --noflush < "$rules_file"
