let stopBulkMessaging = false;

// --- Store as indexed object ---
// { "1": { profile: "url", sent: true }, "2": { profile: "url", sent: true } }
let sentProfiles = {};

// --- Helpers ---
function sendStatusToPopup(payload) {
  try {
    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: "STATUS_UPDATE", payload });
    } else {
      console.warn("chrome.runtime.sendMessage is not available");
    }
  } catch (e) {
    console.error("Failed to send status to popup:", e);
  }
}

const delay = (ms) => new Promise((res) => setTimeout(res, ms));

function randomDelay(min = 15000, max = 30000) {
  return new Promise((res) =>
    setTimeout(res, Math.floor(Math.random() * (max - min + 1)) + min)
  );
}

function pasteMessage(editor, messageText) {
  editor.focus();
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", messageText);

  const pasteEvent = new ClipboardEvent("paste", {
    bubbles: true,
    cancelable: true,
    clipboardData,
  });

  editor.dispatchEvent(pasteEvent);
  editor.dispatchEvent(new Event("input", { bubbles: true }));
}

// --- Persistence ---
async function loadSentProfiles() {
  return new Promise((resolve) => {
    if (chrome?.storage?.local) {
      chrome.storage.local.get(["sentProfiles"], (res) => {
        sentProfiles = res.sentProfiles || {};
        resolve(sentProfiles);
      });
    } else {
      resolve(sentProfiles);
    }
  });
}

async function saveSentProfile(profileUrl) {
  // Check if already exists in sentProfiles (avoid duplicates)
  const existingIndex = Object.keys(sentProfiles).find(
    (key) => sentProfiles[key].profile === profileUrl
  );

  if (!existingIndex) {
    const nextIndex = Object.keys(sentProfiles).length + 1;
    sentProfiles[nextIndex] = { profile: profileUrl, sent: true };
  }

  if (chrome?.storage?.local) {
    chrome.storage.local.set({ sentProfiles });
  }
}

// --- Main ---
window.addEventListener("message", async (event) => {
  if (event.source !== window) return;

  if (event.data.type === "START_BULK_LINKEDIN_MESSAGES") {
    stopBulkMessaging = false;

    const batchSize = event.data.batchSize || Infinity; // default: no limit

    await loadSentProfiles(); // load history before starting

    const buttons = Array.from(
      document.querySelectorAll('a[aria-label="Message"]')
    );

    sendStatusToPopup({
      total: buttons.length,
      alreadySent: Object.keys(sentProfiles).length,
      status: "started",
    });

    if (buttons.length === 0) {
      sendStatusToPopup({ status: "none_found" });
      return;
    }

    let sentThisBatch = 0;

    for (let i = 0; i < buttons.length; i++) {
      if (stopBulkMessaging) {
        sendStatusToPopup({ status: "stopped" });
        break;
      }

      if (sentThisBatch >= batchSize) {
        sendStatusToPopup({
          status: "batch_complete",
          sentThisBatch,
        });
        break;
      }

      const profileUrl = buttons[i].getAttribute("href");

      // --- Skip if already sent before (persistent) ---
      const alreadySent = Object.values(sentProfiles).some(
        (entry) => entry.profile === profileUrl
      );

      if (alreadySent) {
        sendStatusToPopup({
          current: i + 1,
          profile: profileUrl,
          status: "skipped_already_sent",
        });
        continue;
      }

      sendStatusToPopup({
        current: i + 1,
        total: buttons.length,
        status: "sending",
        profile: profileUrl,
      });

      // Click and open message modal
      buttons[i].click();
      await delay(3000);

      const shadowHost = document.querySelector("#interop-outlet");
      const shadowRoot = shadowHost?.shadowRoot;
      const editor = shadowRoot?.querySelector('div[contenteditable="true"]');

      if (!editor) {
        sendStatusToPopup({ current: i + 1, error: "editor_not_found" });
        continue;
      }




      // your message for bulk send
      const messageText = ` your message  `;



      pasteMessage(editor, messageText);

      const sendButton = shadowRoot.querySelector(
        "button.msg-form__send-button"
      );
      sendButton?.removeAttribute("disabled");
      await delay(1000);
      sendButton?.click();

      // --- Save progress persistently ---
      await saveSentProfile(profileUrl);
      sentThisBatch++;

      sendStatusToPopup({
        current: i + 1,
        status: "message_sent",
        profile: profileUrl,
        sentThisBatch,
      });

      await randomDelay();
    }

    sendStatusToPopup({ status: "complete" });
  }

  if (event.data.type === "STOP_BULK_LINKEDIN_MESSAGES") {
    stopBulkMessaging = true;
    sendStatusToPopup({ status: "stopped" });
  }

  if (event.data.type === "RESET_BULK_LINKEDIN_MESSAGES") {
    sentProfiles = {};
    if (chrome?.storage?.local) {
      chrome.storage.local.remove("sentProfiles");
    }
    sendStatusToPopup({ status: "progress_reset" });
  }
});
