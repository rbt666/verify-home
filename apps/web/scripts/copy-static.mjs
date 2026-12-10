// `output: "standalone"` leaves static assets out on purpose; put them next to the server.
import { cpSync } from "node:fs";
import { fileURLToPath } from "node:url";

const next = fileURLToPath(new URL("../.next/", import.meta.url));
cpSync(fileURLToPath(new URL("../public", import.meta.url)), `${next}standalone/apps/web/public`, { recursive: true });
cpSync(`${next}static`, `${next}standalone/apps/web/.next/static`, { recursive: true });
