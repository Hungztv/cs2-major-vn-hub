"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Coffee, Copy, Heart, QrCode, X } from "lucide-react";

const DEFAULT_BANK_ID = "TCB";
const DEFAULT_BANK_LABEL = "Techcombank";
const DEFAULT_ACCOUNT_NO = "19071820658014";
const DEFAULT_ACCOUNT_NAME = "DUONG MANH HUNG";
const DEFAULT_ADD_INFO = "Moi cafe CS2 Major VN";

const AMOUNT_PRESETS: ReadonlyArray<{ label: string; value: number | null }> = [
  { label: "Tùy tâm", value: null },
  { label: "20k", value: 20_000 },
  { label: "50k", value: 50_000 },
  { label: "100k", value: 100_000 },
];

interface CoffeeSupportButtonProps {
  variant?: "navbar" | "footer";
}

export function CoffeeSupportButton({
  variant = "footer",
}: CoffeeSupportButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  const bankId =
    process.env.NEXT_PUBLIC_DONATE_BANK_ID?.trim() || DEFAULT_BANK_ID;
  const bankLabel =
    process.env.NEXT_PUBLIC_DONATE_BANK_NAME?.trim() ||
    (bankId.toUpperCase() === "TCB" ? DEFAULT_BANK_LABEL : bankId);
  const accountNo =
    process.env.NEXT_PUBLIC_DONATE_ACCOUNT_NO?.trim() || DEFAULT_ACCOUNT_NO;
  const accountName =
    process.env.NEXT_PUBLIC_DONATE_ACCOUNT_NAME?.trim() || DEFAULT_ACCOUNT_NAME;

  const qrSrc = useMemo(() => {
    const customUrl = process.env.NEXT_PUBLIC_DONATE_QR_URL?.trim();
    if (customUrl) return customUrl;

    const params = new URLSearchParams();
    if (selectedAmount && selectedAmount > 0) {
      params.set("amount", String(selectedAmount));
    }
    params.set("addInfo", DEFAULT_ADD_INFO);
    if (accountName) {
      params.set("accountName", accountName);
    }

    return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-qr_only.png?${params.toString()}`;
  }, [bankId, accountNo, accountName, selectedAmount]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(accountNo);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2_000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleOpen = () => {
    setImageFailed(false);
    setSelectedAmount(null);
    setIsOpen(true);
  };

  const modalContent =
    isOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="coffee-support-title"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm overflow-hidden rounded-2xl border border-border-subtle bg-bg-surface shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cs2-t/15 text-cs2-t">
                    <Coffee className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2
                      id="coffee-support-title"
                      className="text-sm font-bold text-text-primary"
                    >
                      Mời một ly cafe
                    </h2>
                    <p className="text-[11px] text-text-muted">
                      Hoàn toàn tự nguyện · Không quảng cáo
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Đóng hộp thoại ủng hộ"
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-bg-primary text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Body */}
              <div className="space-y-3.5 px-5 py-4 text-center">
                <p className="text-xs leading-relaxed text-text-secondary">
                  CS2 Major VN Hub luôn{" "}
                  <span className="font-semibold text-text-primary">
                    miễn phí, sạch sẽ và không cá cược
                  </span>
                  . Nếu thấy hữu ích, bạn có thể mời mình một ly cafe nhỏ để duy
                  trì server — còn không cũng hoàn toàn thoải mái, chúc bạn xem
                  giải thật vui!
                </p>

                {/* Gentle optional amount selector (defaults to Tùy tâm) */}
                <div
                  role="group"
                  aria-label="Chọn mức ủng hộ tùy ý"
                  className="flex items-center justify-center gap-1.5"
                >
                  {AMOUNT_PRESETS.map((preset) => {
                    const active = selectedAmount === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setImageFailed(false);
                          setSelectedAmount(preset.value);
                        }}
                        className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs font-semibold transition-colors ${
                          active
                            ? "border-cs2-t bg-cs2-t/15 text-cs2-t"
                            : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-strong hover:text-text-primary"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* High-contrast white QR frame for instant scanning in Light & Dark Mode */}
                <div className="mx-auto w-fit rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
                  {imageFailed ? (
                    <div className="flex h-48 w-48 flex-col items-center justify-center gap-2 rounded-lg bg-slate-50 p-4 text-center text-slate-500">
                      <QrCode
                        className="h-8 w-8 text-slate-400"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-slate-700">
                        Không tải được ảnh VietQR
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Bạn có thể sao chép số tài khoản bên dưới
                      </p>
                    </div>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      key={qrSrc}
                      src={qrSrc}
                      alt={`Mã VietQR ${bankLabel} - ${accountName}`}
                      onError={() => setImageFailed(true)}
                      className="h-52 w-52 rounded-md object-contain"
                    />
                  )}
                </div>

                {/* Bank Info & 1-Click Copy */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-primary/70 px-3.5 py-2.5 text-left">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[11px] font-semibold text-text-muted">
                      {bankLabel} · {accountName}
                    </p>
                    <p className="font-mono text-sm font-bold tracking-wide text-text-primary tabular-nums">
                      {accountNo}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                      copiedAccount
                        ? "border-status-qualified/50 bg-status-qualified/15 text-status-qualified"
                        : "border-border-subtle bg-bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary"
                    }`}
                  >
                    {copiedAccount ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-center gap-1.5 border-t border-border-subtle bg-bg-primary/50 px-5 py-2.5 text-[11px] text-text-muted">
                <Heart className="h-3 w-3 text-cs2-t" aria-hidden="true" />
                <span>Cảm ơn bạn đã đồng hành cùng cộng đồng CS2 Việt Nam</span>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {variant === "navbar" ? (
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Mời một ly cafe ủng hộ dự án"
          title="Mời một ly cafe ủng hộ dự án (tự nguyện)"
          className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-md border border-cs2-t/35 bg-cs2-t/8 px-2.5 text-xs font-semibold text-text-secondary transition-colors hover:border-cs2-t/70 hover:bg-cs2-t/15 hover:text-text-primary sm:px-3"
        >
          <Coffee
            className="h-4 w-4 shrink-0 text-cs2-t"
            aria-hidden="true"
          />
          <span className="hidden lg:inline">Cafe</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-primary/70 px-2.5 text-xs font-medium text-text-secondary transition-colors hover:border-cs2-t/50 hover:text-text-primary"
          title="Ủng hộ tự nguyện để duy trì server"
        >
          <Coffee className="h-3.5 w-3.5 text-cs2-t" aria-hidden="true" />
          <span>Mời ly cafe</span>
        </button>
      )}

      {modalContent}
    </>
  );
}
