# verify-home

[English](README.md) · **简体中文**

Agent 说“做完了”，你在这里验收。

**[在浏览器里直接体验 →](https://rbt666.github.io/verify-home/)** 30 秒，不用安装。

Agent 把只有人能确认的几项整理成一张验收单发过来。你用手机或任意浏览器逐项检查，有问题就写一句、贴张截图，然后交回去。Agent 读取结果，接着修没通过的。

<p>
  <img src="docs/images/checklist.zh-CN.png" width="70%" alt="电脑上的验收单：每项写明动作、期望和失败时要提供的信息">
  <img src="docs/images/checklist-phone.zh-CN.png" width="24%" alt="手机上的同一张验收单">
</p>

可以接入 Claude Code、Codex，以及任何能运行 shell 命令的 Agent。界面支持中文和英文。

## 两种用法

| | 放在 GitHub 上 | 自己部署 |
| --- | --- | --- |
| 需要 | 一个 GitHub 账号，手机和电脑能访问 GitHub | 一台装了 Docker 的机器 |
| 数据在哪 | 你自己的私有仓库 | 你自己的数据库和硬盘 |
| 验收单、截图、结果 | 支持 | 支持 |
| 网页预览 | 单个 `.html`，有仓库权限的人才能看 | `.html` 或整个静态网站，支持多个版本和公开链接 |
| 文件分享、截图归档 | 不支持 | 支持 |

拿不准就先用 GitHub：只要你的手机和电脑能访问 GitHub，整个流程就能跑通。访问 GitHub 不稳定的话（比如在国内不开代理），请选自己部署。两种用法的界面和 Agent Skill 都一样。

## 两种用法

| | 放在 GitHub 上 | 自己部署 |
| --- | --- | --- |
| 需要 | 一个 GitHub 账号，手机和电脑能访问 GitHub | 一台装了 Docker 的机器 |
| 数据在哪 | 你自己的私有仓库 | 你自己的数据库和硬盘 |
| 验收单、截图、结果 | 支持 | 支持 |
| 网页预览 | 单个 `.html`，有仓库权限的人才能看 | `.html` 或整个静态网站，支持多个版本和公开链接 |
| 文件分享、截图归档 | 不支持 | 支持 |

拿不准就先用 GitHub：只要你的手机和电脑能访问 GitHub，整个流程就能跑通。访问 GitHub 不稳定的话（比如在国内不开代理），请选自己部署。两种用法的界面和 Agent Skill 都一样。

## 解决什么问题

Agent 在远程机器上干活、你在别处的时候：

- **产物放哪里**：Agent 做的网页变成手机能打开的链接。截图、备注、验收结果集中存在你的仓库或服务器里，不会散落在聊天记录里。
- **只验该人验的**：Agent 先去掉测试已经覆盖、一眼就能看出来的项，剩下的按“错了会不会花钱、丢数据”排好顺序。你花几分钟就能看完，不用面对一长串清单。
- **反馈 Agent 能直接读**：交回的结果有固定格式，带着备注和截图，不用你把问题复制粘贴进对话。
- **多轮不重复验**：修完再发一轮时，没变的项保留结果，只有改过的项重新检查。
- **双方不用同时在线**：Agent 发完单就停下，你有空再验，验完告诉它一声。
- **有记录可查**：每一轮谁在什么时候判了什么、附了哪些截图，都留着。

如果你就坐在 Agent 所在的电脑前，让它在对话里列几条可能就够了。

它不是：测试框架（它管的是测试覆盖不到的部分）、消息通知（链接由 Agent 在回复里给你），也不是团队用的缺陷管理工具。

### 功能

- **验收单**：按失败后果分组，可以写备注、贴截图。
- **网页预览**：把 Agent 做的网页发布成链接。
- **文件分享**（自己部署）：图片、视频、压缩包的临时下载链接。
- **截图归档**（自己部署）：保存一次运行的步骤、截图和报告，可以生成只读分享链接。

## 两种用法

| | 放在 GitHub 上 | 自己部署 |
| --- | --- | --- |
| 需要 | 一个 GitHub 账号，手机和电脑能访问 GitHub | 一台装了 Docker 的机器 |
| 数据在哪 | 你自己的私有仓库 | 你自己的数据库和硬盘 |
| 验收单、截图、结果 | 支持 | 支持 |
| 网页预览 | 单个 `.html`，有仓库权限的人才能看 | `.html` 或整个静态网站，支持多个版本和公开链接 |
| 文件分享、截图归档 | 不支持 | 支持 |

拿不准就先用 GitHub：只要你的手机和电脑能访问 GitHub，整个流程就能跑通。访问 GitHub 不稳定的话（比如在国内不开代理），请选自己部署。两种用法的界面和 Agent Skill 都一样。

## 能做什么

- **验收单**：按失败后果分组。Agent 再发一轮时，没变的条目保留结果，变了的重新检查。
- **网页预览**：把 Agent 做的网页发布成链接，换台设备也能打开。
- **文件分享**（自己部署）：图片、视频、压缩包的临时下载链接。
- **截图归档**（自己部署）：保存一次运行的步骤、截图和报告，可以生成只读分享链接。

Agent 跑在远程机器、你在别处时最有用。如果你就坐在同一台电脑前，让 Agent 在对话里列几条可能就够了。

## 放在 GitHub 上

1. 在 Agent 运行的机器上，先用 `gh auth login` 登录 [GitHub CLI](https://cli.github.com)，再执行：

   ```bash
   curl -fsSL https://rbt666.github.io/verify-home/agent/install.sh | sh -s -- https://rbt666.github.io/verify-home --github
   ```

   它会安装 Skill，并在你的账号下创建私有仓库 `verify-home-data`。想用别的仓库，在命令最后加上 `用户名/仓库名`。
2. 打开命令输出的链接，用一个只能访问这个仓库的 GitHub 令牌连接浏览器，页面上有步骤。每个浏览器只需连接一次。
3. 重新打开 Agent，对它说：“做完后用 verify-home 发一张验收单给我。”

这是一个静态网页，背后没有服务器，浏览器直接和 GitHub 通信。令牌只存在你的浏览器里，只会发给 `api.github.com`。不想用别人托管的网页，可以 fork 本仓库，在 GitHub Pages 设置里把来源选为 GitHub Actions，然后把命令里的地址换成你自己的。

## 自己部署

需要 Docker 和 Docker Compose。

```bash
git clone https://github.com/rbt666/verify-home.git && cd verify-home
docker compose up -d --build
docker compose logs verify-home
```

1. 打开日志里的设置链接，创建账号和第一个项目。
2. 复制页面上的命令，在 Agent 运行的那台机器上执行。它会把凭据存到 `~/.config/verify-home/`，并把 Skill 装到 `~/.agents/skills`；如果你用 Claude Code，也会装到 `~/.claude/skills`。
3. 重新打开 Agent，对它说：“做完后用 verify-home 发一张验收单给我。”

检查完后点“交给 agent”，再告诉 Agent 你验收完了。

想先看看验收单长什么样，可以推送示例：

```bash
sh ~/.agents/skills/verify-home/scripts/verify-home.sh push examples/checklist.zh-CN.json
```

新建项目、新建和作废 token 都在“Agent 接入”页面。

## 自己部署：从其他设备打开

默认只有运行它的机器能打开。在 `docker-compose.yml` 旁边新建 `.env`，再运行一次 `docker compose up -d`：

```bash
# 浏览器里实际打开的地址
VERIFY_HOME_PUBLIC_URL=https://verify.example.com
# 反向代理或隧道在同一台机器时保持不变
VERIFY_HOME_BIND=127.0.0.1
```

建议用反向代理、Tailscale Serve 或 Cloudflare Tunnel 提供 HTTPS。只在可信局域网里用时，可以设 `VERIFY_HOME_BIND=0.0.0.0`，地址写 `http://<机器 IP>:3000`。

请先设好地址再接入 Agent，因为安装命令里包含这个地址。以后换了地址，新建一个 token 并执行新命令即可。

## 自己部署：日常维护

**更新**：`git pull && docker compose up -d --build`，启动时会自动升级数据库。然后在 Agent 运行的机器上更新 Skill：

```bash
curl -fsSL https://verify.example.com/agent/install.sh | sh -s -- https://verify.example.com
```

**备份**：`database` 和 `storage` 两个 Docker 卷都要备份。`docker compose down -v` 会删除它们。

**忘记密码**：下面的命令会输出新密码，并退出所有登录。

```bash
docker compose exec verify-home bash deploy/reset-password.sh you@example.com
```

**已有统一登录**：`VERIFY_HOME_TRUST_USER_HEADER=1` 会停用内置登录，改为信任请求头 `X-User-Id`。只有前面的代理会验证用户并覆盖这个请求头时才能打开，否则任何人都能冒充成员。

## 支持的文件

下表适用于自己部署。放在 GitHub 上时，支持 10 MB 以内的 PNG、JPEG、WebP 截图和单个 `.html` 网页。

| 类型 | 格式 | 大小上限 | 用在哪里 |
| --- | --- | --- | --- |
| 图片 | PNG、JPEG、WebP；文件上传还支持 GIF | 每张 10 MiB | 验收单、截图归档、文件上传 |
| 网页 | 单个 `.html`，或根目录有 `index.html` 的静态网站 `.zip` | 解压后 20 MiB | 网页预览 |
| 视频 | MP4、M4V、MOV、WebM、MKV | 60 MiB | 文件上传，能否在线播放取决于浏览器 |
| 压缩包 | ZIP、7z、RAR、GZ、TGZ | 60 MiB | 文件上传，只供下载 |
| Markdown | 随一次运行提交的文字，不是单独的文件 | 65,536 个字符 | 截图归档里的报告，登录后可见 |

同一个 ZIP，用网页预览发布会变成能打开的网站；在“文件上传”里上传，就只是一个下载文件。

## 架构

```mermaid
flowchart TD
  A["你的 Agent<br/>Skill + 脚本"]
  U["你，用手机或电脑<br/>同一套验收界面"]
  subgraph G["放在 GitHub 上"]
    R[("你的私有仓库<br/>验收单、截图、结果")]
  end
  subgraph S["自己部署"]
    V["verify-home 服务<br/>Docker"] --> D[("你的数据库和硬盘")]
  end
  A <-->|"推送、读回结果"| R
  A <-->|"推送、读回结果"| V
  U <-->|"验收"| R
  U <-->|"验收"| V
```

两种用法只是数据放的地方不同。放在 GitHub 上时，Agent 用 GitHub CLI 的登录，你用自己的令牌。自己部署时，人用邮箱和密码登录，Agent 用项目 token，可以随时作废。服务内部的组成见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 目前的限制

- 自己部署：只有一个账号，还不能邀请成员。
- 放在 GitHub 上：交回之前，结果只存在当前浏览器里，所以请在同一台设备上验收完。截图删除后，仓库的历史记录里仍然有。
- 没有消息通知，链接由 Agent 在回复里给你。
- 自己部署时，拿到网页预览链接的人都能打开它，预览页面不能联网。详见[网页预览](docs/web-previews.md)。

## 参与开发

见 [CONTRIBUTING.md](CONTRIBUTING.md)。这是个人项目，会尽力回复，但不保证时间。安全问题请看 [SECURITY.md](SECURITY.md)。

[MIT](LICENSE)
