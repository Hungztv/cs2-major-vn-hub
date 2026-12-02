import { ShieldCheck } from "lucide-react";
import { CoffeeSupportButton } from "@/components/CoffeeSupportButton";
import { PwaInstallButton } from "@/components/PwaInstallButton";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-border-subtle bg-bg-surface/60 pb-20 sm:pb-8">
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-text-primary">
            <ShieldCheck
              className="h-4 w-4 text-status-qualified"
              aria-hidden="true"
            />
            <span>CS2 Major VN Hub</span>
            <span className="text-xs font-normal text-text-muted">
              Sạch 100% · Không cá cược · Giờ Việt Nam (GMT+7)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs text-text-muted">
              UTC → Asia/Ho_Chi_Minh
            </span>
            <PwaInstallButton />
            <CoffeeSupportButton />
          </div>
        </div>

        <div className="space-y-2 text-xs leading-relaxed text-text-muted">
          <p>
            <strong className="font-semibold text-text-secondary">
              Miễn trừ trách nhiệm:
            </strong>{" "}
            CS2 Major VN Hub là dự án độc lập, phi thương mại phục vụ cộng đồng
            Counter-Strike Việt Nam. Website không liên kết, không được tài trợ
            hay chứng thực bởi Valve Corporation, PGL, ESL, BLAST hay bất kỳ đơn
            vị tổ chức giải đấu nào. Counter-Strike 2 và các nhãn hiệu liên quan
            thuộc quyền sở hữu của chủ sở hữu tương ứng.
          </p>
          <p>
            Dữ liệu giải đấu từ PandaScore API &amp; Liquipedia (giấy phép
            CC-BY-SA 3.0). Website chỉ nhúng trình phát livestream chính chủ từ
            YouTube/Twitch/Kick và hoàn toàn không chứa nội dung cá cược hay tỷ
            lệ kèo.
          </p>
        </div>
      </div>
    </footer>
  );
}
