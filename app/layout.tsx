import type { Metadata } from "next";
import ComplaintWidget from "./complaint-widget";
import AdminAccess from "./admin-access";
import SiteLoader from "./site-loader";
import "aos/dist/aos.css";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Sansidam Jaya | Sandi dan Siber Kodam Jaya",
  description:
    "Website profil Sandi dan Siber Kodam Jaya. Menjaga Informasi, Memperkuat Keamanan Digital.",
  keywords: [
    "Sansidam Jaya",
    "Sandi dan Siber Kodam Jaya",
    "Kodam Jaya",
  ],
  openGraph: {
    type: "website",
    siteName: "Sansidam Jaya",
    title: "Sansidam Jaya | Sandi dan Siber Kodam Jaya",
    description:
      "Menjaga Informasi, Memperkuat Keamanan Digital.",
    images: [
      {
        url: "/images/logo%201.png",
        width: 447,
        height: 447,
        alt: "Logo Sansidam Jaya",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Sansidam Jaya | Sandi dan Siber Kodam Jaya",
    description:
      "Menjaga Informasi, Memperkuat Keamanan Digital.",
    images: ["/images/logo%201.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body data-aos-duration="700" data-aos-easing="ease-out-cubic">
        <SiteLoader />
        {children}
        <AdminAccess />
        <ComplaintWidget />
      </body>
    </html>
  );
}