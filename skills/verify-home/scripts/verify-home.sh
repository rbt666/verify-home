#!/bin/sh
# Command-line access to a verify-home server. Needs only a POSIX shell and curl.
set -eu

usage() {
  cat >&2 <<'TXT'
Usage: verify-home.sh [--project SLUG] COMMAND

  push FILE.json                 create or update a checklist, prints its link
  feedback CHECKLIST_SLUG        print the reviewer's results as JSON
  preview FILE TITLE [ID]        publish an .html or .zip page; pass ID to add a version
  check                          verify the configuration and the token

Configuration comes from ~/.config/verify-home/<project>.env, or from the
environment: VERIFY_HOME_API_BASE_URL, VERIFY_HOME_PROJECT, VERIFY_HOME_API_TOKEN.
TXT
  exit 2
}

fail() {
  echo "verify-home: $*" >&2
  exit 1
}

project=${VERIFY_HOME_PROJECT:-}
if [ "${1:-}" = "--project" ]; then
  [ $# -ge 2 ] || usage
  project=$2
  shift 2
fi
[ $# -ge 1 ] || usage
command=$1
shift

# Fixed on purpose: the install command and every agent must agree on it, whatever XDG_CONFIG_HOME says.
config_dir=$HOME/.config/verify-home

load_config() {
  if [ -z "$project" ]; then
    set -- "$config_dir"/*.env
    [ -e "$1" ] || fail "not configured. Open the 'Agent 接入 / Agent access' page of your verify-home server and run the command shown there."
    if [ $# -gt 1 ]; then
      names=
      for file in "$@"; do names="$names $(basename "$file" .env)"; done
      fail "several projects are configured, choose one with --project:$names"
    fi
    project=$(basename "$1" .env)
  fi
  case $project in
    *[!a-z0-9-]*) fail "invalid project: $project" ;;
  esac

  file=$config_dir/$project.env
  base_url=
  token=
  if [ "$project" = "${VERIFY_HOME_PROJECT:-}" ] && [ -n "${VERIFY_HOME_API_TOKEN:-}" ]; then
    base_url=${VERIFY_HOME_API_BASE_URL:-}
    token=$VERIFY_HOME_API_TOKEN
  elif [ -f "$file" ]; then
    # Read values as plain text: the file is data and is never executed.
    base_url=$(sed -n 's/^VERIFY_HOME_API_BASE_URL=//p' "$file" | head -n 1)
    token=$(sed -n 's/^VERIFY_HOME_API_TOKEN=//p' "$file" | head -n 1)
  fi
  [ -n "$base_url" ] && [ -n "$token" ] || fail "no configuration for project '$project' in $config_dir"
  base_url=${base_url%/}
}

# The token goes through stdin so that it never shows up in the process list.
request() {
  output=$(printf 'header = "Authorization: Bearer %s"\n' "$token" |
    curl --config - --silent --show-error --max-time 120 --write-out '\n%{http_code}' "$@") ||
    fail "cannot reach $base_url"
  status=$(printf '%s\n' "$output" | tail -n 1)
  body=$(printf '%s\n' "$output" | sed '$d')
  case $status in
    2??) printf '%s\n' "$body" ;;
    *)
      printf '%s\n' "$body" >&2
      fail "server answered HTTP $status"
      ;;
  esac
}

json_string() {
  printf '%s' "$1" | tr -d '\000-\037' | sed 's/\\/\\\\/g; s/"/\\"/g; s/^/"/; s/$/"/'
}

case $command in
  push)
    [ $# -eq 1 ] || usage
    [ -f "$1" ] || fail "no such file: $1"
    load_config
    request --request POST "$base_url/api/v1/projects/$project/checklists" \
      --header 'Content-Type: application/json' \
      --header "Idempotency-Key: push-$(date +%s)-$$" \
      --data-binary "@$1"
    ;;
  feedback)
    [ $# -eq 1 ] || usage
    case $1 in *[!a-z0-9-]*) fail "invalid checklist slug: $1" ;; esac
    load_config
    request "$base_url/api/v1/projects/$project/checklists/$1/feedback"
    ;;
  preview)
    [ $# -eq 2 ] || [ $# -eq 3 ] || usage
    [ -f "$1" ] || fail "no such file: $1"
    case $1 in
      *.html | *.htm) name=index.html type=text/html ;;
      *.zip) name=site.zip type=application/zip ;;
      *) fail "expected an .html or .zip file" ;;
    esac
    path=/api/v1/web-previews
    if [ $# -eq 3 ]; then
      case $3 in *[!0-9a-f-]*) fail "invalid preview id: $3" ;; esac
      path=$path/$3/versions
    fi
    metadata="{\"title\":$(json_string "$2")}"
    load_config
    # curl gives `;`, `,` and `"` in a path special meaning, so upload a plainly named copy.
    copy=$(mktemp -d)
    trap 'rm -rf "$copy"' EXIT
    cp "$1" "$copy/$name"
    request --request POST "$base_url$path" --form-string "metadata=$metadata" \
      --form "file=@$copy/$name;type=$type"
    ;;
  check)
    load_config
    request "$base_url/api/v1/projects" >/dev/null
    echo "OK: project '$project' at $base_url"
    ;;
  *) usage ;;
esac
