#!/bin/bash
# Emits the CI service matrix for the current event to $GITHUB_OUTPUT.
# Env: EVENT_NAME, REF, BASE_SHA, HEAD_SHA, DISPATCH_SERVICE, FULL_SECURITY_SCAN
set -euo pipefail

CATALOG=".github/ci/services.json"
SHARED_PATTERN='^(src/Defender\.(Common|Kafka|DistributedCache)/|src/Directory\.|src/[^/]*\.props$|\.github/workflows/docker-build-publish\.yml$|\.github/ci/services\.json$|scripts/detect-changed-services\.sh$)'
INFRA_PATTERN='^(helm/|src/(.*/)?Dockerfile[^/]*$|\.github/workflows/)'
ZERO_SHA="0000000000000000000000000000000000000000"

all_services() { jq -c '.' "$CATALOG"; }

emit() {
    local services_json="$1" shared="$2" infra="$3"
    local portal="false"
    if jq -e 'any(.[]; .service_dir == "Defender.Portal")' <<<"$services_json" > /dev/null; then
        portal="true"
    fi
    {
        echo "services=$(jq -c '.' <<<"$services_json")"
        echo "shared-changed=$shared"
        echo "portal-build=$portal"
        echo "infra-changed=$infra"
    } >> "${GITHUB_OUTPUT:-/dev/stdout}"
    echo "Services: $(jq -r 'map(.service_dir) | join(", ")' <<<"$services_json")"
    echo "Shared libraries changed: $shared; infra changed: $infra; Portal build: $portal"
}

FULL_SCAN="${FULL_SECURITY_SCAN:-false}"

if [ "${EVENT_NAME:-}" = "workflow_dispatch" ]; then
    case "${DISPATCH_SERVICE:-}" in
        ""|"ALL") emit "$(all_services)" "true" "$FULL_SCAN" ;;
        *)
            selected="$(jq -c --arg dir "$DISPATCH_SERVICE" '[.[] | select(.service_dir == $dir)]' "$CATALOG")"
            if [ "$selected" = "[]" ]; then
                echo "Unknown service '$DISPATCH_SERVICE'" >&2
                exit 1
            fi
            emit "$selected" "false" "$FULL_SCAN"
            ;;
    esac
    exit 0
fi

if [[ "${REF:-}" == refs/tags/* ]]; then
    emit "$(all_services)" "true" "true"
    exit 0
fi

BASE_SHA="${BASE_SHA:-}"
if [ -z "$BASE_SHA" ] || [ "$BASE_SHA" = "$ZERO_SHA" ] || ! changed_files="$(git diff --name-only "$BASE_SHA" "$HEAD_SHA")"; then
    echo "No usable base commit, building everything"
    emit "$(all_services)" "true" "true"
    exit 0
fi

infra="false"
if grep -Eq "$INFRA_PATTERN" <<<"$changed_files"; then
    infra="true"
fi

if grep -Eq "$SHARED_PATTERN" <<<"$changed_files"; then
    emit "$(all_services)" "true" "$infra"
    exit 0
fi

selected="[]"
while IFS= read -r entry; do
    service_dir="$(jq -r '.service_dir' <<<"$entry")"
    dockerfile="$(jq -r '.dockerfile' <<<"$entry")"
    if grep -Fq "src/${service_dir}/" <<<"$changed_files" || grep -Fxq "src/${dockerfile}" <<<"$changed_files"; then
        selected="$(jq -c --argjson e "$entry" '. + [$e]' <<<"$selected")"
    fi
done < <(jq -c '.[]' "$CATALOG")
emit "$selected" "false" "$infra"
