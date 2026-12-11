import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "@/app/globals.css";
import GalaxyBackground from "@/components/GalaxyBackground";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { RSS_ALTERNATE } from "@/lib/metadata";
import { DEFAULT_OG_IMAGE, SITE_DESCRIPTION, SITE_TITLE, SITE_URL, THEME_COLOR } from "@/lib/site";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s — ${SITE_TITLE}` },
  description: SITE_DESCRIPTION,
  // 페이지가 정하지 않을 때(404)만 쓰인다. 페이지는 lib/metadata.ts의 pageMetadata를 쓴다.
  alternates: { types: RSS_ALTERNATE },
  openGraph: {
    type: "website",
    siteName: SITE_TITLE,
    locale: "ko_KR",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-scroll-behavior: 페이지 이동 때는 부드러운 스크롤을 끄고 본문 안 링크에만 쓴다 (Next 16)
    <html lang="ko" className={spaceGrotesk.variable} data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main-content">
          본문으로 건너뛰기
        </a>
        <SiteHeader />
        <main id="main-content" className="page container" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
        {/* 고정 배경(z-index -1)이라 그려지는 순서와 상관없다. 연출 캡션 글자가 HTML에서 본문보다 앞에 오지 않게 맨 뒤에 둔다 */}
        <GalaxyBackground />
      </body>
    </html>
  );
}
