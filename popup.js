const languageSelect = document.getElementById("language");
const collectBtn = document.getElementById("collectBtn");
const optionsBtn = document.getElementById("optionsBtn");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");

init().catch((error) => setStatus(error.message, true));

async function init() {
  const { selectedLanguage = "Arabic" } = await chrome.storage.sync.get(["selectedLanguage"]);
  languageSelect.value = selectedLanguage;
}

languageSelect.addEventListener("change", async () => {
  await chrome.storage.sync.set({ selectedLanguage: languageSelect.value });
});

optionsBtn.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

collectBtn.addEventListener("click", async () => {
  try {
    resultsEl.innerHTML = "";
    setStatus("Detecting current YouTube video topic...");

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url?.includes("youtube.com/watch")) {
      throw new Error("Open a YouTube watch page first.");
    }

    const contextResp = await chrome.tabs.sendMessage(tab.id, { type: "getVideoContext" });
    if (!contextResp?.ok || !contextResp?.data?.isWatchPage) {
      throw new Error("Could not read video context from this page.");
    }

    setStatus("Collecting resources using AI search...");

    const resourceResp = await chrome.runtime.sendMessage({
      type: "collectResources",
      payload: contextResp.data
    });

    if (!resourceResp?.ok) {
      throw new Error(resourceResp?.error || "Failed to collect resources.");
    }

    renderResults(resourceResp.data.resources || []);
    setStatus(`Found ${resourceResp.data.resources.length} trusted resources.`);
  } catch (error) {
    setStatus(error.message, true);
  }
});

function renderResults(resources) {
  resultsEl.innerHTML = "";

  if (!resources.length) {
    resultsEl.innerHTML = `<div class="resource"><p>No trusted resources found for this topic.</p></div>`;
    return;
  }

  for (const resource of resources) {
    const el = document.createElement("article");
    el.className = "resource";
    el.innerHTML = `
      <h3>${escapeHtml(resource.title || "Untitled")}</h3>
      <div class="meta">${escapeHtml(resource.language || "Unknown language")} • ${escapeHtml(resource.source || "Unknown source")}</div>
      <p>${escapeHtml(resource.summary || "")}</p>
      <a href="${escapeAttribute(resource.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(resource.url || "")}</a>
    `;
    resultsEl.appendChild(el);
  }
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b91c1c" : "#4b5563";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll("`", "&#96;");
}
