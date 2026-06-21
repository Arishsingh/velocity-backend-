import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Velocity — The Future of Smarter Automation",
  description:
    "Automate your busywork with intelligent agents that learn, adapt, and execute—so your team can focus on what matters most.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full font-body">{children}</body>
    </html>
  );
}
