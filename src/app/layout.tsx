import type { Metadata, Viewport } from "next";
import { Chivo, Kanit } from "next/font/google";
import "../kits/draft-night.css";
import "./globals.css";

const display = Kanit({ variable: "--font-display", subsets: ["latin"], weight: "800", style: "italic" });
const body = Chivo({ variable: "--font-body", subsets: ["latin"] });

const title = "Auction Squad: run a live Calcutta with your friends";
const description =
	"Auction off every team in the tournament to your friends. What they spend makes the pot, and every time a team wins, its owner gets a share.";

export const metadata: Metadata = {
	metadataBase: new URL("https://auctionsquad.fun"),
	title: { default: title, template: "%s | Auction Squad" },
	description,
	openGraph: { title, description, siteName: "Auction Squad", type: "website" },
	twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#0b0c10" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang="en" data-kit="draft-night" className={`${display.variable} ${body.variable}`}>
			<body>{children}</body>
		</html>
	);
}
