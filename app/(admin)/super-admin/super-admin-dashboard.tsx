"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { AdminRecord, AdminRole, AdminSessionRow } from "@/lib/admin-auth";
import { ADMIN_SESSION_DAYS } from "@/lib/admin-auth-constants";
import type { ActionPopupNotice } from "../action-popup";
import styles from "./super-admin-dashboard.module.css";
import { useSiteReady } from "../../use-site-ready";

type ActiveTab = "tracking" | "users";
type SessionFilter = "all" | "active" | "ended";

type UserModalState =
  | { mode: "closed" }
  | { mode: "create" }
  | { mode: "edit"; user: AdminRecord };

function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function summarizeDevice(userAgent: string | null): string {
  if (!userAgent) return "Perangkat tidak diketahui";
  const browser = userAgent.includes("Edg/")
    ? "Edge"
    : userAgent.includes("Chrome/")
    ? "Chrome"
    : userAgent.includes("Firefox/")
    ? "Firefox"
    : userAgent.includes("Safari/")
    ? "Safari"
    : "Browser";

  const os = userAgent.includes("Windows")
    ? "Windows"
    : userAgent.includes("Android")
    ? "Android"
    : userAgent.includes("iPhone") || userAgent.includes("iPad")
    ? "iOS"
    : userAgent.includes("Mac OS")
    ? "macOS"
    : userAgent.includes("Linux")
    ? "Linux"
    : "Lainnya";

  return `${browser} · ${os}`;
}

function getSessionStatus(
  row: AdminSessionRow,
  nowMs: number | null
): "active" | "logged_out" | "expired" {
  if (row.logout_at !== null) return "logged_out";
  const expiresMs = new Date(row.expires_at).getTime();
  if (
    !row.is_active ||
    !Number.isFinite(expiresMs) ||
    (nowMs !== null && expiresMs <= nowMs)
  ) {
    return "expired";
  }
  return "active";
}

function getInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "A";
}

