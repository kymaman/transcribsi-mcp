#!/usr/bin/env node
/**
 * Official Transcrib.si MCP Server (zero-dependency JSON-RPC 2.0 over stdio).
 * Docs: https://transcrib.si/docs
 */
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";

const SERVER_INFO = {
  name: "transcribsi-mcp",
  version: "1.0.0",
};

const PROTOCOL_VERSION = "2024-11-05";
const DEFAULT_BASE_URL = "https://transcrib.si/api/v1";
const SUPPORTED_EXPORT_FORMATS = ["txt", "srt", "vtt", "json", "docx"];
const SUPPORTED_INPUT_FORMATS = [
  "mp3",
  "wav",
  "m4a",
  "ogg",
  "opus",
  "flac",
  "aac",
  "webm",
  "mp4",
  "mov",
  "mkv",
];

function getBaseUrl() {
  const raw = (process.env.TRANSCRIBSI_API_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  const parsed = new URL(raw);
  const isLoopback =
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "::1" ||
    parsed.hostname === "localhost";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) {
    throw new Error("TRANSCRIBSI_API_URL must use https:// (or loopback http:// for local testing).");
  }
  return parsed.toString().replace(/\/+$/, "");
}

function getApiKey() {
  const key = (process.env.TRANSCRIBSI_API_KEY || "").trim();
  if (!key) {
    throw new Error(
      "Missing TRANSCRIBSI_API_KEY environment variable. Get your API key at https://transcrib.si/docs",
    );
  }
  return key;
}

async function apiRequest(endpoint, { method = "GET", headers = {}, body, timeoutMs = 60_000 } = {}) {
  const baseUrl = getBaseUrl();
  const apiKey = getApiKey();
  const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : "/" + endpoint}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        ...headers,
      },
      body,
      signal: controller.signal,
    });

    const contentType = resp.headers.get("content-type") || "";
    if (!resp.ok) {
      let detail = `HTTP ${resp.status}`;
      try {
        const errBody = contentType.includes("application/json")
          ? await resp.json()
          : await resp.text();
        if (typeof errBody === "string" && errBody.trim()) {
          detail = errBody.trim().slice(0, 300);
        } else if (errBody && (errBody.error || errBody.message)) {
          detail = String(errBody.message || errBody.error);
        }
      } catch {
        // Ignore error body parse failures
      }
      throw new Error(`Transcrib.si API error (${resp.status}): ${detail}`);
    }

    if (contentType.includes("application/json")) {
      return await resp.json();
    }
    return { content_type: contentType, text: await resp.text() };
  } finally {
    clearTimeout(timer);
  }
}

