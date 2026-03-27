const fields = {
  apiKey: document.getElementById("apiKey"),
  apiBaseUrl: document.getElementById("apiBaseUrl"),
  model: document.getElementById("model"),
  maxResources: document.getElementById("maxResources"),
  trustedDomains: document.getElementById("trustedDomains")
};

const statusEl = document.getElementById("status");
const saveBtn = document.getElementById("saveBtn");

void load();

saveBtn.addEventListener("click", async () => {
  const trustedDomains = fields.trustedDomains.value
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);

  const data = {
    apiKey: fields.apiKey.value.trim(),
    apiBaseUrl: fields.apiBaseUrl.value.trim(),
    model: fields.model.value.trim(),
    maxResources: Number(fields.maxResources.value) || 8,
    trustedDomains
  };

  await chrome.storage.sync.set(data);
  setStatus("Settings saved.");
});

async function load() {
  const saved = await chrome.storage.sync.get([
    "apiKey",
    "apiBaseUrl",
    "model",
    "maxResources",
    "trustedDomains"
  ]);

  fields.apiKey.value = saved.apiKey || "";
  fields.apiBaseUrl.value = saved.apiBaseUrl || "https://api.openai.com/v1/responses";
  fields.model.value = saved.model || "gpt-4.1-mini";
  fields.maxResources.value = String(saved.maxResources || 8);
  fields.trustedDomains.value = (saved.trustedDomains || []).join(", ");
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b91c1c" : "#0f766e";
}
