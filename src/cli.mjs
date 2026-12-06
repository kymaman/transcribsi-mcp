#!/usr/bin/env node
/**
 * Transcrib.si CLI
 * Usage:
 *   transcribsi transcribe <file> [--lang auto] [--format txt|srt|vtt|json|docx] [--diarize] [--out <path>]
 *   transcribsi url <url> [--lang auto] [--format txt|srt|vtt|json|docx] [--diarize]
 *   transcribsi status <job_id> [--format txt|srt|vtt|json|docx]
 *   transcribsi formats
 */
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const VERSION = "1.0.0";
const DEFAULT_BASE_URL = "https://transcrib.si/api/v1";
const VALID_FORMATS = ["txt", "srt", "vtt", "json", "docx"];

function printHelp() {
  const text = `transcribsi v${VERSION} - Official CLI for Transcrib.si (https://transcrib.si/docs)

Usage:
  transcribsi transcribe <file> [--lang auto] [--format txt|srt|vtt|json|docx] [--diarize] [--out <path>]
  transcribsi url <url> [--lang auto] [--format txt|srt|vtt|json|docx] [--diarize]
  transcribsi status <job_id> [--format txt|srt|vtt|json|docx]
  transcribsi formats
  transcribsi --help | --version

Options:
  --lang <code>      Language code (e.g. en, es, de, fr, ru) or 'auto' (default: auto)
  --format <fmt>     Output format: txt, srt, vtt, json, docx (default: txt)
  --diarize          Enable speaker diarization (Speaker 1, Speaker 2)
  --out <path>       Save transcript output directly to a local file
  -h, --help         Show this help message
  -v, --version      Show CLI version

Environment:
  TRANSCRIBSI_API_KEY   Required API key (get yours at https://transcrib.si/docs)
  TRANSCRIBSI_API_URL   Optional API base URL override (default: ${DEFAULT_BASE_URL})
`;
  process.stdout.write(text);
}

function parseFlags(argv) {
  const positional = [];
  const flags = {
    lang: "auto",
    format: "txt",
    diarize: false,
    out: "",
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--lang" && argv[i + 1]) {
      flags.lang = argv[++i];
    } else if (arg === "--format" && argv[i + 1]) {
      flags.format = argv[++i];
    } else if (arg === "--out" && argv[i + 1]) {
      flags.out = argv[++i];
    } else if (arg === "--diarize") {
      flags.diarize = true;
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (!VALID_FORMATS.includes(flags.format)) {
    throw new Error(`Invalid --format '${flags.format}'. Allowed: ${VALID_FORMATS.join(", ")}`);
  }

  return { positional, flags };
}

function getConfig() {
  const apiKey = (process.env.TRANSCRIBSI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "Missing TRANSCRIBSI_API_KEY environment variable. Get your key at https://transcrib.si/docs",
    );
  }
  const baseUrl = (process.env.TRANSCRIBSI_API_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  return { apiKey, baseUrl };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    printHelp();
    return;
  }
  if (args.includes("-v") || args.includes("--version")) {
    process.stdout.write(`transcribsi ${VERSION}\n`);
    return;
  }

  const command = args[0];
  const rest = args.slice(1);

  if (command === "formats") {
    process.stdout.write(
      JSON.stringify(
        {
          input_formats: ["mp3", "wav", "m4a", "ogg", "opus", "flac", "aac", "webm", "mp4", "mov", "mkv"],
          export_formats: VALID_FORMATS,
          languages: "99+ languages (auto-detect supported)",
        },
        null,
        2,
      ) + "\n",
    );
    return;
  }

  const { positional, flags } = parseFlags(rest);
  const { apiKey, baseUrl } = getConfig();

  if (command === "transcribe") {
    const filePath = positional[0];
    if (!filePath) {
      throw new Error("Usage: transcribsi transcribe <file> [--lang auto] [--format txt|srt|vtt|json|docx]");
    }
    const resolved = path.resolve(filePath);
    const info = await stat(resolved);
    if (!info.isFile()) throw new Error(`Not a file: ${resolved}`);

    const bytes = await readFile(resolved);
    const form = new FormData();
    form.append("file", new Blob([bytes]), path.basename(resolved));
    form.append("language", flags.lang);
    form.append("format", flags.format);
    form.append("diarize", flags.diarize ? "true" : "false");

    const resp = await fetch(`${baseUrl}/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    const text = await resp.text();
    if (!resp.ok) throw new Error(`API error (${resp.status}): ${text.slice(0, 300)}`);

    if (flags.out) {
      const outPath = path.resolve(flags.out);
      await writeFile(outPath, text, "utf-8");
      process.stdout.write(`Saved transcript to ${outPath}\n`);
    } else {
      process.stdout.write(text + "\n");
    }
    return;
  }

  if (command === "url") {
    const mediaUrl = positional[0];
    if (!mediaUrl) throw new Error("Usage: transcribsi url <url> [--lang auto] [--format txt|srt|vtt|json|docx]");
    const resp = await fetch(`${baseUrl}/transcriptions/url`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: mediaUrl,
        language: flags.lang,
        format: flags.format,
        diarize: flags.diarize,
      }),
    });
    const text = await resp.text();
    if (!resp.ok) throw new Error(`API error (${resp.status}): ${text.slice(0, 300)}`);
    process.stdout.write(text + "\n");
    return;
  }

  if (command === "status") {
    const jobId = positional[0];
    if (!jobId) throw new Error("Usage: transcribsi status <job_id> [--format txt|srt|vtt|json|docx]");
    const resp = await fetch(
      `${baseUrl}/transcriptions/${encodeURIComponent(jobId)}?format=${encodeURIComponent(flags.format)}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      },
    );
    const text = await resp.text();
    if (!resp.ok) throw new Error(`API error (${resp.status}): ${text.slice(0, 300)}`);
    process.stdout.write(text + "\n");
    return;
  }

  throw new Error(`Unknown command: ${command}. Run 'transcribsi --help' for usage.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