export default function SuperAdminDashboard({
  currentUserEmail,
  currentSessionId,
  onSessionEnded,
  showPopup,
}: {
  currentUserEmail: string;
  currentSessionId: string;
  onSessionEnded: () => void;
  showPopup: (notice: ActionPopupNotice) => void;
}) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("tracking");
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [users, setUsers] = useState<AdminRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [endingSessionId, setEndingSessionId] = useState<string | null>(null);
  const [deletingEmail, setDeletingEmail] = useState<string | null>(null);

  const [modalState, setModalState] = useState<UserModalState>({ mode: "closed" });
  const [formNama, setFormNama] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRole, setFormRole] = useState<AdminRole>("admin");
  const [formPassword, setFormPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);
  useSiteReady(isLoading);

  const loadSessions = useCallback(async () => {
    const response = await fetch("/api/super-admin/sessions", {
      cache: "no-store",
    });
    if (response.status === 401) {
      onSessionEnded();
      return;
    }
    const result = (await response.json()) as {
      sessions?: AdminSessionRow[];
      error?: string;
    };
    if (!response.ok || !Array.isArray(result.sessions)) {
      throw new Error(result.error || "Gagal memuat data sesi login.");
    }
    setSessions(result.sessions);
    setNowMs(Date.now());
  }, [onSessionEnded]);

  const loadUsers = useCallback(async () => {
    const response = await fetch("/api/super-admin/users", {
      cache: "no-store",
    });
    if (response.status === 401) {
      onSessionEnded();
      return;
    }
    const result = (await response.json()) as {
      users?: AdminRecord[];
      error?: string;
    };
    if (!response.ok || !Array.isArray(result.users)) {
      throw new Error(result.error || "Gagal memuat daftar user.");
    }
    setUsers(result.users);
  }, [onSessionEnded]);

  const loadAll = useCallback(async (): Promise<boolean> => {
    setIsRefreshing(true);
    setErrorMessage("");

    try {
      await Promise.all([loadSessions(), loadUsers()]);
      return true;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memuat data.";
      setErrorMessage(message);
      showPopup({
        kind: "error",
        title: "Data belum diperbarui",
        message,
      });
      return false;
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [loadSessions, loadUsers, showPopup]);

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        await Promise.all([loadSessions(), loadUsers()]);
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat memuat data."
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [loadSessions, loadUsers]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadSessions().catch(() => {});
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [loadSessions]);

  const activeEmails = useMemo(() => {
    const set = new Set<string>();
    for (const row of sessions) {
      if (getSessionStatus(row, nowMs) === "active") {
        set.add(row.user_email.toLowerCase());
      }
    }
    return set;
  }, [nowMs, sessions]);

  const activeSessionsCount = useMemo(
    () => sessions.filter((row) => getSessionStatus(row, nowMs) === "active").length,
    [nowMs, sessions]
  );

  const superAdminCount = useMemo(
    () => users.filter((u) => u.role === "super-admin").length,
    [users]
  );
  const adminCount = useMemo(
    () => users.filter((u) => u.role === "admin").length,
    [users]
  );

  const filteredSessions = useMemo(() => {
    if (sessionFilter === "all") return sessions;
    return sessions.filter((row) => {
      const status = getSessionStatus(row, nowMs);
      return sessionFilter === "active" ? status === "active" : status !== "active";
    });
  }, [nowMs, sessionFilter, sessions]);

  const filteredUsers = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    if (!keyword) return users;
    return users.filter(
      (user) =>
        user.nama.toLowerCase().includes(keyword) ||
        user.email.toLowerCase().includes(keyword) ||
        user.role.toLowerCase().includes(keyword)
    );
  }, [searchQuery, users]);

  const openCreateModal = () => {
    setModalState({ mode: "create" });
    setFormNama("");
    setFormEmail("");
    setFormRole("admin");
    setFormPassword("");
    setShowPassword(false);
  };

  const openEditModal = (user: AdminRecord) => {
    setModalState({ mode: "edit", user });
    setFormNama(user.nama);
    setFormEmail(user.email);
    setFormRole(user.role);
    setFormPassword("");
    setShowPassword(false);
  };

  const closeModal = () => {
    if (isSavingUser) return;
    setModalState({ mode: "closed" });
    setFormPassword("");
  };

  useEffect(() => {
    if (modalState.mode === "closed") return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  const handleSaveUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (modalState.mode === "closed") return;

    setIsSavingUser(true);

    try {
      const isEdit = modalState.mode === "edit";
      const response = await fetch("/api/super-admin/users", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? {
                originalEmail: modalState.user.email,
                nama: formNama,
                email: formEmail,
                role: formRole,
                password: formPassword,
              }
            : {
                nama: formNama,
                email: formEmail,
                role: formRole,
                password: formPassword,
              }
        ),
      });

      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Gagal menyimpan data user.");
      }

      setModalState({ mode: "closed" });
      setFormPassword("");
      showPopup({
        kind: "success",
        title: isEdit ? "Data user diperbarui" : "User ditambahkan",
        message: isEdit
          ? `Data user ${formNama.trim()} berhasil diperbarui.`
          : `User ${formNama.trim()} berhasil ditambahkan.`,
      });
      await loadAll();
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Perubahan user gagal",
        message:
          error instanceof Error ? error.message : "Gagal menyimpan data user.",
      });
    } finally {
      setIsSavingUser(false);
    }
  };

  const deleteUser = async (user: AdminRecord) => {
    setDeletingEmail(user.email);
    setErrorMessage("");

    try {
      const response = await fetch("/api/super-admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email }),
      });

      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Gagal menghapus user.");
      }

      showPopup({
        kind: "success",
        title: "User dihapus",
        message: `User ${user.nama} dan sesi aktifnya berhasil dihapus.`,
      });
      await loadAll();
    } catch (error) {
      showPopup({
        kind: "error",
        title: "User belum dihapus",
        message:
          error instanceof Error ? error.message : "Gagal menghapus user.",
      });
    } finally {
      setDeletingEmail(null);
    }
  };

  const confirmDeleteUser = (user: AdminRecord) => {
    showPopup({
      kind: "confirm",
      title: "Hapus akun pengelola?",
      message: `Hapus akun "${user.nama}" (${user.email})? Sesi aktifnya juga akan dihentikan.`,
      confirmLabel: "Hapus akun",
      icon: "trash",
      onConfirm: () => void deleteUser(user),
    });
  };

  const terminateSession = async (session: AdminSessionRow) => {
    setEndingSessionId(session.id);
    setErrorMessage("");

    try {
      const response = await fetch("/api/super-admin/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      });

      if (response.status === 401) {
        onSessionEnded();
        return;
      }

      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Gagal mengakhiri sesi.");
      }

      showPopup({
        kind: "success",
        title: "Sesi diakhiri",
        message: `Sesi login ${session.user_nama} telah diakhiri.`,
      });
      await loadSessions();
    } catch (error) {
      showPopup({
        kind: "error",
        title: "Sesi belum diakhiri",
        message:
          error instanceof Error ? error.message : "Gagal mengakhiri sesi.",
      });
    } finally {
      setEndingSessionId(null);
    }
  };

  const confirmTerminateSession = (session: AdminSessionRow) => {
    showPopup({
      kind: "confirm",
      title: "Akhiri sesi login?",
      message: `Sesi login milik "${session.user_nama}" akan dihentikan.`,
      confirmLabel: "Akhiri sesi",
      onConfirm: () => void terminateSession(session),
    });
  };

  return (
    <div className={styles.dashboard}>
      <div className={styles.statsGrid}>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>Sedang Login</span>
          <strong className={styles.statValue}>{activeSessionsCount}</strong>
          <small>Sesi pengelola aktif saat ini</small>
        </article>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>Total Pengelola</span>
          <strong className={styles.statValue}>{users.length}</strong>
          <small>
            {superAdminCount} Super-admin · {adminCount} Admin
          </small>
        </article>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>Durasi Sesi</span>
          <strong className={styles.statValue}>{ADMIN_SESSION_DAYS} Hari</strong>
          <small>Auto logout otomatis setelah kedaluwarsa</small>
        </article>
      </div>

      {errorMessage && (
        <div className={styles.errorBanner} role="alert">
          <span>{errorMessage}</span>
          <button
            type="button"
            aria-label="Tutup pesan error"
            onClick={() => setErrorMessage("")}
          >
            ×
          </button>
        </div>
      )}

      <div className={styles.toolbar}>
        <div className={styles.tabs} role="tablist" aria-label="Menu Super Admin">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tracking"}
            className={activeTab === "tracking" ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab("tracking")}
          >
            Tracking Login
            <span className={styles.tabBadge}>{activeSessionsCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "users"}
            className={activeTab === "users" ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab("users")}
          >
            Kelola User
            <span className={styles.tabBadge}>{users.length}</span>
          </button>
        </div>

        <button
          type="button"
          className={styles.refreshButton}
          onClick={() =>
            void loadAll().then((succeeded) => {
              if (succeeded) {
                showPopup({
                  kind: "success",
                  title: "Data diperbarui",
                  message: "Data sesi dan akun sudah dimuat ulang.",
                });
              }
            })
          }
          disabled={isRefreshing || isLoading}
        >
          {isRefreshing ? "Memuat..." : "Muat ulang"}
        </button>
      </div>

      {activeTab === "tracking" ? (
        <section className={styles.panel} aria-label="Tracking sesi login">
          <div className={styles.panelHeader}>
            <div>
              <h2>Tracking Sesi Login</h2>
              <p>
                Memantau pengelola yang sedang aktif masuk maupun yang sudah
                logout (diperbarui otomatis tiap 15 detik).
              </p>
            </div>
            <div className={styles.filterGroup}>
              <button
                type="button"
                className={
                  sessionFilter === "all" ? styles.filterActive : styles.filterBtn
                }
                onClick={() => setSessionFilter("all")}
              >
                Semua ({sessions.length})
              </button>
              <button
                type="button"
                className={
                  sessionFilter === "active"
                    ? styles.filterActive
                    : styles.filterBtn
                }
                onClick={() => setSessionFilter("active")}
              >
                Sedang Login ({activeSessionsCount})
              </button>
              <button
                type="button"
                className={
                  sessionFilter === "ended"
                    ? styles.filterActive
                    : styles.filterBtn
                }
                onClick={() => setSessionFilter("ended")}
              >
                Riwayat ({sessions.length - activeSessionsCount})
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className={styles.emptyBox}>Memuat data sesi login...</div>
          ) : filteredSessions.length === 0 ? (
            <div className={styles.emptyBox}>
              Belum ada data sesi pada filter ini.
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Pengelola</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Masuk &amp; Perangkat</th>
                    <th>Batas / Logout</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSessions.map((row) => {
                    const status = getSessionStatus(row, nowMs);
                    const isCurrent = row.id === currentSessionId;
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className={styles.userCell}>
                            <span className={styles.cellAvatar} aria-hidden="true">
                              {getInitial(row.user_nama)}
                            </span>
                            <div>
                              <strong>
                                {row.user_nama}
                                {isCurrent && (
                                  <span className={styles.selfTag}>Sesi ini</span>
                                )}
                              </strong>
                              <small>{row.user_email}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className={
                              row.user_role === "super-admin"
                                ? styles.roleSuper
                                : styles.roleAdmin
                            }
                          >
                            {row.user_role === "super-admin"
                              ? "Super-admin"
                              : "Admin"}
                          </span>
                        </td>
                        <td>
                          {status === "active" ? (
                            <span className={styles.statusActive}>
                              <i aria-hidden="true" />
                              Sedang Login
                            </span>
                          ) : status === "logged_out" ? (
                            <span className={styles.statusOut}>Sudah Logout</span>
                          ) : (
                            <span className={styles.statusExpired}>
                              Kedaluwarsa
                            </span>
                          )}
                        </td>
                        <td>
                          <div className={styles.metaStack}>
                            <span>Masuk: {formatDateTime(row.login_at)}</span>
                            <small>
                              Aktif: {formatDateTime(row.last_seen_at)} ·{" "}
                              {summarizeDevice(row.user_agent)}
                            </small>
                          </div>
                        </td>
                        <td>
                          <div className={styles.metaStack}>
                            {status === "logged_out" ? (
                              <>
                                <span>Keluar: {formatDateTime(row.logout_at)}</span>
                                <small>
                                  Batas awal: {formatDateTime(row.expires_at)}
                                </small>
                              </>
                            ) : (
                              <>
                                <span>
                                  Batas: {formatDateTime(row.expires_at)}
                                </span>
                                <small>Auto logout 5 hari</small>
                              </>
                            )}
                          </div>
                        </td>
                        <td>
                          {status === "active" && !isCurrent ? (
                            <button
                              type="button"
                              className={styles.dangerGhostBtn}
                              disabled={endingSessionId === row.id}
                              onClick={() => confirmTerminateSession(row)}
                            >
                              {endingSessionId === row.id
                                ? "Mengakhiri..."
                                : "Akhiri Sesi"}
                            </button>
                          ) : (
                            <span className={styles.mutedDash}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className={styles.panel} aria-label="Kelola user pengelola">
          <div className={styles.panelHeader}>
            <div>
              <h2>Kelola User Pengelola</h2>
              <p>
                Tambah, ubah, atau hapus akun Admin dan Super-admin pada tabel{" "}
                <code>public.user</code>.
              </p>
            </div>
            <div className={styles.userActionsBar}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Cari nama, email, atau role..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                aria-label="Cari user pengelola"
              />
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={openCreateModal}
              >
                + Tambah User
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className={styles.emptyBox}>Memuat daftar user...</div>
          ) : filteredUsers.length === 0 ? (
            <div className={styles.emptyBox}>
              Tidak ada user yang cocok dengan pencarian.
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Pengelola</th>
                    <th>Role</th>
                    <th>Status Login</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => {
                    const isSelf =
                      user.email.toLowerCase() === currentUserEmail.toLowerCase();
                    const isOnline = activeEmails.has(user.email.toLowerCase());
                    return (
                      <tr key={user.email}>
                        <td>
                          <div className={styles.userCell}>
                            <span className={styles.cellAvatar} aria-hidden="true">
                              {getInitial(user.nama)}
                            </span>
                            <div>
                              <strong>
                                {user.nama}
                                {isSelf && (
                                  <span className={styles.selfTag}>Akun Anda</span>
                                )}
                              </strong>
                              <small>{user.email}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className={
                              user.role === "super-admin"
                                ? styles.roleSuper
                                : styles.roleAdmin
                            }
                          >
                            {user.role === "super-admin"
                              ? "Super-admin"
                              : "Admin"}
                          </span>
                        </td>
                        <td>
                          {isOnline ? (
                            <span className={styles.statusActive}>
                              <i aria-hidden="true" />
                              Sedang Login
                            </span>
                          ) : (
                            <span className={styles.statusOut}>Offline</span>
                          )}
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => openEditModal(user)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className={styles.dangerGhostBtn}
                              disabled={isSelf || deletingEmail === user.email}
                              title={
                                isSelf
                                  ? "Akun yang sedang dipakai tidak dapat dihapus"
                                  : `Hapus ${user.nama}`
                              }
                              onClick={() => confirmDeleteUser(user)}
                            >
                              {deletingEmail === user.email
                                ? "Menghapus..."
                                : "Hapus"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {modalState.mode !== "closed" && (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
          >
            <div className={styles.modalHead}>
              <div>
                <span className={styles.modalEyebrow}>KELOLA USER</span>
                <h3 id="user-modal-title">
                  {modalState.mode === "create"
                    ? "Tambah User Baru"
                    : `Edit User · ${modalState.user.nama}`}
                </h3>
              </div>
              <button
                type="button"
                className={styles.modalClose}
                aria-label="Tutup form user"
                onClick={closeModal}
              >
                ×
              </button>
            </div>

            <form className={styles.modalForm} onSubmit={handleSaveUser}>
              <label htmlFor="user-form-nama">Nama lengkap / username</label>
              <input
                id="user-form-nama"
                type="text"
                maxLength={120}
                value={formNama}
                onChange={(event) => setFormNama(event.target.value)}
                placeholder="Contoh: Admin 1"
                required
              />

              <label htmlFor="user-form-email">Email terdaftar (untuk OTP)</label>
              <input
                id="user-form-email"
                type="email"
                maxLength={254}
                value={formEmail}
                onChange={(event) => setFormEmail(event.target.value)}
                placeholder="nama@domain.com"
                required
              />

              <label htmlFor="user-form-role">Role akses</label>
              <select
                id="user-form-role"
                value={formRole}
                onChange={(event) => setFormRole(event.target.value as AdminRole)}
                disabled={
                  modalState.mode === "edit" &&
                  modalState.user.email.toLowerCase() ===
                    currentUserEmail.toLowerCase()
                }
              >
                <option value="admin">Admin</option>
                <option value="super-admin">Super-admin</option>
              </select>

              <label htmlFor="user-form-password">
                {modalState.mode === "create"
                  ? "Password"
                  : "Password baru (opsional)"}
              </label>
              <div className={styles.passwordWrap}>
                <input
                  id="user-form-password"
                  type={showPassword ? "text" : "password"}
                  maxLength={256}
                  value={formPassword}
                  onChange={(event) => setFormPassword(event.target.value)}
                  placeholder={
                    modalState.mode === "create"
                      ? "Minimal 4 karakter"
                      : "Kosongkan jika tidak diubah"
                  }
                  required={modalState.mode === "create"}
                />
                <button
                  type="button"
                  className={styles.togglePassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? "Sembunyikan" : "Lihat"}
                </button>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={closeModal}
                  disabled={isSavingUser}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={isSavingUser}
                >
                  {isSavingUser
                    ? "Menyimpan..."
                    : modalState.mode === "create"
                    ? "Tambah User"
                    : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
