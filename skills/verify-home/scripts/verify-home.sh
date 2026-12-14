#!/bin/sh
# Command-line access to verify-home: a server, or a GitHub repository.
# Needs only a POSIX shell and curl, plus the GitHub CLI to sign in to GitHub.
set -eu

usage() {
  cat >&2 <<'TXT'
Usage: verify-home.sh [--project SLUG] COMMAND

  push FILE.json                 create or update a checklist, prints its link
  feedback CHECKLIST_SLUG        print the reviewer's results as JSON
  preview FILE TITLE [ID]        publish an .html or .zip page; pass ID to add a version
  screenshot PATH                GitHub only: download a screenshot, prints the local file
  check                          verify the configuration and the token
  connect-github [OWNER/REPO]    keep checklists in a GitHub repository, creating a
                                 private one if it does not exist

Configuration comes from ~/.config/verify-home/<project>.env, or from the
environment: VERIFY_HOME_API_BASE_URL, VERIFY_HOME_PROJECT, VERIFY_HOME_API_TOKEN,
or VERIFY_HOME_GITHUB_REPO for a GitHub repository.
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
  if [ -n "${VERIFY_HOME_GITHUB_REPO:-}" ]; then
    repo=$VERIFY_HOME_GITHUB_REPO
    project=${project:-github}
    page_url=${VERIFY_HOME_PAGE_URL:-https://rbt666.github.io/verify-home}
    page_url=${page_url%/}
    check_repo
    use_github
    return
  fi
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
  repo=
  if [ "$project" = "${VERIFY_HOME_PROJECT:-}" ] && [ -n "${VERIFY_HOME_API_TOKEN:-}" ]; then
    base_url=${VERIFY_HOME_API_BASE_URL:-}
    token=$VERIFY_HOME_API_TOKEN
  elif [ -f "$file" ]; then
    # Read values as plain text: the file is data and is never executed.
    base_url=$(sed -n 's/^VERIFY_HOME_API_BASE_URL=//p' "$file" | head -n 1)
    token=$(sed -n 's/^VERIFY_HOME_API_TOKEN=//p' "$file" | head -n 1)
    repo=$(sed -n 's/^VERIFY_HOME_GITHUB_REPO=//p' "$file" | head -n 1)
    page_url=$(sed -n 's/^VERIFY_HOME_PAGE_URL=//p' "$file" | head -n 1)
  fi
  if [ -n "$repo" ]; then
    check_repo
    use_github
    return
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

# --- GitHub mode: checklists and results are files in a repository ---

check_repo() {
  case $repo in
    */*/* | /* | */ | *[!A-Za-z0-9._/-]*) fail "expected OWNER/REPO, got: $repo" ;;
    */*) ;;
    *) fail "expected OWNER/REPO, got: $repo" ;;
  esac
}

use_github() {
  base_url=https://api.github.com
  token=${GH_TOKEN:-${GITHUB_TOKEN:-}}
  if [ -z "$token" ] && command -v gh >/dev/null 2>&1; then
    # Some desktop apps change XDG_CONFIG_HOME, which hides the usual login from gh.
    token=$(gh auth token --hostname github.com 2>/dev/null) ||
      token=$(GH_CONFIG_DIR="$HOME/.config/gh" gh auth token --hostname github.com 2>/dev/null) || token=
  fi
  [ -n "$token" ] || fail "not signed in to GitHub. Install the GitHub CLI and run 'gh auth login', or set GH_TOKEN."
}

# Takes a file with the request body. GraphQL reports most errors with HTTP 200.
graphql() {
  answer=$(request "$base_url/graphql" --header 'Content-Type: application/json' --data-binary "@$1") || exit 1
  case $answer in
    *'"errors":'*)
      printf '%s\n' "$answer" >&2
      fail "GitHub rejected the request for $repo. If the repository just changed, run the command again."
      ;;
  esac
}

json_value() {
  printf '%s' "$answer" | sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p"
}

# Looks up the newest commit. With a file, GitHub also checks that it is valid JSON.
find_head() {
  {
    printf '{"query":"query{repository(owner:\\"%s\\",name:\\"%s\\"){isPrivate defaultBranchRef{name target{oid}}}}","variables":{"file":' "${repo%/*}" "${repo#*/}"
    if [ $# -eq 1 ]; then cat "$1"; else printf 'null'; fi
    printf '}}'
  } >"$work/head.json"
  graphql "$work/head.json"
  branch=$(json_value name)
  head=$(json_value oid)
  public=false
  case $answer in *'"isPrivate":false'*) public=true ;; esac
  [ -n "$head" ] || fail "$repo is empty. Run connect-github $repo once."
}

