"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "../../lib/i18n";
import { currentLocale } from "../../lib/locale";

export default function UploadPage() {
  const t = useT();
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<{ url: string; name: string; contentType: string }[]>([]);
  const [copyMessage, setCopyMessage] = useState("");

  const [manualLink, setManualLink] = useState("");

  async function copyImageUrl(imageUrl: string) {
    setManualLink("");
    setCopyMessage(t("正在获取临时下载链接…", "Getting a temporary download link…"));
    let url: string;
    let expiry: string;
    try {
      const response = await fetch(imageUrl + "/download-link", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const link = await response.json();
      url = link.url;
      expiry = new Date(link.expiresAt).toLocaleTimeString(currentLocale() === "zh" ? "zh-CN" : "en-US");
    } catch {
      setCopyMessage(t("获取链接失败，请确认已登录后重试。", "Could not get a link. Make sure you are signed in and try again."));
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopyMessage(t(`临时下载链接已复制，有效至 ${expiry}。`, `Temporary download link copied. Valid until ${expiry}.`));
    } catch {
      setManualLink(url);
      setCopyMessage(t(`请手动复制下方链接，有效至 ${expiry}。`, `Copy the link below. Valid until ${expiry}.`));
    }
  }

  async function upload(file: File) {
    if (busy.current) return;
    const attachment = /\.(zip|7z|rar|gz|tgz|mp4|m4v|mov|webm|mkv)$/i.test(file.name);
    const limit = attachment ? 60 : 10;
    if (!attachment && !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
      setMessage(t("请选择下方列出的文件格式。", "Choose one of the file types listed below."));
      return;
    }
    if (file.size > limit * 1024 * 1024) {
      setMessage(t(`文件超过 ${limit} MiB 上限。`, `The file is larger than the ${limit} MiB limit.`));
      return;
    }
    busy.current = true;
    setWorking(true);
    setMessage(t("正在上传…", "Uploading…"));
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/v1/images", { method: "POST", body: form });
      if (response.status === 401) {
        setMessage(t("请先登录，回到此页后重新上传。", "Sign in, come back to this page and upload again."));
        return;
      }
      if (!response.ok) throw new Error();
      const { url, contentType } = await response.json();
      setFiles(previous => [{ url, name: file.name, contentType }, ...previous]);
      setMessage(t("上传成功", "Uploaded"));
    } catch {
      setMessage(t("上传失败，请检查文件格式或稍后重试。", "Upload failed. Check the file type or try again later."));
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
  });

  return (
    <main className="page-frame">
      <h1>{t("文件上传", "Files")}</h1>
      <section className="surface panel">
        <p>{t("图片支持 PNG、JPEG、WebP 和 GIF，每张最多 10 MiB，也可粘贴上传。压缩包支持 ZIP、7z、RAR、GZ 和 TGZ，视频支持 MP4、M4V、MOV、WebM 和 MKV，每个文件最多 60 MiB。", "Images: PNG, JPEG, WebP and GIF, up to 10 MiB each. You can also paste them. Archives: ZIP, 7z, RAR, GZ and TGZ. Videos: MP4, M4V, MOV, WebM and MKV. Up to 60 MiB each.")}</p>
        <input aria-label={t("选择文件", "Choose a file")} type="file" accept="image/png,image/jpeg,image/webp,image/gif,.zip,.7z,.rar,.gz,.tgz,.mp4,.m4v,.mov,.webm,.mkv" disabled={working}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
        <p role="status">{message}</p>
        {files.length > 0 ? <p>{t("可复制临时下载链接。能访问本站的收件人无需登录即可下载。", "Copy a temporary download link to share a file. Anyone who can reach this site can use it without signing in.")}</p> : null}
        <p role="status" aria-live="polite">{copyMessage}</p>
        {manualLink && <input aria-label={t("临时下载链接", "Temporary download link")} readOnly value={manualLink} onFocus={event => event.target.select()} />}
        {files.map(({ url, name, contentType }) => contentType.startsWith("image/") ? (
          <figure key={url}>
            <button type="button" aria-label={t("复制图片地址", "Copy image link")} title={t("点击复制图片地址", "Click to copy the image link")}
              onClick={() => void copyImageUrl(url)}
              style={{ display: "block", maxWidth: "100%", padding: 0, border: 0, background: "transparent", cursor: "copy" }}
            >
              <img src={url} alt={t("已上传的图片", "Uploaded image")} style={{ display: "block", maxWidth: "100%", maxHeight: 280 }} />
            </button>
            <figcaption><a href={url} target="_blank" rel="noreferrer">{t("打开原图", "Open original")}</a></figcaption>
          </figure>
        ) : (
          <figure key={url}>
            {contentType.startsWith("video/") && <video src={url} controls preload="none" style={{ maxWidth: "100%", maxHeight: 280 }} />}
            <figcaption><a href={url} download={name}>{name}</a>{" "}
              <button type="button" onClick={() => void copyImageUrl(url)}>{t("复制下载链接", "Copy download link")}</button>
            </figcaption>
          </figure>
        ))}
      </section>
    </main>
  );
}
