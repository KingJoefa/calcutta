import type { Metadata } from "next";
import { SetupForm } from "../../components/SetupForm";
import { SiteHeader } from "../../components/SiteHeader";

export const metadata: Metadata = {
	title: "Start an auction",
	description: "Pick the teams, add your players and set the rules for a live Calcutta auction.",
};

export default function NewAuctionPage() {
	return (
		<>
			<SiteHeader />
			<SetupForm />
		</>
	);
}
