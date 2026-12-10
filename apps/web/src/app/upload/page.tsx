"use client";

import { useEffect, useRef, useState } from "react";

export default function UploadPage() {
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<{ url: string; name: string; contentType: string }[]>([]);
  const [copyMessage, setCopyMessage] = useState("");

  const [manualLink, setManualLink] = useState("");

  async function copyImageUrl(imageUrl: string) {
    setManualLink("");
    setCopyMessage("正在获取临时下载链接…");
    let url: string;
    let expiry: string;
    try {
      const response = await fetch(imageUrl + "/download-link", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const link = await response.json();
      url = link.url;
      expiry = new Date(link.expiresAt).toLocaleTimeString();
    } catch {
      setCopyMessage("获取链接失败，请确认已登录后重试。");
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopyMessage(`临时下载链接已复制，有效至 ${expiry}。`);
    } catch {
      setManualLink(url);
      setCopyMessage(`请手动复制下方链接，有效至 ${expiry}。`);
    }
  }

  async function upload(file: File) {
    if (busy.current) return;
    const attachment = /\.(zip|7z|rar|gz|tgz|mp4|m4v|mov|webm|mkv)$/i.test(file.name);
    const limit = attachment ? 60 : 10;
    if (!attachment && !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
      setMessage("请选择下方列出的文件格式。");
      return;
    }
    if (file.size > limit * 1024 * 1024) {
      setMessage(`文件超过 ${limit} MiB 上限。`);
      return;
    }
    busy.current = true;
    setWorking(true);
    setMessage("正在上传…");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/v1/images", { method: "POST", body: form });
      if (response.status === 401) {
        setMessage("请先登录，回到此页后重新上传。");
        return;
      }
      if (!response.ok) throw new Error();
      const { url, contentType } = await response.json();
      setFiles(previous => [{ url, name: file.name, contentType }, ...previous]);
      setMessage("上传成功");
    } catch {
      setMessage("上传失败，请检查文件格式或稍后重试。");
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const file = Array.from(event.clipboardData?.files ?? []).find(entry => entry.type.startsWith("image/"));
      if (file) {
        event.preventDefault();
        void upload(file);
      }
    }
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);

  return (
    <main className="page-frame">
      <h1>文件上传</h1>
      <section className="surface panel">
        <p>图片支持 PNG、JPEG、WebP 和 GIF，每张最多 10 MiB，也可粘贴上传。压缩包支持 ZIP、7z、RAR、GZ 和 TGZ，视频支持 MP4、M4V、MOV、WebM 和 MKV，每个文件最多 60 MiB。</p>
        <input aria-label="选择文件" type="file" accept="image/png,image/jpeg,image/webp,image/gif,.zip,.7z,.rar,.gz,.tgz,.mp4,.m4v,.mov,.webm,.mkv" disabled={working}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
        <p role="status">{message}</p>
        {files.length > 0 ? <p>可复制临时下载链接。能访问本站的收件人无需登录即可下载。</p> : null}
        <p role="status" aria-live="polite">{copyMessage}</p>
        {manualLink && <input aria-label="临时下载链接" readOnly value={manualLink} onFocus={event => event.target.select()} />}
        {files.map(({ url, name, contentType }) => contentType.startsWith("image/") ? (
          <figure key={url}>
            <button type="button" aria-label="复制图片地址" title="点击复制图片地址"
              onClick={() => void copyImageUrl(url)}
              style={{ display: "block", maxWidth: "100%", padding: 0, border: 0, background: "transparent", cursor: "copy" }}
            >
              <img src={url} alt="已上传的图片" style={{ display: "block", maxWidth: "100%", maxHeight: 280 }} />
            </button>
            <figcaption><a href={url} target="_blank" rel="noreferrer">打开原图</a></figcaption>
          </figure>
        ) : (
          <figure key={url}>
            {contentType.startsWith("video/") && <video src={url} controls preload="none" style={{ maxWidth: "100%", maxHeight: 280 }} />}
            <figcaption><a href={url} download={name}>{name}</a>{" "}
              <button type="button" onClick={() => void copyImageUrl(url)}>复制下载链接</button>
            </figcaption>
          </figure>
        ))}
      </section>
    </main>
  );
}
