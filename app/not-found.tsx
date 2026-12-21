import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
      <p className="text-gray-700">找不到這個頁面</p>
      <Link href="/" className="btn-primary">
        回到我的活動
      </Link>
    </div>
  );
}
