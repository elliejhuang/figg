import { Offline } from "@/components/offline";
import { ClaudeReturn } from "@/components/claude-return";
import { CookTimer } from "@/components/cook-timer";
import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { BottomNav } from "@/components/bottom-nav";
import { DevStudioMount } from "@/components/dev-studio/mount";
import { accountsOn, meOrNull } from "@/lib/auth/me";
import { swapDevice } from "@/lib/auth/device";
import { noteTyping } from "@/lib/typed-early";
import "./globals.css";

// Apple devices use their own SF Pro (see globals.css); Inter is the closest
// match for everything else, with its optical sizes so headings tighten up.
const inter = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Figg",
  description: "What's on your table: recipes, formulas, and a wheel to pick the next meal.",
  // The name under the icon when it's added to an iPhone's home screen.
  appleWebApp: { title: "Figg", capable: true, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Fixed at 1x — this is an app you tap through, not a document you'd ever
  // want to pinch-zoom, and an accidental double-tap zoom on a phone is more
  // often a mis-tap than intent.
  maximumScale: 1,
  userScalable: false,
  // Let the page paint under the notch and home indicator; padding below puts
  // the content back where it belongs.
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const person = accountsOn() ? await meOrNull() : null;
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh">
        {person !== null && (
          // First in the page, so what's kept on this phone is this person's before anything reads it.
          <script dangerouslySetInnerHTML={{ __html: `try{if((${swapDevice})(${JSON.stringify(String(person))},localStorage)&&self.caches)caches.delete("pages-1")}catch{}` }} />
        )}
        <script dangerouslySetInnerHTML={{ __html: noteTyping }} />
        <BottomNav friends={person !== null} />

        <main className="mx-auto max-w-5xl px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-(--page-bottom) sm:pt-8">
          <Offline />
          {children}
        </main>

        <CookTimer />
        <Suspense>
          <ClaudeReturn />
        </Suspense>
        <DevStudioMount />
      </body>
    </html>
  );
}