# commit MESSAGE PATH FILE [PATH FILE]: one commit with every file.
commit() {
  {
    printf '{"query":"mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}","variables":{"input":{"branch":{"repositoryNameWithOwner":"%s","branchName":%s},"expectedHeadOid":"%s","message":{"headline":%s},"fileChanges":{"additions":[' \
      "$repo" "$(json_string "$branch")" "$head" "$(json_string "$1")"
    shift
    separator=
    while [ $# -gt 0 ]; do
      printf '%s{"path":"%s","contents":"' "$separator" "$1"
      base64 <"$2" | tr -d '\r\n'
      printf '"}'
      separator=,
      shift 2
    done
    printf ']}}}}'
  } >"$work/commit.json"
  graphql "$work/commit.json"
}

make_workdir() {
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
}

github_push() {
  slug=$(tr '\n' ' ' <"$1" | grep -o '"slug"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 | sed 's/.*"\([^"]*\)"$/\1/') || slug=
  case $slug in
    '' | -* | *[!a-z0-9-]*) fail "the checklist needs a \"slug\" of lowercase letters, digits and hyphens" ;;
  esac
  make_workdir
  find_head "$1"
  # Replaces the results of the previous round until the user hands back again.
  round_id=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
  [ "${#round_id}" -eq 32 ] || fail "cannot generate review round id"
  printf '{"slug":"%s","roundId":"%s","submittedAt":null,"pushedAt":"%s"}\n' "$slug" "$round_id" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >"$work/feedback.json"
  commit "Send checklist $slug" "checklists/$slug/checklist.json" "$1" "checklists/$slug/feedback.json" "$work/feedback.json"
  printf '{"slug":"%s","checklistUrl":"%s/#/%s/%s","publicRepository":%s}\n' "$slug" "$page_url" "$repo" "$slug" "$public"
}

github_preview() {
  case $1 in
    *.html | *.htm) ;;
    *) fail "a GitHub repository can only show a single .html file. Put CSS, scripts and images inside it." ;;
  esac
  id=${3:-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')}
  case $id in *[!0-9a-f-]*) fail "invalid preview id: $id" ;; esac
  make_workdir
  find_head
  commit "Publish $2" "previews/$id.html" "$1"
  printf '{"id":"%s","previewUrl":"%s/#/%s/preview/%s","publicRepository":%s}\n' "$id" "$page_url" "$repo" "$id" "$public"
}

