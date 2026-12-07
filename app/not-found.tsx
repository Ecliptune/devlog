import Link from "next/link";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "페이지를 찾을 수 없습니다",
  description: "주소가 바뀌었거나 삭제된 글일 수 있습니다.",
});

export default function NotFound() {
  return (
    <div className="not-found">
      <header className="page-head">
        <h1 className="headline">페이지를 찾을 수 없습니다</h1>
        <p className="headline headline-sub">주소가 바뀌었거나 삭제된 글일 수 있습니다.</p>
      </header>
      <Link href="/" className="back-link">
        <span aria-hidden="true">←</span> 글 목록으로
      </Link>
    </div>
  );
}
