// bridge.js - Content script for WatchParty Remote Control Bridge
console.log("[WatchParty Extension] Bridge content script initialized.");

// Set sync DOM dataset attribute so the web app detects extension immediately without waiting
try {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.watchpartyExtension = "true";
  }
} catch (e) {}

function notifyReady() {
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.watchpartyExtension = "true";
    }
  } catch (e) {}

  window.postMessage({
    source: "WATCHPARTY_EXTENSION",
    type: "EXT_READY",
    version: "1.0.0"
  }, "*");

  try {
    window.dispatchEvent(new CustomEvent("watchparty_extension_ready", { detail: { version: "1.0.0" } }));
  } catch (e) {}
}

// 1. Post EXT_READY immediately on script injection
notifyReady();

// 2. Post EXT_READY periodically while tab is active
setInterval(notifyReady, 2000);

// 3. Listen for direct DOM query ping
window.addEventListener("watchparty_ping_extension", notifyReady);

// Listen for messages from the WatchParty web application
window.addEventListener("message", (event) => {
  // Only accept messages from the current window
  if (event.source !== window || !event.data) return;

  if (event.data.source === "WATCHPARTY_HOST") {
    if (event.data.type === "PING_EXT") {
      notifyReady();
    } else if (event.data.type === "MEDIA_ACTION") {
      const { action, value } = event.data;
      console.log("[WatchParty Extension Bridge] Forwarding MEDIA_ACTION:", action, value);
      chrome.runtime.sendMessage({
        type: "MEDIA_ACTION",
        action,
        value
      }, (response) => {
        if (chrome.runtime.lastError) {
          console.warn("[WatchParty Extension Bridge] Send error:", chrome.runtime.lastError.message);
        } else if (response) {
          console.log("[WatchParty Extension Bridge] Response:", response);
          window.postMessage({
            source: "WATCHPARTY_EXTENSION",
            type: "MEDIA_ACTION_RESULT",
            action,
            result: response
          }, "*");
        }
      });
    }
  }
});
