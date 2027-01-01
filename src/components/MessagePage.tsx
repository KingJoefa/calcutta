import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import styles from "./MessagePage.module.css";

/** A whole page with one thing to say and one thing to do. */
export function MessagePage({ title, children, action }: { title: string; children: ReactNode; action: { label: string; href: string } }) {
	return (
		<>
			<SiteHeader />
			<main className={styles.message}>
				<h1 className="display">{title}</h1>
				<p>{children}</p>
				<a href={action.href} className="btn btn-hot">{action.label}</a>
			</main>
		</>
	);
}

export const EventNotFound = () => (
	<MessagePage title="No auction here" action={{ label: "Start an auction", href: "/new" }}>
		This link doesn’t match an auction. Check that you copied all of it, or ask your host to send it again.
	</MessagePage>
);
