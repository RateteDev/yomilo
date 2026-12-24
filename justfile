set shell := ["bash", "-euo", "pipefail", "-c"]

# Install the locked JS workspace and commit hooks
[group('Setup')]
setup:
    git config core.hooksPath .githooks
    just install

# Install JS dependencies without changing the lockfile
[group('Setup')]
install:
    bun install --frozen-lockfile

# Check first-party TS/JSON/CSS formatting and lint
[group('Repo')]
check:
    bunx biome check .

# Check the TS workspace: formatting, types and unit tests
[group('TS')]
ts-ci: check
    bunx tsc --project packages/yomilo/tsconfig.json --noEmit
    bunx tsc --project packages/yomilo-directives/tsconfig.json --noEmit
    bunx tsc --project packages/yomilo-highlight/tsconfig.json --noEmit
    bunx tsc --project packages/yomilo-html/tsconfig.json --noEmit
    bunx tsc --project packages/yomilo-rules/tsconfig.json --noEmit
    bunx tsc --project tools/tsconfig.json --noEmit
    bun test packages/yomilo/tests/unit/ packages/yomilo-directives/tests/unit/ packages/yomilo-highlight/tests/unit/ packages/yomilo-html/tests/unit/ packages/yomilo-rules/tests/unit/

# Run every local check
[group('CI')]
ci-local: ts-ci

# Pack each package into dist/ as the tarballs attached to a GitHub Release
[group('Release')]
pack:
    bun tools/pack.ts

# Publish the tarballs of the pushed tag v{version} as a GitHub Release
[group('Release')]
release: ci-local
    #!/usr/bin/env bash
    set -euo pipefail
    tag="v$(jq -r .version package.json)"
    test -z "$(git status --porcelain)" || { echo "The working tree is not clean" >&2; exit 1; }
    test "$(git rev-parse "$tag^{commit}")" = "$(git rev-parse HEAD)" || { echo "HEAD is not $tag" >&2; exit 1; }
    test "$(git cat-file -t "$tag")" = tag || { echo "$tag is not an annotated tag" >&2; exit 1; }
    git ls-remote --exit-code --tags origin "refs/tags/$tag" > /dev/null || { echo "$tag is not pushed" >&2; exit 1; }
    YOMILO_RELEASE_TAG="$tag" just pack
    gh release create "$tag" dist/*.tgz --verify-tag --title "$tag" --notes-from-tag
