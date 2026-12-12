# verify-home

**English** · [简体中文](README.zh-CN.md)

Your coding agent says it's done. verify-home is where you check.

**[Try it in your browser →](https://rbt666.github.io/verify-home/)** 30 seconds, nothing to install.

The agent sends a short checklist of what only a human can confirm. You go through it on your phone or any browser, attach screenshots where something is wrong, and hand it back. The agent reads the results and fixes what failed.

<p>
  <img src="docs/images/checklist.png" width="70%" alt="A checklist on a desktop browser: each item lists the action, the expected result and what to report on failure">
  <img src="docs/images/checklist-phone.png" width="24%" alt="The same checklist on a phone">
</p>

It works with Claude Code, Codex and any agent that can run a shell command. The interface is available in English and Chinese; checklists can be written in any language.

## Two ways to use it

| | On GitHub | Self-hosted |
| --- | --- | --- |
| You need | A GitHub account, and devices that can reach GitHub | A machine with Docker |
| Your data is in | Your own private repository | Your own database and disk |
| Checklists, screenshots, results | Yes | Yes |
| Page previews | One `.html` file, seen only by people with access to the repository | `.html` or a whole static site, with versions and a public link |
| File sharing, screenshot archive | No | Yes |

Start with GitHub if you are not sure: if your phone or computer can reach GitHub, the whole flow works. Where GitHub is blocked or unreliable, self-host instead. Both use the same interface and the same agent skill.

## Two ways to use it

| | On GitHub | Self-hosted |
| --- | --- | --- |
| You need | A GitHub account, and devices that can reach GitHub | A machine with Docker |
| Your data is in | Your own private repository | Your own database and disk |
| Checklists, screenshots, results | Yes | Yes |
| Page previews | One `.html` file, seen only by people with access to the repository | `.html` or a whole static site, with versions and a public link |
| File sharing, screenshot archive | No | Yes |

Start with GitHub if you are not sure: if your phone or computer can reach GitHub, the whole flow works. Where GitHub is blocked or unreliable, self-host instead. Both use the same interface and the same agent skill.

## What it solves

When the agent works on a remote machine and you are somewhere else:

- **Where its work goes.** Pages it built become links you can open on your phone. Screenshots, notes and results stay in one place, your repository or your server, instead of scattered across chat logs.
- **Only what needs a human.** The agent drops what its tests already prove and what anyone would notice at once, and sorts the rest by what a failure would cost. You get a few minutes of checking, not a long list.
- **Feedback the agent can read.** Results come back in a fixed format, with notes and screenshots, so you never paste problems into the chat.
- **No repeated checks.** When the agent sends another round, results of unchanged items are kept and only changed items are checked again.
- **No waiting on each other.** The agent sends the checklist and stops. You check when you have time, then tell it you are done.
- **A record.** Who decided what, when, and with which screenshots, kept for every round.

If you sit in front of the same computer as the agent, asking it to list things in the chat may be enough.

What it is not: a test runner (it covers what tests cannot), a notification service (the agent gives you the link), or a bug tracker for a team.

### Features

- **Checklists** grouped by what a failure would cost, with screenshots and notes.
- **Page previews**: publish a page the agent made as a link.
- **File sharing** (self-hosted): temporary download links for images, videos and archives.
- **Screenshot archive** (self-hosted): the steps, screenshots and report of a run, with read-only share links.

## Two ways to use it

| | On GitHub | Self-hosted |
| --- | --- | --- |
| You need | A GitHub account, and devices that can reach GitHub | A machine with Docker |
| Your data is in | Your own private repository | Your own database and disk |
| Checklists, screenshots, results | Yes | Yes |
| Page previews | One `.html` file, seen only by people with access to the repository | `.html` or a whole static site, with versions and a public link |
| File sharing, screenshot archive | No | Yes |

Start with GitHub if you are not sure: if your phone or computer can reach GitHub, the whole flow works. Where GitHub is blocked or unreliable, self-host instead. Both use the same interface and the same agent skill.

## What you get

- **Checklists** grouped by what a failure would cost. When the agent sends another round, results of unchanged items are kept and changed items are reset.
- **Page previews**: publish a page the agent made as a link, so you can open it from another device.
- **File sharing** (self-hosted): temporary download links for images, videos and archives.
- **Screenshot archive** (self-hosted): the steps, screenshots and report of a run, with read-only share links.

It is most useful when the agent works on a remote machine and you are somewhere else. If you sit in front of the same computer, asking the agent to list things in the chat may be enough.

## Start on GitHub

1. On the machine where your agent works, sign in to the [GitHub CLI](https://cli.github.com) with `gh auth login`, then run:

   ```bash
   curl -fsSL https://rbt666.github.io/verify-home/agent/install.sh | sh -s -- https://rbt666.github.io/verify-home --github
   ```

   It installs the skill and creates the private repository `verify-home-data` in your account. To use another repository, add `owner/name` at the end.
2. Open the link it prints and connect your browser with a GitHub token that can access only that repository. The page walks you through it. Do this once in every browser you use.
3. Restart your agent and tell it: *"When you're done, send me a checklist with verify-home."*

The page is static: it has no server of its own, and your browser talks directly to GitHub. The token stays in your browser and is sent only to `api.github.com`. If you would rather not trust a page hosted by someone else, fork this repository, enable GitHub Pages with GitHub Actions as the source, and use your own address in the command.

## Start self-hosted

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

## Opening a self-hosted server from other devices

By default only the machine running it can open the site. Put a `.env` file next to `docker-compose.yml` and run `docker compose up -d` again:

```bash
# The address you open in the browser
VERIFY_HOME_PUBLIC_URL=https://verify.example.com
# Keep this when the reverse proxy or tunnel runs on the same machine
VERIFY_HOME_BIND=127.0.0.1
```

Use a reverse proxy, Tailscale Serve or Cloudflare Tunnel for HTTPS. On a trusted local network you can set `VERIFY_HOME_BIND=0.0.0.0` and use `http://<machine IP>:3000`.

Set this up before connecting agents: the install command contains the address. If you change it later, create a new token and run the new command.

## Running a self-hosted server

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

For self-hosted servers. On GitHub, use PNG, JPEG or WebP screenshots up to 10 MB and single `.html` pages.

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
  A["Your agent<br/>skill + shell script"]
  U["You, on a phone or computer<br/>the same checklist interface"]
  subgraph G["On GitHub"]
    R[("Your private repository<br/>checklists, screenshots, results")]
  end
  subgraph S["Self-hosted"]
    V["verify-home server<br/>Docker"] --> D[("Your database and disk")]
  end
  A <-->|"send checklist, read results"| R
  A <-->|"send checklist, read results"| V
  U <-->|"review"| R
  U <-->|"review"| V
```

Only the place where the data lives differs. On GitHub, the agent signs in with the GitHub CLI and you with your own token. On a server, you sign in with email and password, and agents use a project token that you can revoke at any time. The parts of the server are described in [CONTRIBUTING.md](CONTRIBUTING.md).

## Limits

- Self-hosted: one account. Members cannot be invited yet.
- On GitHub: results stay in the browser until you hand them back, so finish a review on the device where you started. Screenshots stay in the repository history after you delete them.
- No notifications: the agent gives you the link in its reply.
- Self-hosted page previews are public to anyone with the link and run without network access. See [web previews](docs/web-previews.md) (Chinese).

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). This is a personal project, maintained on a best-effort basis. To report a vulnerability, see [SECURITY.md](SECURITY.md).

[MIT](LICENSE)
