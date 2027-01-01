import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Auction Squad. Buy the teams. Win the pot.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (name: string) => readFile(join(process.cwd(), "src/app/_assets", name));

/** The preview people see when a link lands in the group chat. */
export default async function OpengraphImage() {
	const [kanit, chivo] = await Promise.all([font("kanit.ttf"), font("chivo.ttf")]);
	const slant = { position: "absolute", top: 0, bottom: 0, transform: "skewX(-13deg)" } as const;
	return new ImageResponse(
		(
			<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0b0c10", color: "#fff", fontFamily: "Kanit" }}>
				<div style={{ position: "relative", display: "flex", flexDirection: "column", height: 430, padding: "48px 64px", background: "#a71930", overflow: "hidden" }}>
					<div style={{ ...slant, right: 70, width: 24, background: "#a5acaf" }} />
					<div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 44 }}>
						<svg width="58" height="49" viewBox="0 0 52 44">
							<path d="M0 44 6 25h11l-6 19z" fill="#fff" />
							<path d="M14 44 23 14h11l-9 30z" fill="#fff" />
							<path d="M28 44 41 0h11L39 44z" fill="#ff4a1c" />
						</svg>
						AUCTION SQUAD
					</div>
					<div style={{ display: "flex", flexDirection: "column", fontSize: 132, lineHeight: 1, marginTop: 14, letterSpacing: -3 }}>
						<span>BUY THE TEAMS.</span>
						<span>WIN THE POT.</span>
					</div>
				</div>
				<div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between", padding: "0 64px", fontFamily: "Chivo", fontSize: 40 }}>
					<span>Live team auctions with your friends</span>
					<span style={{ color: "#ff4a1c" }}>auctionsquad.fun</span>
				</div>
			</div>
		),
		{ ...size, fonts: [{ name: "Kanit", data: kanit }, { name: "Chivo", data: chivo }] },
	);
}
