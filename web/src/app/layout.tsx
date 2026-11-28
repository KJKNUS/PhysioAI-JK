import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { Nav } from "@/components/nav";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PhysioAI - Intelligent Physiotherapy Assistant",
  description:
    "Real-time posture recognition, repetition counting and form assessment with on-device machine learning. NUS-ISS Pattern Recognition Systems practice module.",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Nav />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pb-16 pt-6">
          {children}
        </main>
        <footer className="border-t border-zinc-200/70 py-6 text-center text-xs text-zinc-600">
          <p>
            PhysioAI · NUS-ISS Graduate Certificate in Pattern Recognition
            Systems · Practice Module 2026 ·{" "}
            <Link href="/about" className="text-indigo-600 hover:underline">
              project details
            </Link>
          </p>
        </footer>
      </body>
    </html>
  );
}