connect_github() {
  page_url=${VERIFY_HOME_PAGE_URL:-https://rbt666.github.io/verify-home}
  page_url=${page_url%/}
  repo=${1:-}
  [ -z "$repo" ] || check_repo
  use_github
  make_workdir
  answer=$(request "$base_url/user") || exit 1
  login=$(printf '%s\n' "$answer" | sed -n 's/^.*"login": *"\([^"]*\)".*$/\1/p' | head -n 1)
  [ -n "$repo" ] || repo=$login/verify-home-data

  printf '{"query":"query{repository(owner:\\"%s\\",name:\\"%s\\"){isPrivate defaultBranchRef{name}}}"}' "${repo%/*}" "${repo#*/}" >"$work/repo.json"
  answer=$(request "$base_url/graphql" --header 'Content-Type: application/json' --data-binary "@$work/repo.json") || exit 1
  case $answer in
    *'"repository":null'*)
      [ "${repo%/*}" = "$login" ] || fail "cannot find $repo. Create it first, or check that $login may access it."
      request "$base_url/user/repos" --header 'Content-Type: application/json' \
        --data "{\"name\":\"${repo#*/}\",\"private\":true,\"auto_init\":true,\"description\":\"Checklists for verify-home\"}" >/dev/null
      echo "Created the private repository $repo"
      ;;
    *'"defaultBranchRef":null'*)
      readme=$(printf '# %s\n\nChecklists and results, written by [verify-home](%s).\n' "${repo#*/}" "$page_url" | base64 | tr -d '\r\n')
      request --request PUT "$base_url/repos/$repo/contents/README.md" --header 'Content-Type: application/json' \
        --data "{\"message\":\"Set up verify-home\",\"content\":\"$readme\"}" >/dev/null
      ;;
  esac
  case $answer in
    *'"isPrivate":false'*) echo "WARNING: $repo is public. Anyone can see the checklists, notes and screenshots in it." >&2 ;;
  esac

  project=$(printf '%s' "${repo#*/}" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9-' '-')
  if [ -f "$config_dir/$project.env" ] && ! grep -qxF "VERIFY_HOME_GITHUB_REPO=$repo" "$config_dir/$project.env"; then
    project=$(printf '%s' "$repo" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9-' '-')
  fi
  mkdir -p "$config_dir"
  (umask 077 && printf 'VERIFY_HOME_GITHUB_REPO=%s\nVERIFY_HOME_PAGE_URL=%s\n' "$repo" "$page_url" >"$config_dir/$project.env")
  echo "OK: project '$project' uses https://github.com/$repo"
  echo "Open this page once to connect your browser: $page_url/#/$repo"
}

json_string() {
  printf '%s' "$1" | tr -d '\000-\037' | sed 's/\\/\\\\/g; s/"/\\"/g; s/^/"/; s/$/"/'
}

case $command in
  push)
    [ $# -eq 1 ] || usage
    [ -f "$1" ] || fail "no such file: $1"
    load_config
    if [ -n "$repo" ]; then
      github_push "$1"
      exit
    fi
    request --request POST "$base_url/api/v1/projects/$project/checklists" \
      --header 'Content-Type: application/json' \
      --header "Idempotency-Key: push-$(date +%s)-$$" \
      --data-binary "@$1"
    ;;
  feedback)
    [ $# -eq 1 ] || usage
    case $1 in *[!a-z0-9-]*) fail "invalid checklist slug: $1" ;; esac
    load_config
    if [ -n "$repo" ]; then
      request "$base_url/repos/$repo/contents/checklists/$1/feedback.json" --header 'Accept: application/vnd.github.raw+json'
      exit
    fi
    request "$base_url/api/v1/projects/$project/checklists/$1/feedback"
    ;;
  preview)
    [ $# -eq 2 ] || [ $# -eq 3 ] || usage
    [ -f "$1" ] || fail "no such file: $1"
    load_config
    if [ -n "$repo" ]; then
      github_preview "$@"
      exit
    fi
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
    # curl gives `;`, `,` and `"` in a path special meaning, so upload a plainly named copy.
    copy=$(mktemp -d)
    trap 'rm -rf "$copy"' EXIT
    cp "$1" "$copy/$name"
    request --request POST "$base_url$path" --form-string "metadata=$metadata" \
      --form "file=@$copy/$name;type=$type"
    ;;
  screenshot)
    [ $# -eq 1 ] || usage
    case $1 in
      *..* | *[!A-Za-z0-9._/-]*) fail "invalid path: $1" ;;
      checklists/*/screenshots/*) ;;
      *) fail "expected a \"path\" from the feedback" ;;
    esac
    load_config
    [ -n "$repo" ] || fail "this project uses a server. Download the screenshot from its \"url\"."
    target=$(mktemp -d)/$(basename "$1")
    request "$base_url/repos/$repo/contents/$1" --header 'Accept: application/vnd.github.raw+json' --output "$target" >/dev/null
    echo "$target"
    ;;
  connect-github)
    [ $# -le 1 ] || usage
    connect_github "${1:-}"
    ;;
  check)
    load_config
    if [ -n "$repo" ]; then
      make_workdir
      find_head
      echo "OK: project '$project' uses https://github.com/$repo"
      exit
    fi
    request "$base_url/api/v1/projects" >/dev/null
    echo "OK: project '$project' at $base_url"
    ;;
  *) usage ;;
esac
