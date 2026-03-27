function extractVideoContext() {
  const url = new URL(window.location.href);
  const videoId = url.searchParams.get("v") || "";

  const titleNode = document.querySelector("h1.ytd-watch-metadata yt-formatted-string")
    || document.querySelector("h1.title yt-formatted-string")
    || document.querySelector("meta[name='title']");

  const channelNode = document.querySelector("#owner #channel-name a")
    || document.querySelector("ytd-video-owner-renderer #text a")
    || document.querySelector("link[itemprop='name']");

  const videoTitle = (titleNode?.textContent || titleNode?.getAttribute?.("content") || "").trim();
  const channelName = (channelNode?.textContent || channelNode?.getAttribute?.("content") || "").trim();

  const topic = videoTitle;

  return {
    videoId,
    videoTitle,
    channelName,
    topic,
    pageUrl: window.location.href,
    isWatchPage: url.pathname === "/watch"
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "getVideoContext") {
    sendResponse({ ok: true, data: extractVideoContext() });
    return true;
  }

  return false;
});
