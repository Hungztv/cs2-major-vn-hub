"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function subscribeStandalone(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getClientStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

function getServerStandalone(): boolean {
  return false;
}

export function PwaInstallButton() {
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getClientStandalone,
    getServerStandalone,
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const isInstalled = isStandalone || installedNow;

  useEffect(() => {
    if (typeof window === "undefined" || isInstalled) return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalledNow(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [isInstalled]);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowGuide(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledNow(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuide(true);
  };

  const guideModal =
    showGuide && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            onClick={() => setShowGuide(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm overflow-hidden rounded-2xl border border-border-subtle bg-bg-surface shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cs2-ct/15 text-cs2-ct">
                    <Smartphone className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2
                      id="pwa-install-title"
                      className="text-sm font-bold text-text-primary"
                    >
                      Thêm ra màn hình chính
                    </h2>
                    <p className="text-[11px] text-text-muted">
                      Mở lịch đấu nhanh như app (PWA)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Đóng hướng dẫn cài ứng dụng"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-bg-primary text-text-secondary hover:text-text-primary"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-text-secondary">
                <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-3">
                  <p className="font-bold text-text-primary">
                    Trên iPhone / iPad (Safari):
                  </p>
                  <p className="mt-1">
                    Bấm nút{" "}
                    <span className="inline-flex items-center gap-1 rounded bg-bg-elevated px-1.5 py-0.5 font-semibold text-text-primary">
                      <Share className="h-3 w-3" aria-hidden="true" />
                      Chia sẻ
                    </span>{" "}
                    ở thanh dưới cùng → chọn{" "}
                    <strong className="text-text-primary">
                      Thêm vào Màn hình chính
                    </strong>
                    .
                  </p>
                </div>

                <div className="rounded-xl border border-border-subtle bg-bg-primary/70 p-3">
                  <p className="font-bold text-text-primary">
                    Trên Android / Máy tính (Chrome / Edge):
                  </p>
                  <p className="mt-1">
                    Bấm biểu tượng{" "}
                    <strong className="text-text-primary">⋮ (Menu)</strong> góc
                    trên phải → chọn{" "}
                    <strong className="text-text-primary">
                      Cài đặt ứng dụng
                    </strong>{" "}
                    hoặc{" "}
                    <strong className="text-text-primary">
                      Thêm vào màn hình chính
                    </strong>
                    .
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary/70 px-2.5 text-xs font-medium text-text-secondary transition-colors hover:border-cs2-ct/50 hover:text-text-primary"
        title="Thêm CS2 Major VN Hub ra màn hình chính điện thoại"
      >
        <Smartphone className="h-3.5 w-3.5 text-cs2-ct" aria-hidden="true" />
        <span>Thêm ra màn hình</span>
      </button>
      {guideModal}
    </>
  );
}
