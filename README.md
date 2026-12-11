# verify-home

**English** · [简体中文](README.zh-CN.md)

Your coding agent says it's done. verify-home is where you check.

**[Try it in your browser →](https://rbt666.github.io/verify-home/)** 30 seconds, nothing to install.

The agent sends a short checklist of what only a human can confirm. You go through it on your phone or any browser, attach screenshots where something is wrong, and hand it back. The agent reads the results and fixes what failed.

<p>
  <img src="docs/images/checklist.png" width="70%" alt="A checklist on a desktop browser: each item lists the action, the expected result and what to report on failure">
  <img src="docs/images/checklist-phone.png" width="24%" alt="The same checklist on a phone">
</p>

It is self-hosted and works with Claude Code, Codex and any agent that can run a shell command. The interface is available in English and Chinese; checklists can be written in any language.

## What you get

- **Checklists** grouped by what a failure would cost. When the agent sends another round, results of unchanged items are kept and changed items are reset.
- **Page previews**: publish an HTML file or a static site as a link, with versions, so you can open it from another device.
- **File sharing**: temporary download links for images, videos and archives.
- **Screenshot archive**: the steps, screenshots and report of a run, with read-only share links.

It is most useful when the agent works on a remote machine and you are somewhere else. If you sit in front of the same computer, asking the agent to list things in the chat may be enough.

## Quick start

You need Docker with Compose.

```bash
git clone https://github.com/rbt666/verify-home.git && cd verify-home
docker compose up -d --build
docker compose logs verify-home
```

1. Open the setup link printed in the log. Create your account and first project.
2. Copy the command shown on the page and run it on the machine where your agent works. It stores the credentials in `~/.config/verify-home/` and installs the skill into `~/.agents/skills` and, if you use Claude Code, `~/.claude/skills`.
3. Restart your agent and tell it: *"When you're done, send me a checklist with verify-home."*

When you have gone through the checklist, press **Hand back to agent** and tell the agent you are done.

To see what a checklist looks like before involving an agent, push the example:

```bash
sh ~/.agents/skills/verify-home/scripts/verify-home.sh push examples/checklist.en.json
```

Add projects, create tokens and revoke them under **Agent access**.

## Opening it from other devices

By default only the machine running it can open the site. Put a `.env` file next to `docker-compose.yml` and run `docker compose up -d` again:

```bash
# The address you open in the browser
VERIFY_HOME_PUBLIC_URL=https://verify.example.com
# Keep this when the reverse proxy or tunnel runs on the same machine
VERIFY_HOME_BIND=127.0.0.1
```

Use a reverse proxy, Tailscale Serve or Cloudflare Tunnel for HTTPS. On a trusted local network you can set `VERIFY_HOME_BIND=0.0.0.0` and use `http://<machine IP>:3000`.

Set this up before connecting agents: the install command contains the address. If you change it later, create a new token and run the new command.

## Running it

**Update**: `git pull && docker compose up -d --build`. Database migrations run on start. Then update the skill on the machines your agents use:

```bash
curl -fsSL https://verify.example.com/agent/install.sh | sh -s -- https://verify.example.com
```

**Back up** both Docker volumes, `database` and `storage`. `docker compose down -v` deletes them.

**Forgotten password**: this prints a new one and signs out every session.

```bash
docker compose exec verify-home bash deploy/reset-password.sh you@example.com
```

**Existing single sign-on**: `VERIFY_HOME_TRUST_USER_HEADER=1` turns off the built-in login and trusts the `X-User-Id` header. Enable it only behind a proxy that authenticates users and overwrites that header; otherwise anyone can impersonate a member.

## Supported files

| Type | Formats | Size limit | Where |
| --- | --- | --- | --- |
| Images | PNG, JPEG, WebP; GIF in file sharing only | 10 MiB each | Checklists, screenshot archive, file sharing |
| Web pages | One `.html` file, or a static site as `.zip` with `index.html` at its root | 20 MiB, unpacked | Page previews |
| Videos | MP4, M4V, MOV, WebM, MKV | 60 MiB | File sharing; playback depends on the browser |
| Archives | ZIP, 7z, RAR, GZ, TGZ | 60 MiB | File sharing, download only |
| Markdown | Text sent along with a run, not a separate file | 65,536 characters | Report in the screenshot archive, visible after signing in |

A ZIP published as a page preview opens as a website. The same ZIP uploaded under **Files** is only a download.

## How it works

```mermaid
flowchart TD
  A["Agent machine<br/>skill + shell script"] -->|"push checklist, read results"| W
  U["Your browser<br/>phone or computer"] -->|"review, add screenshots"| W
  subgraph D["Docker Compose"]
    W["Web server, Next.js<br/>the only exposed port"] -->|"forwards API requests"| P["API server, Node.js"]
    P --> DB[("PostgreSQL<br/>accounts, checklists, results")]
    P --> F[("File storage<br/>screenshots, uploads, previews")]
  end
```

People sign in with email and password. Agents use a project token that you can revoke at any time. The server hands out the skill itself, so the skill you install matches the version you run.

## Limits

- One account. Members cannot be invited yet.
- No notifications: the agent gives you the link in its reply.
- Page previews are public to anyone with the link and run without network access. See [web previews](docs/web-previews.md) (Chinese).

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). This is a personal project, maintained on a best-effort basis. To report a vulnerability, see [SECURITY.md](SECURITY.md).

[MIT](LICENSE)
