#!/usr/bin/env bash
set -euo pipefail

environment_file="${1:-}"
if [[ -z "$environment_file" || ! -f "$environment_file" ]]; then
    echo "Usage: bash scripts/validate-release.sh <env-file>" >&2
    exit 2
fi

read_value() {
    local key="$1"
    local matches
    matches="$(grep -E "^${key}=" "$environment_file" || true)"
    if [[ -z "$matches" || "$matches" == *$'\n'* ]]; then
        echo "Expected one ${key} entry in ${environment_file}." >&2
        exit 1
    fi
    printf '%s' "${matches#*=}"
}

check_digest() {
    local key="$1"
    local value="$2"
    local image="${value%@sha256:*}"
    local digest="${value##*@}"

    if [[ "$image" == "$value" || "$image" != */* || ! "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
        echo "${key} must use a repository reference and 64-character sha256 digest." >&2
        exit 1
    fi

    if [[ "$digest" == sha256:0000000000000000000000000000000000000000000000000000000000000000 ]]; then
        echo "${key} still uses the example digest placeholder." >&2
        exit 1
    fi

    if [[ "$image" =~ [[:space:]] || "$image" =~ ^- || "$image" =~ /- ]]; then
        echo "${key} has an invalid image reference." >&2
        exit 1
    fi
}

blue="$(read_value EXCHANGE_BLUE_IMAGE)"
green="$(read_value EXCHANGE_GREEN_IMAGE)"
migration="$(read_value EXCHANGE_MIGRATION_IMAGE)"

check_digest EXCHANGE_BLUE_IMAGE "$blue"
check_digest EXCHANGE_GREEN_IMAGE "$green"
check_digest EXCHANGE_MIGRATION_IMAGE "$migration"

if [[ "$migration" != "$blue" && "$migration" != "$green" ]]; then
    echo "EXCHANGE_MIGRATION_IMAGE must match an active slot image digest." >&2
    exit 1
fi

echo "Exchange image references use immutable digests; migration image matches a slot."
