import { MessagePage } from "../components/MessagePage";

export default function NotFound() {
	return (
		<MessagePage title="Out of bounds" action={{ label: "Go to the home page", href: "/" }}>
			There’s no page at this address.
		</MessagePage>
	);
}
