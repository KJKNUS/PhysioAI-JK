"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BookOpen, Camera, LineChart, LayoutDashboard, Info, Bug, GraduationCap } from "lucide-react";

const LINKS: Array<{
  href: string;
  label: string;
  icon: typeof Activity;
  badge?: string;
  localOnly?: boolean;
}> = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/session", label: "Live Session", icon: Camera },
  { href: "/train", label: "Train", icon: GraduationCap, badge: "Local", localOnly: true },
  { href: "/library", label: "Exercises", icon: BookOpen },
  { href: "/progress", label: "Progress", icon: LineChart },
  { href: "/collect", label: "Collect Data", icon: Activity },
  { href: "/debug", label: "Diagnostics", icon: Bug },
  { href: "/about", label: "About", icon: Info },
];

export function Nav() {
  const pathname = usePathname();
  const [isLocal, setIsLocal] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const h = window.location.hostname;
      if (h === "localhost" || h === "127.0.0.1" || h.endsWith(".local") || h.startsWith("192.168.") || h.startsWith("10.")) {
        setIsLocal(true);
      }
    }
  }, []);

  const visibleLinks = LINKS.filter((l) => !l.localOnly || isLocal);

  if (pathname === "/proposal-demo") {
    return (
      <header className="border-b border-zinc-200/70 bg-white/80">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <span className="text-lg font-semibold tracking-tight text-indigo-700">PhysioAI</span>
          <span className="text-sm text-zinc-600">NUS-ISS · Technical prototype</span>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-white/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight shrink-0 py-1">
          <Image
            src="/logo.png"
            alt="PhysioAI"
            width={132}
            height={44}
            className="h-8 w-auto object-contain"
            priority
          />
        </Link>
        <nav className="flex items-center gap-0.5 overflow-x-auto text-sm">
          {visibleLinks.map(({ href, label, icon: Icon, badge }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? "bg-indigo-500/10 text-indigo-700"
                    : "text-zinc-600 hover:text-zinc-800 hover:bg-zinc-100"
                }`}
              >
                <Icon className="size-3.5" />
                {label}
                {badge && (
                  <span className="text-[10px] uppercase font-semibold px-1 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
