#!/bin/bash
# Commits and pushes promoted helm values. Usage: commit-promotion.sh <service> <image_tag> [branch] [skip-ci]
set -euo pipefail

SERVICE="${1:?service is required}"
IMAGE_TAG="${2:?image_tag is required}"
BRANCH_NAME="${3:-$(git rev-parse --abbrev-ref HEAD)}"
SKIP_CI="${4:-}"

git config user.name "forgejo-actions[bot]"
git config user.email "actions@git.coded-by-danil.dev"

VALUES_FILES="helm/service-template/values-*.yaml"

if [ -z "$(git status --porcelain -- $VALUES_FILES)" ]; then
    echo "No changes detected. Values files already contain the specified tag."
    exit 0
fi

MESSAGE="chore(deploy): promote ${SERVICE} to ${IMAGE_TAG} on ${BRANCH_NAME}"
if [ "$SKIP_CI" = "skip-ci" ]; then
    MESSAGE="${MESSAGE} [skip ci]"
fi

git add -- $VALUES_FILES
git commit -m "$MESSAGE"
git pull --rebase origin "$BRANCH_NAME"
git push origin "$BRANCH_NAME"
