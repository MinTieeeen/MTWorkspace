import type { Metadata, Viewport } from "next";
import { Lexend, Roboto_Mono, Inter } from "next/font/google";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { ToastViewport } from "@/components/ui/toast";
import { RouteProgress } from "@/components/layout/route-progress";

// Heading / chữ đậm: có subset tiếng Việt nên dấu không bị lệch ở 600-700
const display = Lexend({
  subsets: ["latin", "vietnamese"],
  variable: "--font-display",
  weight: "variable",
  display: "swap",
});

// Body / UI
const sans = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  weight: "variable",
  display: "swap",
});

// Số liệu, mã môn, giờ
const mono = Roboto_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-mono",
  weight: "variable",
  display: "swap",
});

// Đặt class dark trước khi paint để không bị nháy nền sáng
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("mt-theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark");}catch(e){}})();`;

export const metadata: Metadata = {
  title: { default: BRAND.name, template: `%s · ${BRAND.name}` },
  description: BRAND.description,
};

export const viewport: Viewport = {
  themeColor: BRAND.color,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${sans.variable} ${display.variable} ${mono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground selection:bg-primary/20">
        <RouteProgress />
        {children}
        <ToastViewport />
      </body>
    </html>
  );
}
