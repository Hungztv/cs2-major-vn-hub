import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-border-subtle bg-bg-surface p-8 text-center">
      <p className="font-mono text-xs font-bold text-cs2-t">404</p>
      <h1 className="mt-2 text-lg font-bold text-text-primary">
        Không tìm thấy trận đấu hoặc trang này
      </h1>
      <p className="mt-1.5 text-xs text-text-secondary">
        Liên kết có thể đã thay đổi hoặc mã trận đấu không tồn tại trong lịch
        thi đấu Stage 3.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-cs2-t px-4 text-xs font-bold text-bg-primary hover:bg-[#f0b454]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Về trang Lịch đấu</span>
      </Link>
    </div>
  );
}
