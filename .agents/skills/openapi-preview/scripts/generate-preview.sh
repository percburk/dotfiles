#!/usr/bin/env bash
set -euo pipefail

readonly REDOCLY_VERSION="2.53.3"
readonly SWAGGER_UI_VERSION="5.33.0"
readonly SKILL_DIR="$HOME/.cursor/skills/openapi-preview"
readonly CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/cursor-openapi-preview"

if [[ $# -lt 1 ]]; then
  echo "Usage: generate-preview.sh <openapi-file> [openapi-file ...]" >&2
  exit 2
fi

spec_paths=("$@")
for spec_path in "${spec_paths[@]}"; do
  if [[ ! -f "$spec_path" ]]; then
    echo "OpenAPI file not found: $spec_path" >&2
    exit 2
  fi

  case "${spec_path##*.}" in
    yaml|yml|json) ;;
    *)
      echo "Expected an OpenAPI .yaml, .yml, or .json file: $spec_path" >&2
      exit 2
      ;;
  esac
done

if ! command -v npx >/dev/null 2>&1; then
  echo "Node.js with npx is required. Install it from https://nodejs.org/." >&2
  exit 3
fi

first_spec="${spec_paths[0]}"
output_dir="$(cd "$(dirname "$first_spec")" && pwd)"
first_file="$(basename "$first_spec")"
first_name="${first_file%.*}"
if [[ $# -eq 1 ]]; then
  output_path="$output_dir/${first_name}-preview.html"
else
  output_path="$output_dir/openapi-preview.html"
fi

temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/openapi-preview.XXXXXX")"
trap 'rm -f "$temp_dir"/*.json 2>/dev/null || true; rmdir "$temp_dir" 2>/dev/null || true' EXIT
render_args=()
index=0

for spec_path in "${spec_paths[@]}"; do
  spec_dir="$(cd "$(dirname "$spec_path")" && pwd)"
  spec_file="$(basename "$spec_path")"
  absolute_spec="$spec_dir/$spec_file"
  bundled_spec="$temp_dir/openapi-$index.json"

  echo "Validating $absolute_spec"
  npx --yes "@redocly/cli@$REDOCLY_VERSION" lint "$absolute_spec" --extends minimal

  echo "Bundling $absolute_spec"
  npx --yes "@redocly/cli@$REDOCLY_VERSION" bundle "$absolute_spec" \
    --dereferenced \
    --output "$bundled_spec"

  render_args+=("$absolute_spec" "$bundled_spec")
  index=$((index + 1))
done

swagger_dir="$CACHE_DIR/node_modules/swagger-ui-dist"
if [[ ! -f "$swagger_dir/swagger-ui.css" || ! -f "$swagger_dir/swagger-ui-bundle.js" ]]; then
  echo "Downloading Swagger UI $SWAGGER_UI_VERSION"
  npm install --silent --no-save --no-package-lock \
    --prefix "$CACHE_DIR" \
    "swagger-ui-dist@$SWAGGER_UI_VERSION"
fi

echo "Generating $output_path"
node "$SKILL_DIR/scripts/render-swagger.js" \
  "$swagger_dir/swagger-ui.css" \
  "$swagger_dir/swagger-ui-bundle.js" \
  "$output_path" \
  "${render_args[@]}"

echo "Preview created: $output_path"

if [[ "${OPENAPI_PREVIEW_NO_OPEN:-0}" != "1" ]]; then
  open "$output_path"
fi
