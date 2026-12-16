import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Signal Stack AI — Company Intelligence & Executive Briefing Engine",
  description:
    "AI-powered company intelligence, adaptive founder interviews, live web monitoring, and executive Monday Morning Briefs. Developed by Vishal Kanojiya.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
