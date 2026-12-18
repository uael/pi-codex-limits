/**
 * The share of its Codex limits that the ChatGPT subscription used, in Pi's footer while the model is one of
 * openai-codex. Each reply of Codex tells its limits in a `codex.rate_limits` event, so no request is made for them.
 */

import { mkdirSync, readFileSync, renameSync, watch, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";

const PROVIDER = "openai-codex";
const KEY = "codex-limits";

/** A window of a limit, as Codex tells it: the percent used, and when it resets, in seconds. */
interface Window {
	used_percent: number;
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
	let ui: ExtensionContext["ui"] | undefined;
	let provider: string | undefined;
	let stop: (() => void) | undefined;

	/** Show the percent used of the fullest window, a window that reset since counting as empty. */
	function show() {
		if (!ui) return;
		const limits = provider === PROVIDER ? read() : undefined;
		if (!limits) return ui.setStatus(KEY, undefined);
		const now = Date.now() / 1000;
		const live = [limits.primary, limits.secondary].filter(
			(window): window is Window => !!window && (window.reset_at ?? Infinity) > now,
		);
		const used = Math.max(0, ...live.map((window) => window.used_percent));
		const full = live.filter((window) => window.used_percent >= 100).map((window) => window.reset_at ?? 0);
		const { theme } = ui;
		const label = theme.fg("dim", "codex");
		const tone = used >= 85 ? "error" : used >= 60 ? "warning" : "success";
		const until = full.length && Math.max(...full) ? theme.fg("dim", ` until ${when(Math.max(...full))}`) : "";
		ui.setStatus(KEY, `${label} ${theme.fg(tone, `${Math.round(used)}%`)}${until}`);
	}

	pi.on("session_start", async (_event, ctx) => {
		ui = ctx.ui;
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
		save({ primary: data.rate_limits.primary, secondary: data.rate_limits.secondary });
		show();
	});
	pi.on("session_shutdown", async () => {
		stop?.();
		stop = undefined;
		ui = undefined;
	});
}
