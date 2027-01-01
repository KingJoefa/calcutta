/** A team's two colors. White text goes on `main`, so it must be dark enough; `accent` is only ever a stripe. */
export type TeamColors = { main: string; accent: string };

// name: main accent
const TABLE = `
Arizona Cardinals: #97233f #ffb612
Atlanta Falcons: #a71930 #a5acaf
Baltimore Ravens: #241773 #9e7c0c
Buffalo Bills: #00338d #c60c30
Carolina Panthers: #00658f #bfc0bf
Chicago Bears: #0b162a #e64100
Cincinnati Bengals: #b93303 #ffffff
Cleveland Browns: #4a2c12 #ff3c00
Dallas Cowboys: #003594 #869397
Denver Broncos: #0a2343 #fc4c02
Detroit Lions: #00609b #b0b7bc
Green Bay Packers: #203731 #ffb612
Houston Texans: #03202f #c41230
Indianapolis Colts: #002c5f #ffffff
Jacksonville Jaguars: #00585f #d7a22a
Kansas City Chiefs: #c8102e #ffb81c
Las Vegas Raiders: #26282b #c4c9cc
Los Angeles Chargers: #00629b #ffc20e
Los Angeles Rams: #003594 #ffd100
Miami Dolphins: #00676f #fc4c02
Minnesota Vikings: #4f2683 #ffc62f
New England Patriots: #002244 #c60c30
New Orleans Saints: #2b2618 #d3bc8d
New York Giants: #0b2265 #a71930
New York Jets: #115740 #ffffff
Philadelphia Eagles: #004c54 #a5acaf
Pittsburgh Steelers: #1f2226 #ffb612
San Francisco 49ers: #aa0000 #b3995d
Seattle Seahawks: #002244 #69be28
Tampa Bay Buccaneers: #b00a0a #ff7900
Tennessee Titans: #0c2340 #4b92db
Washington Commanders: #5a1414 #ffb612
Indiana: #990000 #eeedeb
Ohio State: #a80a28 #a7b1b7
Georgia: #ba0c2f #ffffff
Texas Tech: #b80000 #ffffff
Oregon: #154733 #fee123
Ole Miss: #14213d #ce1126
Texas A&M: #500000 #d6d3c4
Oklahoma: #841617 #fdf9d8
Alabama: #9e1b32 #c1c6c8
Miami: #005030 #f47321
Tulane: #006747 #418fde
James Madison: #450084 #cbb677
Mexico: #006847 #ce1126
Canada: #c8102e #ffffff
Brazil: #00682f #ffdf00
USA: #0a3161 #b31942
Germany: #1c1c1c #ffce00
Netherlands: #b8480a #ffffff
Belgium: #b01528 #fdda24
Spain: #aa151b #f1bf00
France: #002395 #ed2939
Argentina: #1f6093 #ffffff
Portugal: #8c0f1a #00804a
England: #1b2a5c #ce1124
South Africa: #00663f #ffb612
Qatar: #8a1538 #ffffff
Morocco: #b0222c #00a060
Paraguay: #b51f1a #3b6fd1
Curaçao: #002b7f #f9e814
Japan: #0b2a6f #ffffff
Egypt: #b50f22 #c09300
Cabo Verde: #003893 #f7d116
Senegal: #00703c #fdef42
Algeria: #006233 #ffffff
Uzbekistan: #0b6f8a #3fb950
Croatia: #b30c1a #ffffff
Korea Republic: #b81f33 #5b8fe0
Switzerland: #c70c16 #ffffff
Haiti: #00209f #d21034
Australia: #00573f #ffcd00
Côte d'Ivoire: #b34700 #00a860
Tunisia: #c1001f #ffffff
IR Iran: #1a7a3c #da0000
Saudi Arabia: #005c33 #ffffff
Norway: #a80a24 #4b7bd1
Austria: #b8202f #ffffff
Colombia: #1f3f8a #fcd116
Ghana: #2b2618 #fcd116
Scotland: #0f2b5b #ffffff
Ecuador: #0f4a94 #ffdd00
New Zealand: #1c1c1c #ffffff
Uruguay: #1f5f99 #fcd116
Jordan: #7d0f1c #00a04a
Panama: #a8101f #4b7bd1
`;

const key = (name: string) => name.trim().toLowerCase().replace(/[’`]/g, "'");

const KNOWN = new Map(
	TABLE.trim().split("\n").map((line): [string, TeamColors] => {
		const [, name, main, accent] = line.match(/^(.+): (#\w{6}) (#\w{6})$/)!;
		return [key(name), { main, accent }];
	}),
);

/** For teams we do not know. Picked from the name, so a team always looks the same. */
const SPARE: TeamColors[] = [
	{ main: "#1d3f8f", accent: "#ffd100" },
	{ main: "#8c1d2f", accent: "#ffffff" },
	{ main: "#14532d", accent: "#ffb612" },
	{ main: "#4f2683", accent: "#ffc62f" },
	{ main: "#00585f", accent: "#ff7900" },
	{ main: "#7a2e0e", accent: "#f2d9b0" },
	{ main: "#26282b", accent: "#c4c9cc" },
	{ main: "#0c2340", accent: "#4b92db" },
];

export const hasOwnColors = (name: string) => KNOWN.has(key(name));

export function teamColors(name: string): TeamColors {
	const known = KNOWN.get(key(name));
	if (known) return known;
	let hash = 0;
	for (const char of key(name)) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
	return SPARE[hash % SPARE.length];
}
