"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./workspace.module.css";
import type { AdminRecord } from "@/lib/admin-auth";
import { ADMIN_SESSION_DAYS } from "@/lib/admin-auth-constants";
import ActionPopup, {
  type ActionPopupNotice,
} from "./action-popup";
import NewsManager from "./news-manager";
import ComplaintsManager from "./complaints-manager";
import SuperAdminDashboard from "./super-admin/super-admin-dashboard";
import VisualContentManager from "./visual-content-manager";
import SocialMediaManager from "./social-media-manager";

type WorkspaceSession = {
  id: string;
  loginAt: string;
  lastSeenAt: string;
  expiresAt: string;
};

type WorkspaceSection =
  | "access"
  | "complaints"
  | "news"
  | "gallery"
  | "hero"
  | "social";

function formatDateTime(iso: string): string {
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

export default function AdminWorkspace({
  admin,
  session,
}: {
  admin: AdminRecord;
  session: WorkspaceSession;
}) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [actionPopup, setActionPopup] = useState<ActionPopupNotice | null>(null);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(
    admin.role === "super-admin" ? "access" : "news"
  );
  const autoLogoutStarted = useRef(false);
  const roleLabel = admin.role === "super-admin" ? "Super-admin" : "Admin";
  const profileInitial = admin.nama.trim().charAt(0).toUpperCase() || "A";
  const showPopup = useCallback(
    (notice: ActionPopupNotice) => setActionPopup(notice),
    []
  );
  const sections: { id: WorkspaceSection; label: string }[] = [
    ...(admin.role === "super-admin"
      ? [{ id: "access" as const, label: "Akses & riwayat" }]
      : []),
    { id: "complaints", label: "Pengaduan" },
    { id: "news", label: "Berita" },
    { id: "gallery", label: "Galeri" },
    { id: "hero", label: "Hero" },
    { id: "social", label: "Media sosial" },
  ];

  const selectSection = (section: WorkspaceSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const performLogout = useCallback(
    async (silent = false) => {
      setIsLoggingOut(true);
      try {
        const response = await fetch("/api/admin-auth/logout", {
          method: "POST",
        });
        if (!response.ok && !silent) {
          throw new Error("Sesi belum dapat diakhiri.");
        }
        router.replace("/");
        router.refresh();
      } catch {
        setIsLoggingOut(false);
        if (!silent) {
          showPopup({
            kind: "error",
            title: "Logout gagal",
            message: "Tidak dapat mengakhiri sesi. Silakan coba kembali.",
          });
        }
      }
    },
    [router, showPopup]
  );

  useEffect(() => {
    const expiresAtMs = new Date(session.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs)) return;

    const triggerAutoLogoutIfExpired = () => {
      if (autoLogoutStarted.current) return;
      if (Date.now() >= expiresAtMs) {
        autoLogoutStarted.current = true;
        void performLogout(true);
      }
    };

    const remainingMs = Math.max(0, expiresAtMs - Date.now());
    const timeoutId = window.setTimeout(
      triggerAutoLogoutIfExpired,
      Math.min(remainingMs, 2_147_483_647)
    );
    const intervalId = window.setInterval(triggerAutoLogoutIfExpired, 60_000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        triggerAutoLogoutIfExpired();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    triggerAutoLogoutIfExpired();

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [performLogout, session.expiresAt]);

  return (
    <main className={styles.page}>
      <div className={styles.stickyHeader}>
        <header className={styles.header}>
          <Link className={styles.brand} href="/" aria-label="Kembali ke beranda">
            <Image
              src="/images/logo 1.png"
              alt=""
              width={44}
              height={44}
              className={styles.brandLogo}
            />
            <span>
              <strong>SANSIDAM JAYA</strong>
              <small>AREA PENGELOLA</small>
            </span>
          </Link>

          <div className={styles.actions}>
            <div className={styles.profile} title={`${admin.nama} (${roleLabel})`}>
              <span className={styles.avatar} aria-hidden="true">
                {profileInitial}
              </span>
              <span className={styles.profileMeta}>
                <strong>{admin.nama}</strong>
                <small>{roleLabel}</small>
              </span>
            </div>

            <button
              className={styles.logoutButton}
              type="button"
              onClick={() => void performLogout(false)}
              disabled={isLoggingOut}
            >
              <Image
                src="/images/logout.png"
                alt=""
                width={18}
                height={18}
                className={styles.logoutIcon}
              />
              <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          </div>
        </header>

        <nav className={styles.sectionNav} aria-label="Bagian area pengelola">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className={
                activeSection === section.id ? styles.activeSectionLink : ""
              }
              aria-pressed={activeSection === section.id}
              onClick={() => selectSection(section.id)}
            >
              {section.label}
            </button>
          ))}
        </nav>
      </div>

      <section className={styles.content}>
        <div className={styles.heroBar}>
          <div>
            <span className={styles.eyebrow}>
              RUANG KERJA · {roleLabel.toUpperCase()}
            </span>
            <h1>Selamat datang, {admin.nama}</h1>
            <p>
              {admin.role === "super-admin"
                ? "Pantau aktivitas sesi login pengelola dan kelola akun Admin maupun Super-admin."
                : "Area ini siap digunakan untuk pengelolaan konten."}
            </p>
          </div>
          <div className={styles.sessionMeta}>
            <span>Batas sesi ({ADMIN_SESSION_DAYS} hari)</span>
            <strong>{formatDateTime(session.expiresAt)}</strong>
          </div>
        </div>

        {activeSection === "access" && admin.role === "super-admin" ? (
          <SuperAdminDashboard
            currentUserEmail={admin.email}
            currentSessionId={session.id}
            onSessionEnded={() => void performLogout(true)}
            showPopup={showPopup}
          />
        ) : null}
        {activeSection === "news" ? (
          <NewsManager
            showPopup={showPopup}
            onSessionEnded={() => void performLogout(true)}
          />
        ) : null}
        {activeSection === "complaints" ? (
          <ComplaintsManager
            showPopup={showPopup}
            onSessionEnded={() => void performLogout(true)}
          />
        ) : null}
        {activeSection === "gallery" || activeSection === "hero" ? (
          <VisualContentManager
            collection={activeSection === "gallery" ? "galeri" : "hero"}
            showPopup={showPopup}
            onSessionEnded={() => void performLogout(true)}
          />
        ) : null}
        {activeSection === "social" ? (
          <SocialMediaManager
            showPopup={showPopup}
            onSessionEnded={() => void performLogout(true)}
          />
        ) : null}
      </section>
      <ActionPopup
        notice={actionPopup}
        onClose={() => setActionPopup(null)}
      />
    </main>
  );
}
