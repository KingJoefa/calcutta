import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
	},
	// Worktrees under .claude hold other branches' tests, which would run against this checkout's code.
	test: { exclude: [...configDefaults.exclude, ".claude/**"] },
});
