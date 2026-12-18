/**
 * The share of its Codex limits that the ChatGPT subscription used, in Pi's footer while Pi can use openai-codex. Each reply of Codex tells its limits in a `codex.rate_limits` event, so no request is made for them.
 */

import { mkdirSync, readFileSync, renameSync, watch, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";

/** Also the key of the status, which a footer may put first while the model is of this provider. */
const PROVIDER = "openai-codex";

/** A window of a limit, as Codex tells it: the percent used, and when it resets, in seconds. */
interface Window {
	used_percent: number;
	window_minutes?: number;
	reset_at?: number;
}

interface Limits {
	primary?: Window | null;
	secondary?: Window | null;
}

// Every Pi of the machine shares the last limits that one of them learned.
const folder = () => join(getAgentDir(), "codex-limits");
const file = () => join(folder(), "limits.json");

function read(): Limits | undefined {
	try {
		return JSON.parse(readFileSync(file(), "utf8"));
	} catch {
		return undefined;
	}
}

function save(limits: Limits) {
	mkdirSync(folder(), { recursive: true });
	// Another Pi may read the file while this one writes it.
	writeFileSync(`${file()}.${process.pid}`, JSON.stringify(limits));
	renameSync(`${file()}.${process.pid}`, file());
}

/** A time within the week to come, as each limit resets within a week. */
const when = (seconds: number) =>
	new Date(seconds * 1000).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export default function (pi: ExtensionAPI) {
	let ctx: ExtensionContext | undefined;
	let provider: string | undefined;
	let stop: (() => void) | undefined;

	/** Show the percent used of each window, the shortest first, a window that reset since counting as empty, or when
	 * the limit resets once a window is full. While the model is of openai-codex, a bar of the fullest window follows the
	 * name in bold. */
	function show() {
		if (!ctx) return;
		const { ui } = ctx;
		const usable = ctx.modelRegistry.getAvailable().some((model) => model.provider === PROVIDER);
		const limits = usable ? read() : undefined;
		if (!limits) return ui.setStatus(PROVIDER, undefined);
		const now = Date.now() / 1000;
		const windows = [limits.primary, limits.secondary]
			.filter((window): window is Window => !!window)
			.sort((a, b) => (a.window_minutes ?? 0) - (b.window_minutes ?? 0))
			.map((window) => ({ ...window, used_percent: (window.reset_at ?? Infinity) > now ? window.used_percent : 0 }));
		const used = Math.max(0, ...windows.map((window) => window.used_percent));
		const full = windows.filter((window) => window.used_percent >= 100).map((window) => window.reset_at ?? 0);
		const until = Math.max(0, ...full);
		const { theme } = ui;
		const tone = used >= 85 ? "error" : used >= 60 ? "warning" : "success";
		const active = provider === PROVIDER;
		const label = active ? theme.bold(theme.fg("text", "codex")) : theme.fg("dim", "codex");
		const value = until
			? theme.fg("error", when(until))
			: theme.fg(tone, `${windows.map((window) => Math.round(window.used_percent)).join("/") || 0}%`);
		const cells = Math.round(Math.min(100, used) / 12.5);
		const bar = theme.fg(tone, "━".repeat(cells)) + theme.fg("borderMuted", "━".repeat(8 - cells));
		ui.setStatus(PROVIDER, active ? `${label} ${bar} ${value}` : `${label} ${value}`);
	}

	pi.on("session_start", async (_event, context) => {
		ctx = context;
		provider = ctx.model?.provider;
		show();
		// Other Pis learn of the limits too, and a window that resets empties.
		stop?.();
		mkdirSync(folder(), { recursive: true });
		const watcher = watch(folder(), show);
		const minute = setInterval(show, 60_000);
		stop = () => (watcher.close(), clearInterval(minute));
	});
	pi.on("model_select", async (event) => {
		provider = event.model.provider;
		show();
	});
	pi.on("provider_stream_event", async (event) => {
		const data = event.data as { type?: string; rate_limits?: Limits } | undefined;
		if (event.provider !== PROVIDER || data?.type !== "codex.rate_limits" || !data.rate_limits) return;
		const { primary, secondary } = data.rate_limits;
		save({ primary, secondary });
		show();
	});
	pi.on("session_shutdown", async () => {
		stop?.();
		stop = undefined;
		ctx = undefined;
	});
}
