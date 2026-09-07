document.addEventListener("DOMContentLoaded", () => {

    const urlInput = document.getElementById("url");
    const scanBtn = document.getElementById("scanBtn");

    const statusIcon = document.getElementById("statusIcon");
    const statusText = document.getElementById("statusText");
    const result = document.getElementById("result");

    let currentUrl = "";

    // =====================================
    // Get Current Website
    // =====================================

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {

        if (!tabs || tabs.length === 0) return;

        currentUrl = tabs[0].url;

        try {
            const domain = new URL(currentUrl).hostname;
            urlInput.value = domain;
        } catch {
            urlInput.value = currentUrl;
        }

    });

    // =====================================
    // Scan Website
    // =====================================

    scanBtn.addEventListener("click", async () => {

        if (!currentUrl) return;

        scanBtn.disabled = true;
        scanBtn.innerHTML = "⏳ Scanning...";

        statusIcon.textContent = "⏳";
        statusText.textContent = "SCANNING";
        statusText.className = "status-text";
        result.textContent = "Analysing website...";

        try {

            const response = await fetch("http://127.0.0.1:8000/predict", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    url: currentUrl
                })
            });

            if (!response.ok) {
                throw new Error("Server Error");
            }

            const data = await response.json();

            console.log("API Response:", data);

            // populate raw debug area for troubleshooting
            const rawElm = document.getElementById('raw');
            if (rawElm) {
                rawElm.style.display = 'block';
                try {
                    rawElm.textContent = JSON.stringify(data, null, 2);
                } catch (e) {
                    rawElm.textContent = String(data);
                }
            }

            // =====================================
            // Show Result
            // =====================================

            if (data.prediction === 0) {

                statusIcon.textContent = "🟢";
                statusText.textContent = "SAFE";
                statusText.className = "status-text safe";

                result.textContent =
                    "This website appears to be legitimate.";

            } else {

                statusIcon.textContent = "🔴";
                statusText.textContent = "PHISHING";
                statusText.className = "status-text danger";

                result.textContent =
                    "Warning! This website may be malicious.";

            }

        } catch (error) {

            console.error(error);

            statusIcon.textContent = "⚠️";
            statusText.textContent = "ERROR";
            statusText.className = "status-text";

            result.textContent =
                "Unable to connect to FastAPI server.";

        } finally {

            scanBtn.disabled = false;
            scanBtn.innerHTML = "🛡️ Scan Website";

        }

    });

});