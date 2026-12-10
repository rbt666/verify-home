"use client";

import { useState } from "react";

import type { ApiClient } from "../../../lib/api-client/client";
import { ShareLinkDialog } from "./share-link-dialog";
import { useT } from "../../../lib/i18n";

export function ShareLinkButton({
  runId,
  client
}: {
  readonly runId: string;
  readonly client?: ApiClient | undefined;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="button" type="button" onClick={() => setOpen(true)}>
        {t("创建分享", "Share")}
      </button>
      {open ? (
        <ShareLinkDialog runId={runId} client={client} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
