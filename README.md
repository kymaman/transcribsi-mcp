# Transcrib.si MCP Server & CLI (`transcribsi-mcp`)

**Official Model Context Protocol (MCP) server and command-line tool for [Transcrib.si](https://transcrib.si)**, built for fast multilingual audio and video transcription across **99+ languages** with Whisper accuracy, speaker diarization, and clean exports (`TXT`, `SRT`, `VTT`, `JSON`, `DOCX`).

Connect audio and video transcription directly to **Claude Desktop**, **Cursor**, **Windsurf**, **OpenCode**, **Claude Code**, or your terminal pipelines with zero external dependencies.

- Documentation & API keys: [`https://transcrib.si/docs`](https://transcrib.si/docs)
- Pricing & Unlimited Pro plan: [`https://transcrib.si/pricing`](https://transcrib.si/pricing)
- Side-by-side comparison vs TurboScribe: [`https://transcrib.si/vs/turboscribe`](https://transcrib.si/vs/turboscribe)

## Highlights

- **99+ languages with auto-detection:** Transcribe English, Spanish, German, French, Russian, Japanese, Portuguese, and mixed-language audio without manual model tuning.
- **Speaker diarization & timestamps:** Identify multiple speakers (`Speaker 1`, `Speaker 2`) and export frame-accurate subtitles (`SRT`, `VTT`), structured `JSON`, `DOCX`, or plain `TXT`.
- **Zero-dependency Node.js MCP server & CLI:** Runs on Node.js 18+ via `npx` with no native build tools or Python GPU stack required.
- **Built for AI agents and batch automation:** Use the MCP stdio server inside your IDE or call `transcribsi transcribe` in CI/CD and shell scripts.

## Pricing & Comparison vs TurboScribe

Full breakdown: [`https://transcrib.si/pricing`](https://transcrib.si/pricing) and [`https://transcrib.si/vs/turboscribe`](https://transcrib.si/vs/turboscribe).

| Feature / Tier | Transcrib.si | TurboScribe |
|---|---|---|
| **Free tier** | 3 files/day, up to 30 min each | 3 files/day, up to 30 min each |
| **Pro Unlimited (Annual)** | **$9/mo** (unlimited transcription) | $10/mo |
| **Pro Unlimited (Monthly)** | **$12/mo** (unlimited transcription) | $20/mo |
| **Developer API & MCP** | **From $0.004/min** + official MCP server & CLI | No official MCP server |
| **Languages** | 99+ languages + auto-detect | 98+ languages |
| **Export formats** | `TXT`, `SRT`, `VTT`, `JSON`, `DOCX` | `TXT`, `SRT`, `VTT`, `DOCX`, `PDF` |
| **Speaker diarization** | Included | Included |

## Quickstart

1. Get your API key at [`https://transcrib.si/docs`](https://transcrib.si/docs).
2. Set `TRANSCRIBSI_API_KEY` in your shell or MCP client config.

### CLI Quickstart

```bash
export TRANSCRIBSI_API_KEY="tsi_live_your_api_key"

# Transcribe a local audio or video file (auto language, plain text)
npx -y --package transcribsi-mcp transcribsi transcribe ./interview.mp3

# Generate SRT subtitles in English with speaker diarization
npx -y --package transcribsi-mcp transcribsi transcribe ./podcast.mp4 --lang en --format srt --diarize --out ./podcast.srt

# Check job status or inspect supported formats
npx -y --package transcribsi-mcp transcribsi status job_12345 --format json
npx -y --package transcribsi-mcp transcribsi formats
```

Or install globally:

```bash
npm install -g transcribsi-mcp
transcribsi transcribe ./meeting.m4a --lang auto --format docx --out ./meeting.docx
```

## MCP Configuration

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "transcribsi": {
      "command": "npx",
      "args": ["-y", "transcribsi-mcp"],
      "env": {
        "TRANSCRIBSI_API_KEY": "YOUR_TRANSCRIBSI_API_KEY"
      }
    }
  }
}
```

### Cursor / Windsurf (`mcp.json`)

```json
{
  "mcpServers": {
    "transcribsi": {
      "command": "npx",
      "args": ["-y", "transcribsi-mcp"],
      "env": {
        "TRANSCRIBSI_API_KEY": "YOUR_TRANSCRIBSI_API_KEY"
      }
    }
  }
}
```

### OpenCode (`opencode.json`)

```json
{
  "mcp": {
    "transcribsi": {
      "type": "local",
      "command": ["npx", "-y", "transcribsi-mcp"],
      "environment": {
        "TRANSCRIBSI_API_KEY": "{env:TRANSCRIBSI_API_KEY}"
      }
    }
  }
}
```

### Local Clone Setup

```bash
git clone https://github.com/kymaman/transcribsi-mcp.git
cd transcribsi-mcp
node src/cli.mjs --help
TRANSCRIBSI_API_KEY="tsi_live_your_api_key" node src/index.mjs
```

## Available MCP Tools (4)

| Tool | Description |
|---|---|
| `transcribe_audio` | Upload a local audio or video file (`mp3`, `wav`, `m4a`, `mp4`, `mov`, etc.) with `language`, `format` (`txt`/`srt`/`vtt`/`json`/`docx`), and optional `diarize` |
| `transcribe_url` | Submit a public audio or video URL for transcription with optional speaker diarization |
| `get_transcript_status` | Poll a job ID and fetch the finished transcript in your chosen format |
| `list_formats` | Inspect supported input media formats, export formats, and language auto-detection capabilities |

## Environment Variables

- `TRANSCRIBSI_API_KEY`: Required API key for authenticated transcription requests.
- `TRANSCRIBSI_API_URL`: Optional API base URL override (defaults to `https://transcrib.si/api/v1`).

## Links

- Web App: [`https://transcrib.si`](https://transcrib.si)
- API & MCP Docs: [`https://transcrib.si/docs`](https://transcrib.si/docs)
- Pricing: [`https://transcrib.si/pricing`](https://transcrib.si/pricing)
- Transcrib.si vs TurboScribe: [`https://transcrib.si/vs/turboscribe`](https://transcrib.si/vs/turboscribe)
- Telegram Bot: [`@transcribsi_bot`](https://t.me/transcribsi_bot)

## License

MIT
