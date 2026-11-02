#!/bin/bash

set -e

SERVICE="${1:-}"
IMAGE_TAG="${2:-}"
VALUES_DIR="helm/service-template"

if [ -z "$SERVICE" ]; then
    echo "Error: service parameter is required"
    exit 1
fi

if [ -z "$IMAGE_TAG" ]; then
    echo "Error: image_tag parameter is required"
    exit 1
fi

VALID_SERVICES=("portal" "portal-mcp" "user-management" "wallet" "risk-games" "notification" "job-scheduler" "identity" "budget-tracker" "health-care" "travel-calendar" "car" "personal-food-advisor")

if [ "$SERVICE" != "ALL" ]; then
    VALID=false
    for valid_service in "${VALID_SERVICES[@]}"; do
        if [ "$SERVICE" == "$valid_service" ]; then
            VALID=true
            break
        fi
    done
    
    if [ "$VALID" != "true" ]; then
        echo "Error: Invalid service '$SERVICE'. Valid services are: ${VALID_SERVICES[*]} or ALL"
        exit 1
    fi
fi

if ! command -v yq &> /dev/null; then
    echo "Installing yq..."
    YQ_VERSION="v4.40.5"
    YQ_BINARY="yq_linux_amd64"
    wget -q "https://github.com/mikefarah/yq/releases/download/${YQ_VERSION}/${YQ_BINARY}" -O /tmp/yq
    chmod +x /tmp/yq
    sudo mv /tmp/yq /usr/local/bin/yq
    echo "yq installed successfully"
fi

MODIFIED_FILES=()

# A pinned digest wins over the tag at render time, so it must move with the tag.
update_image() {
    local values_file="$1"
    yq '.image.tag = "'"$IMAGE_TAG"'"' -i "$values_file"

    local current_digest
    current_digest="$(yq '.image.digest // ""' "$values_file")"
    if [ -n "$current_digest" ]; then
        local repository digest
        repository="$(yq '.image.repository' "$values_file")"
        digest="$(curl -fsSL "https://hub.docker.com/v2/repositories/${repository}/tags/${IMAGE_TAG}" | jq -r '.digest // empty')"
        if [[ ! "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]; then
            echo "Error: could not resolve digest for ${repository}:${IMAGE_TAG}"
            exit 1
        fi
        yq '.image.digest = "'"$digest"'"' -i "$values_file"
        echo "Updated $values_file with digest: $digest"
    fi

    MODIFIED_FILES+=("$values_file")
    echo "Updated $values_file with tag: $IMAGE_TAG"
}

if [ "$SERVICE" == "ALL" ]; then
    for service in "${VALID_SERVICES[@]}"; do
        VALUES_FILE="${VALUES_DIR}/values-${service}.yaml"
        
        if [ ! -f "$VALUES_FILE" ]; then
            echo "Error: Values file not found: $VALUES_FILE"
            exit 1
        fi
        
        update_image "$VALUES_FILE"
    done
else
    VALUES_FILE="${VALUES_DIR}/values-${SERVICE}.yaml"
    
    if [ ! -f "$VALUES_FILE" ]; then
        echo "Error: Values file not found: $VALUES_FILE"
        exit 1
    fi
    
    update_image "$VALUES_FILE"
fi

echo ""
echo "Modified files:"
for file in "${MODIFIED_FILES[@]}"; do
    echo "  - $file"
done
