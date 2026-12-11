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
import { useT } from "../../../lib/i18n";

export interface ChecklistItemCardProps {
  readonly item: ChecklistItem;
  readonly compact?: boolean;
  readonly onSave: (
    itemId: string,
    input: UpdateChecklistResultInput
  ) => Promise<ChecklistResult>;
  readonly onConflict: () => Promise<unknown>;
  /** Reports how to save a note that is still waiting for the typing pause, or undefined once it is saved. */
  readonly onUnsavedNote?: (itemId: string, flush: (() => Promise<boolean>) | undefined) => void;
  readonly onUpload: (itemId: string, file: File) => Promise<ChecklistScreenshot>;
  readonly onDeleteScreenshot: (itemId: string, assetId: string) => Promise<void>;
}

export function ChecklistItemCard({
  item,
  compact = false,
  onSave,
  onConflict,
  onUnsavedNote,
  onUpload,
  onDeleteScreenshot
}: ChecklistItemCardProps) {
  const t = useT();
  const statusOptions: readonly { status: ResultStatus; label: string }[] = [
    { status: ChecklistItemResultStatus.Passed, label: t("通过", "Pass") },
    { status: ChecklistItemResultStatus.Failed, label: t("未通过", "Fail") },
    { status: ChecklistItemResultStatus.Skipped, label: t("跳过", "Skip") }
  ];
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

  async function save(patch: Omit<UpdateChecklistResultInput, "version">): Promise<boolean> {
    setSaveState("saving");
    try {
      const result = await onSave(item.id, { version: version.current, ...patch });
      version.current = result.version;
      setSaveState("saved");
      return true;
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        try {
          await onConflict();
          setSaveState("conflict");
        } catch {
          setSaveState("error");
        }
        return false;
      }
      setSaveState("error");
      return false;
    }
  }

  function cancelScheduledSave(): void {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
    onUnsavedNote?.(item.id, undefined);
  }

  function scheduleNoteSave(value: string): void {
    setNote(value);
    setSaveState("idle");
    cancelScheduledSave();
    const flush = () => {
      cancelScheduledSave();
      return save({ note: value });
    };
    timer.current = setTimeout(() => void flush(), 800);
    onUnsavedNote?.(item.id, flush);
  }

  function selectStatus(status: ResultStatus): void {
    cancelScheduledSave();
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
        <div className={styles.statusControl} role="group" aria-label={t(`${item.title} 验收结果`, `${item.title} result`)}>
          {statusOptions.map((option) => (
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
        <span>{t("记录", "Notes")}</span>
        <textarea
          aria-label={t(`${item.title} 记录`, `${item.title} notes`)}
          value={note}
          rows={compact ? 2 : 3}
          placeholder={t("补充现象、复现条件或失败信息…", "What happened, how to reproduce it, error details…")}
          onChange={(event) => scheduleNoteSave(event.target.value)}
        />
      </label>

      <div className={styles.saveMeta} aria-live="polite">
        <span>
          {item.result.lastEditedBy
            ? t(`最后由 ${item.result.lastEditedBy} 修改`, `Last edited by ${item.result.lastEditedBy}`)
            : t("尚无人修改", "Not edited yet")}
        </span>
        <span>
          {saveState === "saving" ? t("保存中…", "Saving…") : null}
          {saveState === "saved" ? t("已保存", "Saved") : null}
          {saveState === "conflict" ? t("内容已由他人更新，已刷新为服务器版本", "Someone else changed this. Showing the latest version.") : null}
          {saveState === "error" ? t("保存失败，请重试", "Could not save. Try again.") : null}
          {item.result.staleNote ? t("旧记录对应的检查内容已变化，请复核", "This item changed after the note was written. Check it again.") : null}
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
          {assetState === "working" ? t("处理中…", "Working…") : t("上传截图", "Upload screenshot")}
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
          aria-label={t(`${item.title} 粘贴图片`, `${item.title} paste image`)}
          placeholder={t("点此粘贴图片（⌘V / Ctrl+V）", "Paste an image here (⌘V / Ctrl+V)")}
          value=""
          onChange={() => { /* Only pasted images are accepted. */ }}
          disabled={assetState === "working"}
        />
        {assetState === "error" ? <p role="alert" className={styles.errorText}>{t("截图操作失败，请重试。", "That did not work. Try again.")}</p> : null}
      </div>

      <details
        className={styles.screenshots}
        open={item.needsScreenshot || item.screenshots.length > 0}
      >
        <summary>
          {t("截图", "Screenshots")} {item.screenshots.length > 0 ? `(${item.screenshots.length})` : ""}
          {item.needsScreenshot ? <span className={styles.required}>{t("建议上传", "Recommended")}</span> : null}
        </summary>
        <div className={styles.screenshotBody}>
          {item.screenshots.length > 0 ? (
            <div className={styles.screenshotGrid}>
              {item.screenshots.map((screenshot) => (
                <figure key={screenshot.id}>
                  <a href={screenshot.originalUrl} target="_blank" rel="noreferrer">
                    <img src={screenshot.url} alt={t(`${item.title} 验收截图`, `${item.title} screenshot`)} />
                  </a>
                  <button
                    type="button"
                    disabled={assetState === "working"}
                    onClick={() => void removeScreenshot(screenshot.id)}
                  >
                    {t("删除", "Delete")}
                  </button>
                </figure>
              ))}
            </div>
          ) : (
            <p>{t("尚未上传截图。", "No screenshots yet.")}</p>
          )}
        </div>
      </details>
    </article>
  );
}
