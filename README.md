# YouTube Learning Helper (Chrome Extension)

A Chrome extension MVP that detects the current YouTube video's topic and collects trusted learning resources in:
- English (always)
- A user-selected language (Arabic by default)

## Features

- Works on YouTube watch pages.
- Language selection from popup.
- Configurable AI API endpoint, model, and key.
- Trusted-domain filtering to improve quality.
- Returns concise summaries with links.

## Setup

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and choose this folder.
4. Open extension **Options** and set:
   - API key
   - API endpoint (default: `https://api.openai.com/v1/responses`)
   - Model (default: `gpt-4.1-mini`)

## Usage

1. Open a YouTube video page (URL with `/watch?v=`).
2. Click the extension icon.
3. Pick your preferred language.
4. Click **Collect Resources**.

## Notes

- The extension currently uses the video title as the topic signal.
- API key is stored in Chrome sync storage for MVP simplicity.
- You can adjust trusted domains in Options.
- If your provider returns `404` on a base path, set a full endpoint such as `.../chat/completions` or `.../responses`.
