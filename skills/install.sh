#!/bin/sh
# Installs the verify-home skill for coding agents, from a verify-home server:
#   curl -fsSL https://your-server/agent/install.sh | sh -s -- https://your-server [project]
# With a project, it also checks that the stored credentials work.
# Without a server, keep checklists in a GitHub repository instead:
#   curl -fsSL https://rbt666.github.io/verify-home/agent/install.sh | sh -s -- https://rbt666.github.io/verify-home --github [owner/repo]
set -eu

main() {
  server=${1:-}
  case $server in
    http://* | https://*) server=${server%/} ;;
    *)
      echo "Usage: sh install.sh https://your-verify-home-server" >&2
      exit 2
      ;;
  esac

  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  curl -fsSL "$server/agent/SKILL.md" -o "$work/SKILL.md"
  curl -fsSL "$server/agent/verify-home.sh" -o "$work/verify-home.sh"

  # ~/.agents/skills is shared by Codex and other agents; Claude Code has its own.
  install_to "$HOME/.agents/skills"
  if [ -d "$HOME/.claude" ]; then
    install_to "$HOME/.claude/skills"
  fi

  if [ "${2:-}" = "--github" ]; then
    VERIFY_HOME_PAGE_URL=$server sh "$HOME/.agents/skills/verify-home/scripts/verify-home.sh" connect-github ${3:+"$3"}
  elif [ -n "${2:-}" ]; then
    sh "$HOME/.agents/skills/verify-home/scripts/verify-home.sh" --project "$2" check
  fi
}

install_to() {
  mkdir -p "$1/verify-home/scripts"
  cp "$work/SKILL.md" "$1/verify-home/SKILL.md"
  cp "$work/verify-home.sh" "$1/verify-home/scripts/verify-home.sh"
  chmod 755 "$1/verify-home/scripts/verify-home.sh"
  echo "Installed $1/verify-home"
}

# Nothing runs until the whole script has been downloaded.
main "$@"
