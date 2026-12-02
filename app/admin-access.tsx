"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { ADMIN_OTP_LENGTH } from "@/lib/admin-auth-constants";
import styles from "./admin-access.module.css";

type LoginStep = "checking" | "identity" | "code" | "session";
type AdminRole = "admin" | "super-admin";

export default function AdminAccess() {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<LoginStep>("identity");
  const [nama, setNama] = useState("");
  const [password, setPassword] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>(() =>
    Array(ADMIN_OTP_LENGTH).fill("")
  );
  const [secondsLeft, setSecondsLeft] = useState(180);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [sessionDestination, setSessionDestination] = useState<
    "/admin" | "/super-admin" | null
  >(null);
  const [sessionRole, setSessionRole] = useState<AdminRole | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const codeInputs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (pathname === "/admin" || pathname === "/super-admin") return;

    let progress = 0;
    let lastKeyAt = 0;
    let active = true;
    let shortcutBusy = false;
    let mobileTapCount = 0;
    let mobileFirstTapAt = 0;

    const openShortcut = async () => {
      if (shortcutBusy) return;
      shortcutBusy = true;
      setIsOpen(true);
      setStep("checking");
      setMessage("");

      try {
        const response = await fetch("/api/admin-auth/session", {
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(`Session check failed with HTTP ${response.status}.`);
        }

        const result = (await response.json()) as {
          authenticated?: unknown;
          role?: unknown;
          redirectTo?: unknown;
        };
        if (typeof result.authenticated !== "boolean") {
          throw new Error("Session check returned an invalid response.");
        }

        if (result.authenticated) {
          if (result.role !== "admin" && result.role !== "super-admin") {
            throw new Error("Active session returned an invalid role.");
          }
          const expectedDestination: "/admin" | "/super-admin" =
            result.role === "super-admin" ? "/super-admin" : "/admin";
          if (result.redirectTo !== expectedDestination) {
            throw new Error("Active session returned an invalid destination.");
          }
          if (!active) return;
          setSessionRole(result.role);
          setSessionDestination(expectedDestination);
          setStep("session");
          return;
        }

        if (!active) return;
        setSessionRole(null);
        setSessionDestination(null);
        setStep("identity");
      } catch (error) {
        console.error("Could not check session before opening login.", error);
        if (active) {
          setMessage("Sesi belum dapat diperiksa. Coba ulangi shortcut login.");
          setStep("checking");
        }
      } finally {
        shortcutBusy = false;
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest("input, textarea, select"))
      ) {
        progress = 0;
        return;
      }

      if (event.ctrlKey || event.altKey || event.metaKey) {
        progress = 0;
        return;
      }

      const now = Date.now();
      if (now - lastKeyAt > 3000) progress = 0;
      lastKeyAt = now;

      const key = event.key.toLowerCase();
      const expected = ["a", "d", "m"];
      if (key === expected[progress]) {
        progress += 1;
      } else {
        progress = key === "a" ? 1 : 0;
      }

      if (progress === expected.length) {
        event.preventDefault();
        progress = 0;
        void openShortcut();
      }
    };

    const handleMobileShortcut = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      if (
        !(event.target instanceof Element) ||
        !event.target.closest("[data-admin-login-trigger]")
      ) {
        mobileTapCount = 0;
        mobileFirstTapAt = 0;
        return;
      }

      const now = Date.now();
      if (now - mobileFirstTapAt > 2500) {
        mobileTapCount = 0;
        mobileFirstTapAt = now;
      }

      mobileTapCount += 1;
      if (mobileTapCount === 5) {
        event.preventDefault();
        mobileTapCount = 0;
        mobileFirstTapAt = 0;
        void openShortcut();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handleMobileShortcut, true);
    return () => {
      active = false;
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handleMobileShortcut, true);
    };
  }, [pathname]);

  useEffect(() => {
    if (!isOpen || pathname === "/admin" || pathname === "/super-admin") return;
    if (step === "identity") nameInput.current?.focus();
    else if (step === "code") codeInputs.current[0]?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, pathname, step]);

  useEffect(() => {
    if (step !== "code" || expiresAt === null) return;
    const updateRemaining = () => {
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, isOpen, step]);

  const requestCode = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setIsSubmitting(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin-auth/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama, password }),
      });
      const result = (await response.json()) as {
        message?: string;
        error?: string;
        expiresAt?: number;
        serverNow?: number;
      };
      if (!response.ok) throw new Error(result.error || "Kode belum dapat dikirim.");
      if (
        typeof result.expiresAt !== "number" ||
        typeof result.serverNow !== "number"
      ) {
        throw new Error("Respons pengiriman kode tidak valid. Coba kembali.");
      }

      setStep("code");
      setOtpDigits(Array(ADMIN_OTP_LENGTH).fill(""));
      const remainingMs = Math.max(0, result.expiresAt - result.serverNow);
      const clientExpiresAt = Date.now() + remainingMs;
      setExpiresAt(clientExpiresAt);
      setSecondsLeft(Math.ceil(remainingMs / 1000));
      setMessage(result.message || "Kode dikirim ke email terdaftar.");
      window.requestAnimationFrame(() => codeInputs.current[0]?.focus());
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan. Silakan coba kembali."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const kode = otpDigits.join("");
    if (kode.length !== ADMIN_OTP_LENGTH) return;

    setIsSubmitting(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin-auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kode }),
      });
      const result = (await response.json()) as {
        redirectTo?: string;
        error?: string;
      };
      if (response.status === 409) {
        setStep("identity");
        setOtpDigits(Array(ADMIN_OTP_LENGTH).fill(""));
        setExpiresAt(null);
        throw new Error(result.error || "Batas perangkat aktif telah tercapai.");
      }
      if (!response.ok || !result.redirectTo) {
        throw new Error(result.error || "Kode verifikasi belum dapat digunakan.");
      }

      setIsOpen(false);
      setStep("identity");
      setNama("");
      setPassword("");
      setOtpDigits(Array(ADMIN_OTP_LENGTH).fill(""));
      setExpiresAt(null);
      setMessage("");
      router.push(result.redirectTo);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan. Silakan coba kembali."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillOtpFrom = (startIndex: number, rawDigits: string) => {
    const clean = rawDigits.replace(/\D/g, "");
    if (!clean) return;

    const origin = clean.length >= ADMIN_OTP_LENGTH ? 0 : startIndex;
    const next = [...otpDigits];
    let lastFilled = origin;

    for (let offset = 0; offset < clean.length; offset += 1) {
      const targetIndex = origin + offset;
      if (targetIndex >= ADMIN_OTP_LENGTH) break;
      next[targetIndex] = clean[offset];
      lastFilled = targetIndex;
    }

    setOtpDigits(next);
    const nextFocus = Math.min(lastFilled + 1, ADMIN_OTP_LENGTH - 1);
    codeInputs.current[nextFocus]?.focus();
  };

  const handleDigitChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    if (clean.length > 1) {
      fillOtpFrom(index, clean);
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < ADMIN_OTP_LENGTH - 1) {
      codeInputs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === "Backspace") {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = "";
        setOtpDigits(next);
        event.preventDefault();
        return;
      }
      if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = "";
        setOtpDigits(next);
        codeInputs.current[index - 1]?.focus();
        event.preventDefault();
      }
      return;
    }

    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      codeInputs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < ADMIN_OTP_LENGTH - 1) {
      event.preventDefault();
      codeInputs.current[index + 1]?.focus();
    }
  };

  if (!isOpen || pathname === "/admin" || pathname === "/super-admin") {
    return null;
  }

  const close = () => {
    setIsOpen(false);
    setPassword("");
    setMessage("");
    if (expiresAt !== null && expiresAt <= Date.now()) {
      setStep("identity");
      setOtpDigits(Array(ADMIN_OTP_LENGTH).fill(""));
      setExpiresAt(null);
    }
  };

  const continueToAdminPage = () => {
    if (!sessionDestination) return;
    setIsOpen(false);
    router.push(sessionDestination);
  };

  const logoutFromShortcut = async () => {
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin-auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Sesi belum dapat diakhiri. Silakan coba kembali.");
      }
      setSessionDestination(null);
      setSessionRole(null);
      setStep("identity");
      setMessage("Anda telah logout. Silakan masuk kembali jika diperlukan.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Logout gagal. Coba kembali."
      );
    } finally {
      setIsSubmitting(false);
    }
  };
  const isCodeComplete = otpDigits.every((digit) => /^\d$/.test(digit));
  const minutes = Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (secondsLeft % 60).toString().padStart(2, "0");

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-login-title"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), select:not(:disabled)'
          );
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <button
          className={styles.close}
          type="button"
          aria-label="Tutup login"
          onClick={close}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>

        <div className={styles.visual}>
          <div className={styles.orbit}>
            <span />
            <span />
            <span />
            <div className={styles.emblem}>
              <svg viewBox="0 0 32 32" aria-hidden="true">
                <path d="M16 3 27 7v8c0 7-4.7 12-11 14C9.7 27 5 22 5 15V7l11-4Z" />
                <path d="m11 16 3.2 3.2L21 12" />
              </svg>
            </div>
          </div>
        </div>

        <div className={styles.content}>
          <span className={styles.kicker}>SANSIDAM JAYA · AREA TERBATAS</span>
          <h1 id="admin-login-title">
            {step === "checking"
              ? "Memeriksa sesi"
              : step === "session"
                ? "Sesi pengelola aktif"
                : step === "identity"
                  ? "Akses pengelola"
                  : "Verifikasi email"}
          </h1>
          <p className={styles.description}>
            {step === "checking"
              ? "Sedang memastikan status login Anda."
              : step === "session"
                ? `Anda sudah masuk sebagai ${sessionRole === "super-admin" ? "Super-admin" : "Admin"}. Lanjutkan ke halaman Anda atau logout.`
                : step === "identity"
                  ? "Masuk hanya untuk personel yang terdaftar."
                  : `Masukkan kode ${ADMIN_OTP_LENGTH} digit yang dikirim ke email terdaftar. Kode berlaku selama 3 menit.`}
          </p>

          {step === "checking" ? (
            <div className={styles.sessionActions} role="status" aria-live="polite">
              <span className={styles.sessionSpinner} aria-hidden="true" />
              {message && <p className={styles.message}>{message}</p>}
            </div>
          ) : step === "session" ? (
            <div className={styles.sessionActions}>
              {message && (
                <p className={styles.message} role="status" aria-live="polite">
                  {message}
                </p>
              )}
              <button
                className={styles.submit}
                type="button"
                disabled={isSubmitting || !sessionDestination}
                onClick={continueToAdminPage}
              >
                Lanjut ke halaman {sessionRole === "super-admin" ? "Super-admin" : "Admin"}
                <span className={styles.arrowIcon} aria-hidden="true" />
              </button>
              <button
                className={`${styles.textButton} ${styles.logoutAction}`}
                type="button"
                disabled={isSubmitting}
                onClick={() => void logoutFromShortcut()}
              >
                <Image
                  src="/images/logout.png"
                  alt=""
                  width={18}
                  height={18}
                  className={styles.logoutIcon}
                />
                <span>{isSubmitting ? "Logout..." : "Logout"}</span>
              </button>
            </div>
          ) : step === "identity" ? (
            <form className={styles.form} onSubmit={requestCode}>
              <label htmlFor="admin-name">Nama terdaftar</label>
              <input
                ref={nameInput}
                id="admin-name"
                name="nama"
                autoComplete="name"
                maxLength={120}
                value={nama}
                onChange={(event) => setNama(event.target.value)}
                placeholder="Masukkan nama"
                required
              />

              <label htmlFor="admin-password">Password</label>
              <input
                id="admin-password"
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={256}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Masukkan password"
                required
              />

              <button
                className={styles.submit}
                type="submit"
                disabled={
                  isSubmitting ||
                  nama.trim().length < 2 ||
                  password.length < 1
                }
              >
                {isSubmitting ? "Memeriksa..." : "Cek akses"}
                {!isSubmitting && (
                  <span className={styles.arrowIcon} aria-hidden="true" />
                )}
              </button>
            </form>
          ) : (
            <form className={styles.form} onSubmit={verifyCode}>
              <label htmlFor="admin-code-0">Kode verifikasi</label>
              <div className={styles.otpGrid} role="group" aria-label={`Kode verifikasi ${ADMIN_OTP_LENGTH} digit`}>
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      codeInputs.current[index] = element;
                    }}
                    id={index === 0 ? "admin-code-0" : undefined}
                    className={styles.otpDigit}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    pattern="[0-9]"
                    maxLength={ADMIN_OTP_LENGTH}
                    value={digit}
                    aria-label={`Digit ${index + 1} dari ${ADMIN_OTP_LENGTH}`}
                    onFocus={(event) => event.currentTarget.select()}
                    onPaste={(event) => {
                      event.preventDefault();
                      fillOtpFrom(
                        index,
                        event.clipboardData.getData("text")
                      );
                    }}
                    onChange={(event) =>
                      handleDigitChange(index, event.target.value)
                    }
                    onKeyDown={(event) => handleDigitKeyDown(index, event)}
                    required
                  />
                ))}
              </div>
              <div className={styles.codeMeta}>
                <span>Kode kedaluwarsa dalam</span>
                <strong className={secondsLeft === 0 ? styles.expired : ""}>
                  {secondsLeft === 0 ? "00:00" : `${minutes}:${seconds}`}
                </strong>
              </div>
              <button
                className={styles.submit}
                type="submit"
                disabled={
                  isSubmitting || !isCodeComplete || secondsLeft === 0
                }
              >
                {isSubmitting ? "Memverifikasi..." : "Verifikasi & masuk"}
                {!isSubmitting && (
                  <span className={styles.arrowIcon} aria-hidden="true" />
                )}
              </button>
              <button
                className={styles.textButton}
                type="button"
                disabled={isSubmitting}
                onClick={() => void requestCode()}
              >
                Kirim ulang kode
              </button>
              <button
                className={styles.backButton}
                type="button"
                onClick={() => {
                  setStep("identity");
                  setMessage("");
                  setOtpDigits(Array(ADMIN_OTP_LENGTH).fill(""));
                  setExpiresAt(null);
                }}
              >
                <span
                  className={`${styles.arrowIcon} ${styles.arrowLeft}`}
                  aria-hidden="true"
                />
                <span>Ganti nama atau password</span>
              </button>
            </form>
          )}

          {message && (
            <p className={styles.message} role="status" aria-live="polite">
              {message}
            </p>
          )}

          <p className={styles.securityNote}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 2.5 16 5v4.3c0 3.7-2.5 6.4-6 8.2-3.5-1.8-6-4.5-6-8.2V5l6-2.5Z" />
              <path d="m7.5 9.8 1.7 1.7 3.5-3.7" />
            </svg>
            Koneksi aman · Jangan bagikan kode verifikasi
          </p>
        </div>
      </section>
    </div>
  );
}
