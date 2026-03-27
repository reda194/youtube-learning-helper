const DEFAULT_SETTINGS = {
  apiBaseUrl: "https://api.openai.com/v1/responses",
  apiKey: "",
  model: "gpt-4.1-mini",
  selectedLanguage: "Arabic",
  trustedDomains: [
    "wikipedia.org",
    "coursera.org",
    "edx.org",
    "khanacademy.org",
    "mit.edu",
    "stanford.edu",
    "arxiv.org",
    "britannica.com"
  ],
  maxResources: 8
};

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const next = { ...DEFAULT_SETTINGS, ...existing };
  await chrome.storage.sync.set(next);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "collectResources") {
    void handleCollectResources(message.payload)
      .then((result) => sendResponse({ ok: true, data: result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  return false;
});

async function handleCollectResources(payload) {
  const settings = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const config = { ...DEFAULT_SETTINGS, ...settings };

  if (!config.apiKey) {
    throw new Error("API key is not set. Open extension options and add your key.");
  }

  const preferred = (config.selectedLanguage || "Arabic").trim();
  const languages = preferred.toLowerCase() === "english"
    ? ["English"]
    : ["English", preferred];

  const topic = payload?.topic?.trim();
  if (!topic) {
    throw new Error("Could not determine the current video topic.");
  }

  const prompt = buildPrompt({
    topic,
    videoTitle: payload.videoTitle,
    channelName: payload.channelName,
    languages,
    trustedDomains: config.trustedDomains,
    maxResources: Number(config.maxResources) || 8
  });

  const data = await callProviderWithFallback(config, prompt);
  const content = extractAnyOutputText(data);
  const parsed = JSON.parse(content);

  const filtered = (parsed.resources || [])
    .filter((r) => isValidHttpUrl(r.url))
    .filter((r) => isTrustedDomain(r.url, config.trustedDomains))
    .slice(0, Number(config.maxResources) || 8);

  return {
    topic,
    languages,
    resources: filtered
  };
}

async function callProviderWithFallback(config, prompt) {
  const endpoints = buildEndpointCandidates(config.apiBaseUrl);
  const errors = [];

  for (const endpoint of endpoints) {
    const mode = detectEndpointMode(endpoint);
    try {
      const data = await requestProvider({
        endpoint,
        mode,
        apiKey: config.apiKey,
        model: config.model,
        prompt
      });
      return data;
    } catch (error) {
      errors.push(`[${mode}] ${endpoint} -> ${error.message}`);
    }
  }

  throw new Error(
    `All API endpoint attempts failed. ${errors.join(" | ")}`
  );
}

function buildEndpointCandidates(raw) {
  const base = String(raw || "").trim().replace(/\/+$/, "");
  if (!base) return [];

  const hasResponses = /\/responses$/i.test(base);
  const hasChat = /\/chat\/completions$/i.test(base);
  if (hasResponses || hasChat) {
    return [base];
  }

  return [base, `${base}/responses`, `${base}/chat/completions`];
}

function detectEndpointMode(endpoint) {
  if (/\/chat\/completions$/i.test(endpoint)) return "chat_completions";
  return "responses";
}

async function requestProvider({ endpoint, mode, apiKey, model, prompt }) {
  const body = mode === "chat_completions"
    ? {
      model,
      messages: [
        {
          role: "system",
          content: "Return strict JSON only. No markdown."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: 0.2
    }
    : {
      model,
      input: prompt,
      text: {
        format: {
          type: "json_schema",
          name: "resource_list",
          schema: {
            type: "object",
            properties: {
              resources: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    url: { type: "string" },
                    language: { type: "string" },
                    source: { type: "string" },
                    summary: { type: "string" }
                  },
                  required: ["title", "url", "language", "source", "summary"],
                  additionalProperties: false
                }
              }
            },
            required: ["resources"],
            additionalProperties: false
          }
        }
      }
    };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const details = await safeText(response);
    throw new Error(`HTTP ${response.status}: ${details}`);
  }

  return response.json();
}

function buildPrompt({ topic, videoTitle, channelName, languages, trustedDomains, maxResources }) {
  return [
    "You are a research assistant.",
    `Find up to ${maxResources} high-quality educational resources about the topic below.`,
    "Focus on trusted and authoritative sources.",
    `Topic: ${topic}`,
    `Video title context: ${videoTitle || "N/A"}`,
    `Channel context: ${channelName || "N/A"}`,
    `Required languages: ${languages.join(", ")}`,
    `Preferred trusted domains (prioritize these when possible): ${trustedDomains.join(", ")}`,
    "Return JSON only, matching the provided schema.",
    "Ensure each resource has a concise summary (1-2 sentences)."
  ].join("\n");
}

function extractAnyOutputText(response) {
  if (typeof response?.output_text === "string" && response.output_text.trim()) {
    return response.output_text;
  }

  const chatContent = response?.choices?.[0]?.message?.content;
  if (typeof chatContent === "string" && chatContent.trim()) {
    return normalizeJsonBlock(chatContent);
  }
  if (Array.isArray(chatContent)) {
    const textFromParts = chatContent
      .map((p) => (typeof p?.text === "string" ? p.text : ""))
      .join("\n")
      .trim();
    if (textFromParts) {
      return normalizeJsonBlock(textFromParts);
    }
  }

  const parts = response?.output || [];
  for (const item of parts) {
    if (!item?.content) continue;
    for (const c of item.content) {
      if (c?.type === "output_text" && c?.text) {
        return c.text;
      }
      if (c?.type === "text" && c?.text) {
        return normalizeJsonBlock(c.text);
      }
    }
  }

  throw new Error("No parseable output text returned by provider.");
}

function normalizeJsonBlock(text) {
  const clean = String(text || "").trim();
  if (clean.startsWith("```")) {
    return clean
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();
  }
  return clean;
}

function isValidHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function isTrustedDomain(url, trustedDomains) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return trustedDomains.some((domain) => {
      const d = String(domain || "").trim().toLowerCase();
      return d && (host === d || host.endsWith(`.${d}`));
    });
  } catch {
    return false;
  }
}

async function safeText(response) {
  try {
    return await response.text();
  } catch {
    return "Unknown API error";
  }
}
