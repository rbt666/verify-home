import { useLayoutEffect, useRef } from "react";

/** Runs untrusted HTML without access to this site, its storage or the stored GitHub token. */
export function SandboxedPage({ title, html }: { readonly title: string; readonly html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);

  useLayoutEffect(() => {
    const send = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && event.data === "ready") {
        frame.current?.contentWindow?.postMessage(html, "*");
        window.removeEventListener("message", send);
      }
    };
    window.addEventListener("message", send);
    return () => window.removeEventListener("message", send);
  }, [html]);

  return <iframe key={html} ref={frame} title={title} sandbox="allow-scripts allow-forms allow-modals" src="./frame.html" />;
}
