import { CONTACT_EMAIL, STUDIO_URL } from "@/lib/site";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <span>© 2026 Ecliptune</span>
        <div className="footer-links">
          <a href={STUDIO_URL}>스튜디오 소개</a>
          <a href="/feed.xml">RSS</a>
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>
      </div>
    </footer>
  );
}