const TOOLS = [
  {
    name: "transcribe_audio",
    description:
      "Upload a local audio or video file to Transcrib.si for multilingual transcription (99+ languages, Whisper + speaker diarization).",
    inputSchema: {
      type: "object",
      properties: {
        file_path: {
          type: "string",
          description: "Absolute or relative path to the local audio/video file.",
        },
        language: {
          type: "string",
          description: "ISO-639-1 language code (e.g. en, es, de, fr, ru) or 'auto' for auto-detection.",
          default: "auto",
        },
        format: {
          type: "string",
          enum: SUPPORTED_EXPORT_FORMATS,
          description: "Desired output format: txt, srt, vtt, json, or docx.",
          default: "txt",
        },
        diarize: {
          type: "boolean",
          description: "Enable speaker diarization (Speaker 1, Speaker 2 labels).",
          default: false,
        },
      },
      required: ["file_path"],
    },
  },
  {
    name: "transcribe_url",
    description:
      "Submit a public audio or video URL to Transcrib.si for transcription with optional speaker diarization.",
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Public HTTP/HTTPS URL of the audio or video file.",
        },
        language: {
          type: "string",
          description: "ISO-639-1 language code or 'auto'.",
          default: "auto",
        },
        format: {
          type: "string",
          enum: SUPPORTED_EXPORT_FORMATS,
          description: "Desired output format: txt, srt, vtt, json, or docx.",
          default: "txt",
        },
        diarize: {
          type: "boolean",
          description: "Enable speaker diarization.",
          default: false,
        },
      },
      required: ["url"],
    },
  },
  {
    name: "get_transcript_status",
    description:
      "Check the status of a Transcrib.si transcription job and retrieve the completed transcript.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: {
          type: "string",
          description: "Transcription job ID returned by transcribe_audio or transcribe_url.",
        },
        format: {
          type: "string",
          enum: SUPPORTED_EXPORT_FORMATS,
          description: "Optional output format override when fetching the completed transcript.",
        },
      },
      required: ["job_id"],
    },
  },
  {
    name: "list_formats",
    description:
      "List supported audio/video input formats, transcript export formats (txt, srt, vtt, json, docx), and language support.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

async function handleToolCall(name, args = {}) {
  if (name === "list_formats") {
    return {
      input_formats: SUPPORTED_INPUT_FORMATS,
      export_formats: SUPPORTED_EXPORT_FORMATS,
      languages: "99+ languages with automatic language detection (language='auto')",
      features: ["whisper-large-v3", "speaker-diarization", "timestamps", "subtitles-srt-vtt", "docx-export"],
      docs_url: "https://transcrib.si/docs",
    };
  }

  if (name === "transcribe_audio") {
    const filePath = String(args.file_path || "").trim();
    if (!filePath) throw new Error("file_path is required.");
    const language = String(args.language || "auto").trim();
    const format = String(args.format || "txt").trim();
    const diarize = Boolean(args.diarize);

    if (!SUPPORTED_EXPORT_FORMATS.includes(format)) {
      throw new Error(`Unsupported format '${format}'. Use one of: ${SUPPORTED_EXPORT_FORMATS.join(", ")}`);
    }

    const resolved = path.resolve(filePath);
    const info = await stat(resolved);
    if (!info.isFile()) throw new Error("file_path must point to a regular file.");

    const bytes = await readFile(resolved);
    const form = new FormData();
    form.append("file", new Blob([bytes]), path.basename(resolved));
    form.append("language", language);
    form.append("format", format);
    form.append("diarize", diarize ? "true" : "false");

    return await apiRequest("/transcriptions", {
      method: "POST",
      body: form,
      timeoutMs: 120_000,
    });
  }

  if (name === "transcribe_url") {
    const mediaUrl = String(args.url || "").trim();
    if (!mediaUrl) throw new Error("url is required.");
    new URL(mediaUrl);
    const language = String(args.language || "auto").trim();
    const format = String(args.format || "txt").trim();
    const diarize = Boolean(args.diarize);

    if (!SUPPORTED_EXPORT_FORMATS.includes(format)) {
      throw new Error(`Unsupported format '${format}'. Use one of: ${SUPPORTED_EXPORT_FORMATS.join(", ")}`);
    }

    return await apiRequest("/transcriptions/url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: mediaUrl, language, format, diarize }),
    });
  }

  if (name === "get_transcript_status") {
    const jobId = String(args.job_id || "").trim();
    if (!jobId) throw new Error("job_id is required.");
    const qs = new URLSearchParams();
    if (args.format) {
      const format = String(args.format).trim();
      if (!SUPPORTED_EXPORT_FORMATS.includes(format)) {
        throw new Error(`Unsupported format '${format}'. Use one of: ${SUPPORTED_EXPORT_FORMATS.join(", ")}`);
      }
      qs.set("format", format);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return await apiRequest(`/transcriptions/${encodeURIComponent(jobId)}${suffix}`, {
      method: "GET",
    });
  }

  throw new Error(`Unknown tool: ${name}`);
}

function writeMessage(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function sendResult(id, result) {
  writeMessage({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  writeMessage({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleRequest(msg) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    if (msg && msg.id !== undefined) {
      sendError(msg.id, -32600, "Invalid JSON-RPC 2.0 request.");
    }
    return;
  }

  const { id, method, params } = msg;

  // Notifications (no id) do not receive a response.
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === "initialize") {
      sendResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {
          tools: {},
        },
        serverInfo: SERVER_INFO,
      });
      return;
    }

    if (method === "ping") {
      sendResult(id, {});
      return;
    }

    if (method === "tools/list") {
      sendResult(id, { tools: TOOLS });
      return;
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      try {
        const result = await handleToolCall(toolName, toolArgs);
        sendResult(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        });
      } catch (err) {
        sendResult(id, {
          isError: true,
          content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
        });
      }
      return;
    }

    sendError(id, -32601, `Method not found: ${method}`);
  } catch (err) {
    sendError(id, -32603, err instanceof Error ? err.message : String(err));
  }
}

export function startStdioServer() {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      sendError(null, -32700, "Parse error: invalid JSON.");
      return;
    }
    handleRequest(parsed).catch((err) => {
      console.error("Unhandled MCP error:", err);
    });
  });
}

if (process.env.TRANSCRIBSI_MCP_NO_AUTOSTART !== "1") {
  startStdioServer();
}
