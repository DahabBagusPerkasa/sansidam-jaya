"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./workspace.module.css";
import type { AdminRole } from "@/lib/admin-auth";

export default function AdminWorkspace({ role }: { role: AdminRole }) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const roleLabel = role === "super-admin" ? "Super-admin" : "Admin";

  const logout = async () => {
    setIsLoggingOut(true);
    try {
      const response = await fetch("/api/admin-auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Sesi belum dapat diakhiri.");
      router.push("/");
    } catch {
      setIsLoggingOut(false);
      window.alert("Tidak dapat mengakhiri sesi. Silakan coba kembali.");
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Kembali ke beranda">
          <span className={styles.mark} aria-hidden="true">S</span>
          <span>
            <strong>SANSIDAM JAYA</strong>
            <small>AREA PENGELOLA</small>
          </span>
        </Link>
        <div className={styles.actions}>
          <span className={styles.role}>{roleLabel}</span>
          <button type="button" onClick={logout} disabled={isLoggingOut}>
            {isLoggingOut ? "Keluar..." : "Keluar"}
          </button>
        </div>
      </header>
      <section className={styles.content}>
        <span className={styles.eyebrow}>RUANG KERJA · {roleLabel.toUpperCase()}</span>
        <h1>Selamat datang</h1>
        <p>Area ini siap digunakan untuk pengelolaan konten.</p>
        <div className={styles.emptyState}>
          <span className={styles.emptyIcon} aria-hidden="true">✦</span>
          <strong>Ruang kerja masih kosong</strong>
          <span>Fitur pengelolaan akan ditambahkan di sini.</span>
        </div>
      </section>
    </main>
  );
}
