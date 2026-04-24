import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CoreLoop AI — Your AI game design partner",
  description: "CoreLoop AI is a specialized AI assistant for game designers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full bg-zinc-950 text-zinc-100 antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
