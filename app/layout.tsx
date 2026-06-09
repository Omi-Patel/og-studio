import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "OG Studio — Beautiful Open Graph images for any URL",
  description:
    "Paste a URL and get a professional, conversion-focused Open Graph image with AI-written headlines. Plus a debugger to see how your links preview everywhere.",
  openGraph: {
    title: "OG Studio — Beautiful Open Graph images for any URL",
    description:
      "Generate professional OG images with AI headlines, and debug how your links preview on X, LinkedIn, Slack and Discord.",
    images: [
      "/og?title=Beautiful%20OG%20images%20for%20any%20URL&desc=AI%20headlines%20%C2%B7%20pro%20templates%20%C2%B7%20preview%20debugger&domain=ogstudio.app&color=%236366f1&template=dark",
    ],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="relative flex min-h-full flex-col">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          {/* Ambient background glow */}
          <div
            aria-hidden
            className="pointer-events-none fixed inset-0 -z-10"
            style={{
              background:
                "radial-gradient(52rem 30rem at 50% -10%, rgba(193,101,66,0.08), transparent 60%)",
            }}
          />
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
