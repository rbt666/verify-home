"use client";

import { useEffect, useRef, useState } from "react";

import {
  ChecklistItemResultStatus,
  type ChecklistItemResultStatus as ResultStatus
} from "@verify-home/shared";

import { isApiError } from "../../../lib/api-client/errors";
import type {
  ChecklistItem,
  ChecklistResult,
  ChecklistScreenshot,
  UpdateChecklistResultInput
} from "../types";
import styles from "./checklist.module.css";

const STATUS_OPTIONS: readonly { status: ResultStatus; label: string }[] = [
  { status: ChecklistItemResultStatus.Passed, label: "通过" },
  { status: ChecklistItemResultStatus.Failed, label: "未通过" },
  { status: ChecklistItemResultStatus.Skipped, label: "跳过" }
];

export interface ChecklistItemCardProps {
  readonly item: ChecklistItem;
  readonly compact?: boolean;
  readonly onSave: (
    itemId: string,
    input: UpdateChecklistResultInput
  ) => Promise<ChecklistResult>;
  readonly onConflict: () => Promise<unknown>;
  readonly onUpload: (itemId: string, file: File) => Promise<ChecklistScreenshot>;
  readonly onDeleteScreenshot: (itemId: string, assetId: string) => Promise<void>;
}

export function ChecklistItemCard({
  item,
  compact = false,
  onSave,
  onConflict,
  onUpload,
  onDeleteScreenshot
}: ChecklistItemCardProps) {
  const [note, setNote] = useState(item.result.note ?? "");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "conflict" | "error">(
    "idle"
  );
  const [assetState, setAssetState] = useState<"idle" | "working" | "error">("idle");
  const fileInput = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const version = useRef(item.result.version);

  useEffect(() => {
    version.current = item.result.version;
    setNote(item.result.note ?? "");
  }, [item.result.note, item.result.version]);

  useEffect(
    () => () => {
      if (timer.current !== undefined) {
        clearTimeout(timer.current);
      }
    },
    []
  );

  async function save(patch: Omit<UpdateChecklistResultInput, "version">): Promise<void> {
    setSaveState("saving");
    try {
      const result = await onSave(item.id, { version: version.current, ...patch });
      version.current = result.version;
      setSaveState("saved");
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        try {
          await onConflict();
          setSaveState("conflict");
        } catch {
          setSaveState("error");
        }
        return;
      }
      setSaveState("error");
    }
  }

  function scheduleNoteSave(value: string): void {
    setNote(value);
    setSaveState("idle");
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void save({ note: value });
    }, 800);
  }

  function selectStatus(status: ResultStatus): void {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
    void save({ status, note });
  }

  async function upload(file: File | undefined): Promise<void> {
    if (file === undefined) {
      return;
    }
    setAssetState("working");
    try {
      await onUpload(item.id, file);
      setAssetState("idle");
    } catch {
      setAssetState("error");
    }
  }

  async function removeScreenshot(assetId: string): Promise<void> {
    setAssetState("working");
    try {
      await onDeleteScreenshot(item.id, assetId);
      setAssetState("idle");
    } catch {
      setAssetState("error");
    }
  }

  const statusClass = styles[`status_${item.result.status}`] ?? "";
  return (
    <article className={`${styles.item} ${compact ? styles.itemCompact : ""} ${statusClass}`}>
      <div className={styles.itemHeader}>
        <div>
          <p className={styles.itemKey}>{item.key}</p>
          <h3 className={styles.itemTitle}>{item.title}</h3>
          {item.path ? <code className={styles.path}>{item.path}</code> : null}
        </div>
        <div className={styles.statusControl} role="group" aria-label={`${item.title} 验收结果`}>
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option.status}
              type="button"
              className={`${styles.statusButton} ${
                item.result.status === option.status ? styles.statusButtonActive : ""
              } ${styles[`statusButton_${option.status}`] ?? ""}`}
              aria-pressed={item.result.status === option.status}
              disabled={saveState === "saving"}
              onClick={() => selectStatus(option.status)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {!compact ? (
        <dl className={styles.fields}>
          {item.fields.map((field, index) => (
            <div key={`${field.label}-${index}`} className={styles[`field_${field.tone ?? "plain"}`]}>
              <dt>{field.label}</dt>
              <dd>{field.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <label className={styles.noteField}>
        <span>记录</span>
        <textarea
          aria-label={`${item.title} 记录`}
          value={note}
          rows={compact ? 2 : 3}
          placeholder="补充现象、复现条件或失败信息…"
          onChange={(event) => scheduleNoteSave(event.target.value)}
        />
      </label>

      <div className={styles.saveMeta} aria-live="polite">
        <span>
          {item.result.lastEditedBy
            ? `最后由 ${item.result.lastEditedBy} 修改`
            : "尚无人修改"}
        </span>
        <span>
          {saveState === "saving" ? "保存中…" : null}
          {saveState === "saved" ? "已保存" : null}
          {saveState === "conflict" ? "内容已由他人更新，已刷新为服务器版本" : null}
          {saveState === "error" ? "保存失败，请重试" : null}
          {item.result.staleNote ? "旧记录对应的检查内容已变化，请复核" : null}
        </span>
      </div>

      <div
        className={styles.imageEntry}
        onPaste={(event) => {
          const image = Array.from(event.clipboardData.files).find((file) =>
            file.type.startsWith("image/")
          );
          if (image && assetState !== "working") {
            event.preventDefault();
            void upload(image);
          }
        }}
      >
        <button
          className={styles.uploadButton}
          type="button"
          disabled={assetState === "working"}
          onClick={() => fileInput.current?.click()}
        >
          {assetState === "working" ? "处理中…" : "上传截图"}
        </button>
        <input
          ref={fileInput}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            void upload(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <input
          className={styles.pasteTarget}
          aria-label={`${item.title} 粘贴图片`}
          placeholder="点此粘贴图片（⌘V / Ctrl+V）"
          value=""
          onChange={() => { /* Only pasted images are accepted. */ }}
          disabled={assetState === "working"}
        />
        {assetState === "error" ? <p role="alert" className={styles.errorText}>截图操作失败，请重试。</p> : null}
      </div>

      <details
        className={styles.screenshots}
        open={item.needsScreenshot || item.screenshots.length > 0}
      >
        <summary>
          截图 {item.screenshots.length > 0 ? `(${item.screenshots.length})` : ""}
          {item.needsScreenshot ? <span className={styles.required}>建议上传</span> : null}
        </summary>
        <div className={styles.screenshotBody}>
          {item.screenshots.length > 0 ? (
            <div className={styles.screenshotGrid}>
              {item.screenshots.map((screenshot) => (
                <figure key={screenshot.id}>
                  <a href={screenshot.originalUrl} target="_blank" rel="noreferrer">
                    <img src={screenshot.url} alt={`${item.title} 验收截图`} />
                  </a>
                  <button
                    type="button"
                    disabled={assetState === "working"}
                    onClick={() => void removeScreenshot(screenshot.id)}
                  >
                    删除
                  </button>
                </figure>
              ))}
            </div>
          ) : (
            <p>尚未上传截图。</p>
          )}
        </div>
      </details>
    </article>
  );
}
