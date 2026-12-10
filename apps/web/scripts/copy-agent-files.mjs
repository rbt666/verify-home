// The server hands out the agent skill itself, so the skill always matches its version.
import { cpSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const skills = fileURLToPath(new URL("../../../skills/", import.meta.url));
const target = fileURLToPath(new URL("../public/agent/", import.meta.url));
mkdirSync(target, { recursive: true });
cpSync(`${skills}install.sh`, `${target}install.sh`);
cpSync(`${skills}verify-home/SKILL.md`, `${target}SKILL.md`);
cpSync(`${skills}verify-home/scripts/verify-home.sh`, `${target}verify-home.sh`);
