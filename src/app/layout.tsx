import type { Metadata, Viewport } from "next";
import { brand } from "@/config/brand";
import { displayFont, sansFont } from "@/config/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${brand.name} — Sushi a domicilio`, template: `%s · ${brand.name}` },
  description: brand.description,
};

export const viewport: Viewport = {
  themeColor: "#f5f6f3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${displayFont.variable} ${sansFont.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
