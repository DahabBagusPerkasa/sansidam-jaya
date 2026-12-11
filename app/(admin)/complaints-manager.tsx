"use client";

import { useCallback, useEffect, useState } from "react";
import type { ComplaintRecord } from "@/lib/complaint-types";
import type { ActionPopupNotice } from "./action-popup";
import styles from "./complaints-manager.module.css";
import { useSiteReady } from "../use-site-ready";

type ComplaintFilter = "all" | "unread" | "read";

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export default function ComplaintsManager({
  showPopup,
  onSessionEnded,
}: {
  showPopup: (notice: ActionPopupNotice) => void;
  onSessionEnded: () => void;
}) {
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [filter, setFilter] = useState<ComplaintFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  useSiteReady(isLoading);

  const loadComplaints = useCallback(async () => {
    setLoadError("");
    try {
      const response = await fetch("/api/complaints", { cache: "no-store" });
      if (response.status === 401) {
        onSessionEnded();
        return false;
      }

      const result = await readJson<{
        complaints?: ComplaintRecord[];
        error?: string;
      }>(response);
      if (!response.ok || !Array.isArray(result.complaints)) {
        throw new Error(result.error || "Gagal memuat daftar pengaduan.");
      }

      setComplaints(result.complaints);
      return true;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Pengaduan belum dapat dimuat.";
      setLoadError(message);
      showPopup({
        kind: "error",
        title: "Pengaduan belum dimuat",
        message,
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [onSessionEnded, showPopup]);

  useEffect(() => {
    void Promise.resolve().then(loadComplaints);
  }, [loadComplaints]);

  const refreshComplaints = async () => {
    setIsRefreshing(true);
    try {
      if (await loadComplaints()) {
        showPopup({
          kind: "success",
          title: "Data diperbarui",
          message: "Daftar pengaduan sudah dimuat ulang.",
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const updateTask = async (complaint: ComplaintRecord) => {
    const task = !complaint.task;
    setUpdatingId(complaint.id);

    try {
      const response = await fetch(`/api/complaints/${complaint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task }),
      });
      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = await readJson<{
        complaint?: ComplaintRecord;
        error?: string;
      }>(response);
      if (!response.ok || !result.complaint) {
        throw new Error(
          result.error || "Status pengaduan belum dapat diperbarui."
        );
      }

      setComplaints((current) =>
        current.map((item) =>
          item.id === result.complaint?.id ? result.complaint : item
        )
      );
      showPopup({
        kind: "success",
        title: task ? "Pengaduan ditandai sudah dibaca" : "Pengaduan dikembalikan",
        message: task
          ? `Pengaduan #${complaint.id} sudah ditandai sebagai dibaca.`
          : `Pengaduan #${complaint.id} kembali ke daftar belum dibaca.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Status belum diperbarui",
        message:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memperbarui pengaduan.",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const deleteComplaint = async (complaint: ComplaintRecord) => {
    setDeletingId(complaint.id);

    try {
      const response = await fetch(`/api/complaints/${complaint.id}`, {
        method: "DELETE",
      });
      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = await readJson<{ deleted?: boolean; error?: string }>(
        response
      );
      if (!response.ok || !result.deleted) {
        throw new Error(result.error || "Pengaduan belum dapat dihapus.");
      }

      setComplaints((current) =>
        current.filter((item) => item.id !== complaint.id)
      );
      showPopup({
        kind: "success",
        title: "Pengaduan dihapus",
        message: `Pengaduan #${complaint.id} berhasil dihapus.`,
      });
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Pengaduan belum dihapus",
        message:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat menghapus pengaduan.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const confirmDelete = (complaint: ComplaintRecord) => {
    showPopup({
      kind: "confirm",
      title: "Hapus pengaduan ini?",
      message: `Pengaduan #${complaint.id} akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Hapus pengaduan",
      icon: "trash",
      onConfirm: () => void deleteComplaint(complaint),
    });
  };

  const unreadCount = complaints.filter((item) => !item.task).length;
  const readCount = complaints.length - unreadCount;
  const filteredComplaints = complaints.filter((item) => {
    if (filter === "unread") return !item.task;
    if (filter === "read") return item.task;
    return true;
  });

  return (
    <section className={styles.manager} aria-labelledby="complaints-title">
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>MASUKAN PENGUNJUNG</span>
          <h2 id="complaints-title">Pengaduan Layanan</h2>
          <p>
            Tinjau laporan kendala dan tandai laporan setelah selesai dibaca.
          </p>
        </div>
        <button
          type="button"
          className={styles.refreshButton}
          onClick={() => void refreshComplaints()}
          disabled={isLoading || isRefreshing}
        >
          {isRefreshing ? "Memuat..." : "Muat ulang"}
        </button>
      </header>

      <div className={styles.summary} aria-label="Ringkasan pengaduan">
        <div>
          <span>Total pengaduan</span>
          <strong>{complaints.length}</strong>
        </div>
        <div>
          <span>Belum dibaca</span>
          <strong>{unreadCount}</strong>
        </div>
        <div>
          <span>Sudah dibaca</span>
          <strong>{readCount}</strong>
        </div>
      </div>

      <nav className={styles.filters} aria-label="Filter pengaduan">
        {(
          [
            ["all", "Semua"],
            ["unread", "Belum dibaca"],
            ["read", "Sudah dibaca"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={filter === value ? styles.activeFilter : ""}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </nav>

      {loadError && (
        <div className={styles.loadError} role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={() => void refreshComplaints()}>
            Coba lagi
          </button>
        </div>
      )}

      <div className={styles.list} aria-busy={isLoading || isRefreshing}>
        {filteredComplaints.map((complaint) => (
          <article
            key={complaint.id}
            className={`${styles.card} ${
              complaint.task ? styles.readCard : styles.unreadCard
            }`}
          >
            <header className={styles.cardHeader}>
              <div className={styles.cardMeta}>
                <span
                  className={`${styles.status} ${
                    complaint.task ? styles.readStatus : styles.unreadStatus
                  }`}
                >
                  {complaint.task ? "Sudah dibaca" : "Belum dibaca"}
                </span>
                <span className={styles.complaintId}>Laporan #{complaint.id}</span>
              </div>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={
                    complaint.task
                      ? styles.markUnreadButton
                      : styles.markReadButton
                  }
                  onClick={() => void updateTask(complaint)}
                  disabled={
                    updatingId === complaint.id || deletingId === complaint.id
                  }
                >
                  {updatingId === complaint.id
                    ? "Menyimpan..."
                    : complaint.task
                      ? "Tandai belum dibaca"
                      : "Tandai sudah dibaca"}
                </button>
                <button
                  type="button"
                  className={styles.deleteButton}
                  onClick={() => confirmDelete(complaint)}
                  disabled={
                    deletingId === complaint.id || updatingId === complaint.id
                  }
                  aria-label={`Hapus pengaduan #${complaint.id}`}
                >
                  {deletingId === complaint.id ? "Menghapus..." : "Hapus"}
                </button>
              </div>
            </header>
            <p className={styles.report}>{complaint.laporan}</p>
          </article>
        ))}

        {isLoading && (
          <p className={styles.emptyState} role="status">
            Memuat pengaduan...
          </p>
        )}
        {!isLoading && !loadError && complaints.length === 0 && (
          <p className={styles.emptyState}>
            Belum ada pengaduan yang masuk.
          </p>
        )}
        {!isLoading &&
          !loadError &&
          complaints.length > 0 &&
          filteredComplaints.length === 0 && (
            <p className={styles.emptyState}>
              Tidak ada pengaduan dalam kategori ini.
            </p>
          )}
      </div>
    </section>
  );
}
