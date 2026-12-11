// background.js - Background service worker for WatchParty Remote Control Bridge
console.log("[WatchParty Extension] Background service worker initialized.");

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === "MEDIA_ACTION") {
    const { action, value } = message;
    const senderTabId = sender?.tab?.id ?? null;
    executeMediaActionOnMediaTab(action, value, senderTabId)
      .then((result) => sendResponse({ success: true, result }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true; // Keep message channel open for async response
  }
});

function isWatchPartyUrl(url) {
  if (!url) return false;
  return (
    (url.includes("localhost") || url.includes("127.0.0.1")) &&
    url.includes("/room/")
  );
}

function isRestrictedUrl(url) {
  if (!url) return true;
  return (
    url.startsWith("chrome://") ||
    url.startsWith("edge://") ||
    url.startsWith("brave://") ||
    url.startsWith("about:") ||
    url.startsWith("chrome-extension://")
  );
}

async function executeMediaActionOnMediaTab(action, value, senderTabId) {
  const allTabs = await chrome.tabs.query({});

  // Exclude the requesting WatchParty tab, other WatchParty room tabs, and restricted internal URLs
  const candidateTabs = allTabs.filter(
    (tab) =>
      tab.id !== senderTabId &&
      tab.url &&
      !isWatchPartyUrl(tab.url) &&
      !isRestrictedUrl(tab.url)
  );

  if (candidateTabs.length === 0) {
    console.warn("[WatchParty Extension] No candidate media tabs found.");
    return { controlled: false, reason: "No candidate tabs" };
  }

  // Prioritize: audible tabs first (actively playing media), then active external tabs, then most recently accessed
  candidateTabs.sort((a, b) => {
    if (Boolean(a.audible) !== Boolean(b.audible)) {
      return a.audible ? -1 : 1;
    }
    if (Boolean(a.active) !== Boolean(b.active)) {
      return a.active ? -1 : 1;
    }
    return (b.lastAccessed || 0) - (a.lastAccessed || 0);
  });

  const executionLogs = [];

  for (const targetTab of candidateTabs) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: targetTab.id, allFrames: true },
        func: injectedMediaController,
        args: [action, value || 0]
      });

      if (results && results.length > 0) {
        for (const frameResult of results) {
          const res = frameResult.result;
          if (res && res.found && res.success) {
            executionLogs.push({
              tabId: targetTab.id,
              frameId: frameResult.frameId,
              title: targetTab.title,
              res
            });
            console.log(
              `[WatchParty Extension] Executed '${action}' on tab ${targetTab.id} (${targetTab.title}), frame ${frameResult.frameId}:`,
              res
            );
            return { controlled: true, tabId: targetTab.id, details: executionLogs };
          }
        }
      }
    } catch (err) {
      executionLogs.push({ tabId: targetTab.id, error: err.message });
    }
  }

  console.warn(`[WatchParty Extension] Action '${action}': no controllable <video> found across ${candidateTabs.length} tabs.`);
  return { controlled: false, details: executionLogs };
}

