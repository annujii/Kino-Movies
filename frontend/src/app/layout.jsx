import { Instrument_Serif, Manrope } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import UiProvider from "@/components/UiProvider";
import CloudflareAnalytics from "@/components/CloudflareAnalytics";
import { SITE_URL } from "@/lib/constants";
import { buildWebsiteSchema, safeJsonLd } from "@/lib/schema";

const fontSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const fontSans = Manrope({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "KINOMOVIES — Hindi Web Series, Movies, Anime Watch Order & Mood Picker",
    template: "%s | KINOMOVIES",
  },
  description:
    "Kya dekhein aaj raat? Discover latest Hindi web series list 2026, Bollywood & South Indian Hindi dubbed movies, best Korean thriller dramas, anime watch order with all seasons & movies, random movie picker, and free browser watchlist without login.",
  keywords: [
    "kya dekhein aaj raat",
    "latest hindi web series list 2026",
    "south indian hindi dubbed movies list 2026",
    "best korean thriller drama in hindi dubbed",
    "anime watch order guide all seasons and movies",
    "random movie picker by mood",
    "movie roulette picker",
    "tv series episode tracker free browser",
    "movie watchlist without login",
    "indian ott releases this week",
    "complete season episode guide tv shows",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: "KINOMOVIES",
    title: "KINOMOVIES — Hindi Web Series, Movies, Anime Watch Order & Mood Picker",
    description:
      "Auto-synced Hindi web series, South Indian Hindi dubbed movies, Korean thriller dramas, anime watch order & random movie picker by mood — free, no login.",
  },
  twitter: {
    card: "summary_large_image",
    title: "KINOMOVIES — Hindi Web Series, Movies & Anime Guide",
    description:
      "Latest Hindi web series, Korean dramas in Hindi, anime watch order & movie roulette picker — no login required.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  category: "entertainment",
};

export const viewport = {
  themeColor: "#07090D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  const websiteSchema = buildWebsiteSchema();
  const cfAnalyticsToken = process.env.CF_WEB_ANALYTICS_TOKEN || "";

  return (
    <html lang="en-IN" className={`dark ${fontSerif.variable} ${fontSans.variable}`}>
      <body className="min-h-screen flex flex-col">
        <UiProvider>
          <Navbar />
          <main className="flex-1 w-full">
            {children}
          </main>
          <Footer />
        </UiProvider>
        <CloudflareAnalytics token={cfAnalyticsToken} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteSchema) }}
        />
      </body>
    </html>
  );
}
