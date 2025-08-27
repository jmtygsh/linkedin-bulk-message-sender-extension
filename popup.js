const statusEl = document.getElementById("status");

function logStatus(message) {
  const time = new Date().toLocaleTimeString();
  statusEl.textContent += `\n[${time}] ${message}`;
  statusEl.scrollTop = statusEl.scrollHeight;
}

function updateStatusText(payload) {
  let log = "";

  switch (payload.status) {
    case "started":
      log = `Started - Found ${payload.total} buttons`;
      break;
    case "sending":
      log = `Sending message ${payload.current} of ${payload.total}`;
      break;
    case "message_inserted":
      log = `Inserted message at ${payload.current}`;
      break;
    case "complete":
      log = `Messaging complete`;
      break;
    case "stopped":
      log = `Messaging stopped by user`;
      break;
    case "none_found":
      log = `No message buttons found`;
      break;
    default:
      log = `Status: ${payload.status}`;
  }

  if (payload.error) {
    log += `\nError: ${payload.error}`;
  }

  logStatus(log);
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "STATUS_UPDATE") {
    updateStatusText(msg.payload);
  }
});

function sendCommandToContent(type) {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!tab?.id) return;

    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (msgType) => {
        window.postMessage({ type: msgType }, "*");
      },
      args: [type],
    });
  });
}

document.getElementById("start").addEventListener("click", () => {
  statusEl.textContent = "Starting...";
  sendCommandToContent("START_BULK_LINKEDIN_MESSAGES");
});

document.getElementById("stop").addEventListener("click", () => {
  logStatus("Stopping process...");
  sendCommandToContent("STOP_BULK_LINKEDIN_MESSAGES");
});


document.querySelector("#fileInput").addEventListener("change", (e) => {
  window.postMessage({ type: "IMPORT_SENT_PROFILES", file: e.target.files[0] });
});
