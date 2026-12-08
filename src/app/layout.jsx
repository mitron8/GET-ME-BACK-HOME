import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["500", "700", "800", "900"],
  display: "swap",
});

export const metadata = {
  title: "LOST: Beyond the Shore — 3D Cozy Island Survival",
  description:
    "Explore a pastel tropical island, chop trees, mine cave crystals, fish, farm, build cozy huts, and repair the mountain Signal Tower.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={nunito.className}>
      <body className="overflow-hidden bg-[#DCF3F7] select-none">{children}</body>
    </html>
  );
}
