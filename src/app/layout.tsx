import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Velocity — The Future of Smarter Automation",
  description:
    "Automate your busywork with intelligent agents that learn, adapt, and execute—so your team can focus on what matters most.",
};

// Applies the saved theme (or the OS preference) before paint to avoid a flash.
const themeScript = `(function(){try{var t=localStorage.getItem('velocity_theme');var m=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(t!=='light'&&m)){document.documentElement.classList.add('dark');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="h-full font-body">{children}</body>
    </html>
  );
}
