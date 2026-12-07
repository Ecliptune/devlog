import Link from "next/link";
import { STUDIO_URL } from "@/lib/site";

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="brand">
          <span className="mark" aria-hidden="true" />
          <span className="brand-name">Ecliptune</span>{" "}
          <span className="brand-sub">Devlog</span>
        </Link>
        <nav className="site-nav" aria-label="사이트">
          <a href={STUDIO_URL}>
            스튜디오 소개<span className="external" aria-hidden="true">↗</span>
          </a>
          <a href="/feed.xml">RSS</a>
        </nav>
      </div>
    </header>
  );
}
