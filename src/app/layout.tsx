import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Qareen (قرين) — Your Companion in Qur'an Learning",
  description:
    "Learn, read, recite, memorize and retain the Holy Qur'an: verified Uthmani text, world-renowned reciters, Tajweed Academy, smart Hifz revision, and interactive quizzes.",
  keywords: ["Quran", "Qareen", "Tajweed", "Hifz", "memorization", "recitation", "Islam", "قرين"],
  applicationName: "Qareen",
  manifest: "/manifest.json",
  icons: { icon: "/qareen-icon.svg" },
  openGraph: {
    title: "Qareen (قرين) — Your Companion in Qur'an Learning",
    description: "Verified Uthmani Qur'an, recitations, Tajweed Academy and smart memorization.",
    siteName: "Qareen",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#046A38",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('qareen:theme');if(t!=='dark'&&t!=='system')t='light';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){document.documentElement.classList.remove('dark');}})();`,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster richColors position="top-center" closeButton />
      </body>
    </html>
  );
}