// Function injected into candidate media tab & all its iframes
function injectedMediaController(action, value) {
  try {
    // Recursively find <video> elements including inside open shadowRoots
    function collectVideos(root, out = []) {
      if (!root) return out;
      const direct = root.querySelectorAll ? root.querySelectorAll("video") : [];
      for (const v of direct) out.push(v);
      const allEls = root.querySelectorAll ? root.querySelectorAll("*") : [];
      for (const el of allEls) {
        if (el.shadowRoot) collectVideos(el.shadowRoot, out);
      }
      return out;
    }

    const allVideos = collectVideos(document);
    // Score videos to select the primary player rather than hidden 0x0 preload/ad videos
    let bestVideo = null;
    let bestScore = -1;
    for (const v of allVideos) {
      let score = 0;
      const rect = v.getBoundingClientRect ? v.getBoundingClientRect() : { width: 0, height: 0 };
      if (!v.paused) score += 100;
      if (v.readyState >= 2) score += 50;
      else if (v.readyState >= 1) score += 25;
      if (Number.isFinite(v.duration) && v.duration > 0) score += 30;
      if (rect.width > 50 && rect.height > 50) score += 20;
      if (v.videoWidth > 0) score += 15;
      if (v.currentSrc || v.src) score += 5;
      if (score > bestScore) {
        bestScore = score;
        bestVideo = v;
      }
    }

    const hasReadyVideo = Boolean(
      bestVideo &&
        (bestVideo.readyState >= 1 ||
          bestVideo.videoWidth > 0 ||
          (Number.isFinite(bestVideo.duration) && bestVideo.duration > 0) ||
          bestVideo.currentSrc)
    );

    function dispatchKey(key, code, keyCode) {
      const target = bestVideo || document.activeElement || document.body || document.documentElement;
      if (!target) return;
      ["keydown", "keyup"].forEach((type) => {
        try {
          target.dispatchEvent(
            new KeyboardEvent(type, {
              key,
              code,
              keyCode,
              which: keyCode,
              bubbles: true,
              cancelable: true,
              composed: true
            })
          );
        } catch (e) {}
      });
    }

    function clickFirst(selectors) {
      const btn = document.querySelector(selectors.join(", "));
      if (btn) {
        try {
          btn.click();
          return true;
        } catch (e) {}
      }
      return false;
    }

    if (action === "play") {
      if (hasReadyVideo) {
        if (bestVideo.paused) {
          const p = bestVideo.play();
          if (p && typeof p.catch === "function") {
            p.catch(() => {
              clickFirst([
                'button[aria-label*="Play" i]',
                'button[title*="Play" i]',
                ".vjs-play-control.vjs-paused",
                ".jw-icon-playback.jw-state-paused",
                ".plyr__control--overlaid"
              ]);
            });
          }
        }
        return {
          found: true,
          success: true,
          action: "play",
          paused: bestVideo.paused,
          currentTime: bestVideo.currentTime,
          href: window.location.href
        };
      }

      const clicked = clickFirst([
        'button[aria-label*="Play" i]',
        'button[title*="Play" i]',
        ".vjs-play-control.vjs-paused",
        ".vjs-big-play-button",
        ".jw-icon-playback.jw-state-paused",
        ".plyr__control--overlaid"
      ]);
      if (clicked) {
        return { found: true, success: true, action: "play", via: "button", href: window.location.href };
      }
      return { found: false, href: window.location.href };
    }

    if (action === "pause") {
      if (hasReadyVideo) {
        if (!bestVideo.paused) {
          bestVideo.pause();
        }
        return {
          found: true,
          success: true,
          action: "pause",
          paused: bestVideo.paused,
          currentTime: bestVideo.currentTime,
          href: window.location.href
        };
      }

      const clicked = clickFirst([
        'button[aria-label*="Pause" i]',
        'button[title*="Pause" i]',
        ".vjs-play-control.vjs-playing",
        ".jw-icon-playback.jw-state-playing"
      ]);
      if (clicked) {
        return { found: true, success: true, action: "pause", via: "button", href: window.location.href };
      }
      return { found: false, href: window.location.href };
    }

    if (action === "toggle") {
      if (hasReadyVideo) {
        if (bestVideo.paused) {
          bestVideo.play().catch(() => {});
        } else {
          bestVideo.pause();
        }
        return { found: true, success: true, action: "toggle", paused: bestVideo.paused, href: window.location.href };
      }
      const clicked = clickFirst([
        'button[aria-label*="Play" i]',
        'button[aria-label*="Pause" i]',
        ".vjs-play-control",
        ".jw-icon-playback"
      ]);
      return { found: clicked, success: clicked, action: "toggle", href: window.location.href };
    }

    if (action === "seek" || action === "seek_backward" || action === "seek_forward") {
      const offset = Number(value) || (action === "seek_backward" ? -10 : action === "seek_forward" ? 10 : 0);

      if (hasReadyVideo) {
        const before = bestVideo.currentTime || 0;
        const maxDur = Number.isFinite(bestVideo.duration) && bestVideo.duration > 0 ? bestVideo.duration : Infinity;
        const nextTime = Math.max(0, Math.min(maxDur, before + offset));
        bestVideo.currentTime = nextTime;

        // Only fall back to player UI / keyboard if the player ignored direct currentTime assignment
        const moved = Math.abs((bestVideo.currentTime || 0) - before) >= 0.25 || offset === 0;
        if (!moved) {
          const btnClicked =
            offset < 0
              ? clickFirst([
                  'button[aria-label*="Rewind" i]',
                  'button[aria-label*="Back" i]',
                  'button[title*="Rewind" i]',
                  'button[title*="Back" i]',
                  '[data-testid*="rewind" i]'
                ])
              : clickFirst([
                  'button[aria-label*="Forward" i]',
                  'button[aria-label*="Skip" i]',
                  'button[title*="Forward" i]',
                  'button[title*="Skip" i]',
                  '[data-testid*="forward" i]'
                ]);
          if (!btnClicked) {
            if (offset < 0) dispatchKey("ArrowLeft", "ArrowLeft", 37);
            else if (offset > 0) dispatchKey("ArrowRight", "ArrowRight", 39);
          }
        }

        return {
          found: true,
          success: true,
          action,
          offset,
          before,
          currentTime: bestVideo.currentTime,
          href: window.location.href
        };
      }

      const btnClicked =
        offset < 0
          ? clickFirst([
              'button[aria-label*="Rewind" i]',
              'button[aria-label*="Back" i]',
              'button[title*="Rewind" i]',
              'button[title*="Back" i]',
              '[data-testid*="rewind" i]'
            ])
          : clickFirst([
              'button[aria-label*="Forward" i]',
              'button[aria-label*="Skip" i]',
              'button[title*="Forward" i]',
              'button[title*="Skip" i]',
              '[data-testid*="forward" i]'
            ]);
      if (btnClicked) {
        return { found: true, success: true, action, offset, via: "button", href: window.location.href };
      }
      return { found: false, href: window.location.href };
    }

    return { found: false, href: window.location.href };
  } catch (err) {
    return {
      found: false,
      success: false,
      error: err.message || String(err),
      href: window.location.href
    };
  }
}
