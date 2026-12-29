// fireworks.mjs — the sounds of the rockets on Spectacles, made in ElevenLabs (hub CLAUDE.md §9). Shorter kin of
// before_the_ice/tools/audio/eleven.mjs, whose header explains the ways of it.
//
//   node tools/audio/fireworks.mjs           every sound, from the arcade's folder
//   node tools/audio/fireworks.mjs --quota   only the month's credits, used and allowed
//
// A take costs credits (10 a second) and never comes back the same twice, so one is asked for only when it is missing
// from tools/audio/media/ (git ignores it); the .m4a in audio/ is the copy of record. The key is in
// ~/.config/elevenlabs.env and this script never reads it: a bash child sources it and runs the CLI.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TAKES = path.join(ROOT, "tools/audio/media");
const ENV_FILE = path.join(os.homedir(), ".config/elevenlabs.env");

// name: [seconds, loudest 400 ms in LUFS, prompt]
const CUES = {
  "rocket-launch": [2, -23, "A single firework rocket launching from a tube: a dull thump of the lift charge, then a rising airy whoosh and a thin whistle climbing away into the sky, fading. No explosion. Outdoors, clean, no crowd, no music."],
  "rocket-boom": [2.5, -18, "One big firework shell bursting high in the sky: a deep round boom, warm and soft at the edges, with a long rolling echo over open air. No crackle, no crowd, no music."],
  "rocket-crackle": [3, -24, "Firework crackle: hundreds of tiny bright glittering pops scattered across the night sky, dense at first and thinning out to a last few. No boom, no crowd, no music."],
  "rocket-fountain": [5, -30, "A firework fountain on the ground: a steady, soft, sizzling shower of sparks, gently fizzing, then dying away at the end. No bangs, no crowd, no music."],
};

const sourced = (command, env = {}, args = []) =>
  spawnSync("bash", ["-c", `set -a; . "$ENV_FILE"; set +a; exec ${command}`, "eleven", ...args], { env: { ...process.env, ENV_FILE, DO_NOT_TRACK: "1", ...env }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function quota(when) {
  const QUOTA_JS = `fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } })
    .then((r) => r.json()).then((d) => console.log(d.character_count + " of " + d.character_limit)).catch(() => console.log("could not be read"))`;
  console.log(`credits ${when}: ${sourced('node -e "$QUOTA_JS"', { QUOTA_JS }).stdout.trim()}`);
}

function ffmpeg(args) {
  const run = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...args], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Error(run.stderr.slice(-800));
  return run.stderr;
}
const momentary = (file, filter) => Math.max(...[...ffmpeg(["-i", file, "-af", `${filter},apad=pad_dur=0.5,ebur128`, "-f", "null", "-"]).matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => +m[1]));

quota("before");
if (process.argv.includes("--quota")) process.exit();
mkdirSync(TAKES, { recursive: true });
for (const [name, [secs, target, prompt]] of Object.entries(CUES)) {
  const take = path.join(TAKES, `${name}.opus`);
  if (!existsSync(take) || !statSync(take).size) {
    console.log(`asking for ${name} (${secs} s)`);
    const run = sourced('npx -y @elevenlabs/cli@latest "$@"', {}, ["text-to-sound-effects", "convert", "--text", prompt, "--duration-seconds", String(secs), "--model-id", "eleven_text_to_sound_v3", "--prompt-influence", "0.5", "--output-format", "opus_48000_128", "-o", take]);
    if (run.status !== 0) throw new Error(`${name}: ${(run.stdout + run.stderr).slice(-600)}`);
  }
  const trim = "aformat=channel_layouts=mono,silenceremove=start_periods=1:start_threshold=-50dB";
  const out = path.join(ROOT, "audio", `${name}.m4a`);
  // The limiter takes the top off a bang and lowers its loudest 400 ms with it: measure, and give back what it took.
  let gain = target - momentary(take, trim);
  for (let i = 0; i < 5; i++) {
    ffmpeg(["-i", take, "-af", `${trim},volume=${gain.toFixed(2)}dB,alimiter=limit=0.56:attack=2:release=40:level=false,areverse,afade=t=in:d=0.25,areverse`, "-ac", "1", "-ar", "48000", "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", out]);
    const off = target - momentary(out, "anull");
    if (Math.abs(off) < 0.4) break;
    gain += off;
  }
  console.log(`${name.padEnd(16)} gain ${gain.toFixed(1)} dB, now ${momentary(out, "anull").toFixed(1)} LUFS, ${Math.round(statSync(out).size / 1024)} KB`);
}
quota("after (lags a minute)");
