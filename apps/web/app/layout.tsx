import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Chewy, Fraunces, Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { ToastProvider } from "../components/ui/Toast";
import { THEME_SCRIPT } from "../lib/theme";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--loaded-inter",
  display: "swap",
});

const chewy = Chewy({
  weight: "400",
  subsets: ["latin"],
  variable: "--loaded-chewy",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  axes: ["SOFT", "WONK"],
  variable: "--loaded-fraunces",
  display: "swap",
});

type RootLayoutProps = {
  children: ReactNode;
};

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://usemuse.dev"
).replace(/\/+$/, "");

const TITLE = "Fezy — Your AI marketing buddy. Just text it.";
const DESCRIPTION =
  "Fezy is the AI marketing buddy you text. Tell it what you're launching and it builds the landing page, designs the Instagram carousel and cuts the reel — then changes anything you text back.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    // Page titles use the product name; the home page uses `default`.
    default: TITLE,
    template: "%s",
  },
  description: DESCRIPTION,
  applicationName: "Fezy",
  category: "marketing",
  keywords: [
    "Fezy",
    "AI marketing buddy",
    "AI marketing assistant",
    "AI marketing agent",
    "marketing assistant you can text",
    "landing page generator",
    "AI website builder",
    "Instagram carousel maker",
    "AI reel generator",
    "social media content generator",
    "marketing for small business",
    "marketing for founders",
  ],
  authors: [{ name: "Faiz Khan" }],
  creator: "Fezy",
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  openGraph: {
    type: "website",
    siteName: "Fezy",
    url: SITE_URL,
    locale: "en_US",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/logo.png", width: 512, height: 512, alt: "Fezy, your AI marketing buddy" }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/logo.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: RootLayoutProps): JSX.Element {
  return (
    // data-theme and color-scheme are set by THEME_SCRIPT before paint, so
    // React must not complain that they differ from the server's markup.
    <html
      className={`${inter.variable} ${chewy.variable} ${fraunces.variable}`}
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>{children}</ToastProvider>
        <Analytics />
      </body>
    </html>
  );
}
