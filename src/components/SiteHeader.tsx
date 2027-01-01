import Link from "next/link";
import styles from "./SiteHeader.module.css";

export type HeaderLink = { label: string; href: string; current?: boolean };

/** Pass links that match the viewer's role, so bidders are never sent to the host dashboard. */
export function SiteHeader({ links = [], action }: { links?: HeaderLink[]; action?: React.ReactNode }) {
	return (
		<header className={styles.header}>
			<Link href="/" className={`display ${styles.brand}`}>
				<svg viewBox="0 0 52 44" aria-hidden="true">
					<path d="M0 44 6 25h11l-6 19z" fill="currentColor" />
					<path d="M14 44 23 14h11l-9 30z" fill="currentColor" />
					<path d="M28 44 41 0h11L39 44z" fill="var(--hot)" />
				</svg>
				Auction Squad
			</Link>
			{(links.length > 0 || action) && (
				<nav aria-label="Main">
					{/* The current page is not a link: following it would put a host key back in the address bar. */}
					{links.map((link) =>
						link.current ? (
							<span key={link.label} aria-current="page">{link.label}</span>
						) : (
							<Link key={link.label} href={link.href}>{link.label}</Link>
						),
					)}
					{action}
				</nav>
			)}
		</header>
	);
}
