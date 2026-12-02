"use client";

import Image from "next/image";
import styles from "./action-popup.module.css";

export type ActionPopupNotice = {
  kind: "success" | "error" | "confirm";
  title: string;
  message: string;
  icon?: "trash";
  confirmLabel?: string;
  onConfirm?: () => void;
};

export default function ActionPopup({
  notice,
  onClose,
}: {
  notice: ActionPopupNotice | null;
  onClose: () => void;
}) {
  if (!notice) return null;

  const isConfirm = notice.kind === "confirm";

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <section
        className={styles.dialog}
        role={isConfirm ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby="action-popup-title"
        aria-describedby="action-popup-message"
      >
        <span
          className={`${styles.icon} ${
            isConfirm ? styles.confirmIcon : styles[notice.kind]
          } ${notice.icon === "trash" ? styles.assetIcon : ""}`}
          aria-hidden="true"
        >
          {notice.icon === "trash" ? (
            <Image src="/images/trash.png" alt="" width={38} height={38} />
          ) : notice.kind === "success" ? (
            "✓"
          ) : notice.kind === "error" ? (
            "!"
          ) : (
            "?"
          )}
        </span>
        <h2 id="action-popup-title">{notice.title}</h2>
        <p id="action-popup-message">{notice.message}</p>
        <div className={styles.actions}>
          {isConfirm ? (
            <>
              <button
                type="button"
                className={styles.cancel}
                onClick={onClose}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.confirmButton}
                autoFocus
                onClick={() => {
                  const action = notice.onConfirm;
                  onClose();
                  action?.();
                }}
              >
                {notice.confirmLabel || "Ya, lanjutkan"}
              </button>
            </>
          ) : (
            <button
              type="button"
              className={styles.confirmButton}
              autoFocus
              onClick={onClose}
            >
              Mengerti
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
