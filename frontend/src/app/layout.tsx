import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cortex AI Assistant - AI 학습 비서",
  description: "AI 기반 개인 학습 비서 플랫폼. 일정 관리, 수업 녹음 분석, 필기 생성, 보고서 작성을 자동화합니다.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
