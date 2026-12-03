import Link from "next/link";
import { getTagSummaries } from "@/lib/posts";
import { CONTACT_EMAIL, STUDIO_URL } from "@/lib/site";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <p className="headline footer-statement">
          <span>빛이 가려지는 순간,</span> <span>새로운 세계가 열립니다</span>
        </p>
        <ul className="footer-links footer-links-site" role="list">
          <li>
            <Link href="/">전체 글</Link>
          </li>
          {getTagSummaries().map((tag) => (
            <li key={tag.slug}>
              <Link href={`/tags/${tag.slug}/`}>{tag.label}</Link>
            </li>
          ))}
        </ul>
        <ul className="footer-links footer-links-meta" role="list">
          <li>
            <a href={STUDIO_URL}>
              스튜디오 소개<span className="external" aria-hidden="true">↗</span>
            </a>
          </li>
          <li>
            <a href="/feed.xml">RSS</a>
          </li>
          <li>
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </li>
        </ul>
        <div className="footer-bar">
          <Link href="/" className="brand">
            <span className="mark" aria-hidden="true" />
            <span className="brand-name">Ecliptune</span>{" "}
            <span className="brand-sub">Devlog</span>
          </Link>
          <p className="footer-copy">© 2026 Ecliptune. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
