const sendForm = document.querySelector("#send-form");
const receiveForm = document.querySelector("#receive-form");
const sendStatus = document.querySelector("#send-status");
const receiveStatus = document.querySelector("#receive-status");
const textPanel = document.querySelector("#text-panel");
const filePanel = document.querySelector("#file-panel");
const createdResult = document.querySelector("#created-result");
const receivedResult = document.querySelector("#received-result");
const textPayload = document.querySelector("#text-payload");
const filePayload = document.querySelector("#file-payload");
const codeInput = receiveForm.elements.code;
const dropZone = document.querySelector("#file-drop-zone");
const clearFiles = document.querySelector("#clear-files");
const maximumPayloadBytes = 25 * 1024 * 1024;
const maximumTtlMinutes = 1440;
const maximumBundleFiles = 16;

function updatePayloadKind() {
    const kind = sendForm.elements.kind.value;
    const bundle = kind === "bundle";
    textPanel.hidden = kind === "file";
    filePanel.hidden = kind === "text";
    textPayload.disabled = textPanel.hidden;
    filePayload.disabled = filePanel.hidden;
    filePayload.multiple = bundle;
    document.querySelector("#text-label").textContent = bundle ? "Text (optional)" : "Text";
    document.querySelector("#file-label").textContent = bundle ? "Files (optional)" : "File";
    document.querySelector("#file-drop-hint").textContent = bundle ? "Or drop files here." : "Or drop a file here.";
    document.querySelector("#file-limit-hint").textContent = bundle
        ? `Up to ${maximumBundleFiles} files and 25 MB combined, including text. Any ZIP must be under 25 MB.`
        : "Maximum file size: 25 MB.";
}

function updateFileSelection() {
    const files = Array.from(filePayload.files);
    document.querySelector("#file-selection").textContent = files.map((file) => file.name).join(", ");
    clearFiles.hidden = files.length === 0;
    setStatus(sendStatus, "");
}

filePayload.addEventListener("change", updateFileSelection);
clearFiles.addEventListener("click", () => {
    filePayload.value = "";
    updateFileSelection();
    filePayload.focus();
});

dropZone.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    dropZone.setAttribute("data-dragging", "");
});

dropZone.addEventListener("dragleave", (event) => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.removeAttribute("data-dragging");
});

dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.removeAttribute("data-dragging");
    const files = event.dataTransfer.files;
    if (files.length === 0) return;
    if (!filePayload.multiple && files.length > 1) {
        setStatus(sendStatus, "Choose Files + text to send multiple files.", true);
        return;
    }
    if (files.length > maximumBundleFiles) {
        setStatus(sendStatus, `Choose up to ${maximumBundleFiles} files.`, true);
        return;
    }
    filePayload.files = files;
    updateFileSelection();
});

document.querySelectorAll('input[name="kind"]').forEach((input) => {
    input.addEventListener("change", () => {
        updatePayloadKind();
        sendStatus.textContent = "";
        sendStatus.removeAttribute("data-tone");
    });
});
updatePayloadKind();

sendForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    createdResult.hidden = true;
    setStatus(sendStatus, "Sending…");

    const kind = sendForm.elements.kind.value;
    const files = Array.from(filePayload.files);
    const message = textPayload.value.trim();
    const formData = new FormData();
    formData.append("kind", kind);
    formData.append("mode", sendForm.elements.mode.value);
    const ttlMinutes = Number(sendForm.elements.ttlMinutes.value);
    if (!Number.isInteger(ttlMinutes) || ttlMinutes < 1 || ttlMinutes > maximumTtlMinutes) {
        setStatus(sendStatus, `Expiry must be a whole number from 1 to ${maximumTtlMinutes} minutes (24 hours). You entered "${sendForm.elements.ttlMinutes.value}".`, true);
        sendForm.elements.ttlMinutes.focus();
        return;
    }
    formData.append("ttlMinutes", String(ttlMinutes));

    if (kind === "file") {
        if (files.length !== 1) {
            setStatus(sendStatus, files.length ? "Choose Files + text to send multiple files." : "Choose a file first.", true);
            filePayload.focus();
            return;
        }
        const [file] = files;
        if (file.size > maximumPayloadBytes) {
            setStatus(sendStatus, `"${file.name}" is ${formatBytes(file.size)}. The limit is ${formatBytes(maximumPayloadBytes)} per transfer.`, true);
            filePayload.focus();
            return;
        }
        formData.append("payload", file, file.name);
    } else if (kind === "bundle") {
        if (files.length === 0 && !message) {
            setStatus(sendStatus, "Add a file or enter some text.", true);
            return;
        }
        if (files.length > maximumBundleFiles) {
            setStatus(sendStatus, `Choose up to ${maximumBundleFiles} files.`, true);
            return;
        }
        const messageBlob = new Blob([message], { type: "text/plain;charset=utf-8" });
        const totalBytes = files.reduce((total, file) => total + file.size, messageBlob.size);
        if (totalBytes > maximumPayloadBytes) {
            setStatus(sendStatus, `Files and text total ${formatBytes(totalBytes)}. The limit is ${formatBytes(maximumPayloadBytes)} per transfer.`, true);
            return;
        }
        for (const file of files) {
            formData.append("file", file, file.name);
        }
        if (message) formData.append("message", messageBlob, "message.txt");
    } else {
        formData.append("payload", new Blob([message], { type: "text/plain;charset=utf-8" }), "text.txt");
    }

    try {
        const response = await fetch("/api/transfers", {
            method: "POST",
            body: formData,
            cache: "no-store",
            credentials: "omit",
            headers: { Accept: "application/json" },
        });

        if (!response.ok) {
            setStatus(sendStatus, await describeFailure(response, "upload"), true);
            return;
        }

        const result = await response.json();
        document.querySelector("#created-code").textContent = result.code;
        document.querySelector("#created-expiry").textContent = `Expires ${formatExpiry(result.expiresAt)}`;
        createdResult.hidden = false;
        setStatus(sendStatus, "Transfer ready.");
        createdResult.querySelector("#created-heading").focus({ preventScroll: false });
    } catch (error) {
        setStatus(sendStatus, describeNetworkFailure(error, "upload"), true);
    }
});

document.querySelector("#copy-code").addEventListener("click", async () => {
    const code = document.querySelector("#created-code").textContent;
    const status = document.querySelector("#copy-status");
    await copyText(code, status);
});

document.querySelector("#copy-link").addEventListener("click", async () => {
    const code = document.querySelector("#created-code").textContent;
    const link = new URL(window.location.pathname, window.location.origin);
    link.searchParams.set("pin", code);
    await copyText(link.href, document.querySelector("#copy-status"));
});

receiveForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    receivedResult.hidden = true;
    const code = codeInput.value;
    if (!isValidCode(code)) {
        setStatus(receiveStatus, "Enter all four digits.", true);
        codeInput.focus();
        return;
    }

    setStatus(receiveStatus, "Checking code…");
    try {
        const response = await fetch("/api/transfers/redeem", {
            method: "POST",
            cache: "no-store",
            credentials: "omit",
            headers: {
                "Accept": "text/plain, application/octet-stream",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ code }),
        });

        if (!response.ok) {
            setStatus(receiveStatus, await describeFailure(response, "download"), true);
            return;
        }

        const contentType = response.headers.get("Content-Type") || "";
        if (contentType.toLowerCase().startsWith("text/plain")) {
            const text = await response.text();
            document.querySelector("#received-text").textContent = text;
            receivedResult.hidden = false;
            setStatus(receiveStatus, "Text received.");
            return;
        }

        const blob = await response.blob();
        const fileName = safeDownloadName(response.headers.get("Content-Disposition"));
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.hidden = true;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus(receiveStatus, `File downloaded: ${fileName}`);
    } catch (error) {
        setStatus(receiveStatus, describeNetworkFailure(error, "download"), true);
    }
});

document.querySelector("#copy-text").addEventListener("click", async () => {
    await copyText(
        document.querySelector("#received-text").textContent,
        document.querySelector("#received-copy-status"),
    );
});

function setStatus(element, message, isError = false) {
    element.textContent = message;
    if (isError) {
        element.dataset.tone = "error";
    } else {
        element.removeAttribute("data-tone");
    }
}

function isValidCode(code) {
    return /^[0-9]{4}$/.test(code);
}

async function describeFailure(response, action) {
    const serverMessage = await readServerMessage(response);
    const generic = messageForStatus(response.status, action);
    return serverMessage ? `${serverMessage} (HTTP ${response.status})` : `${generic} (HTTP ${response.status})`;
}

async function readServerMessage(response) {
    const contentType = response.headers.get("Content-Type") || "";
    if (!contentType.toLowerCase().includes("json")) return "";
    try {
        const body = await response.json();
        return typeof body?.message === "string" ? body.message : "";
    } catch {
        return "";
    }
}

function messageForStatus(status, action) {
    if (status === 400) return "The request was rejected as invalid. Check the fields and try again.";
    if (status === 404) return "No active transfer matches that code.";
    if (status === 408) return "The server gave up waiting for your data. Check your connection and try again.";
    if (status === 413) return `The transfer is larger than ${formatBytes(maximumPayloadBytes)}, or a proxy in front of the service refused the size.`;
    if (status === 429) return action === "upload"
        ? "Too many uploads from your connection or from all users. Wait a minute and try again."
        : "Too many attempts from your connection or from all users. Wait a minute and try again.";
    if (status === 502 || status === 503 || status === 504) return "The service is temporarily unavailable or restarting. Try again in a minute.";
    if (status >= 500) return "The service failed unexpectedly. Try again; if it keeps failing, the sender should create a new transfer.";
    return `The ${action} failed unexpectedly.`;
}

function describeNetworkFailure(error, action) {
    if (error?.name === "AbortError") return `The ${action} was cancelled.`;
    if (navigator.onLine === false) return `You appear to be offline, so the ${action} could not complete. Reconnect and try again.`;
    return `The ${action} did not reach the service. Your connection may have dropped or a proxy closed it (large transfers are more likely to hit this). Try again.`;
}

function formatBytes(bytes) {
    return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatExpiry(value) {
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? "at the time shown by the service" : date.toLocaleString();
}

function safeDownloadName(contentDisposition) {
    if (!contentDisposition) return "download";
    const encoded = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const quoted = contentDisposition.match(/filename="((?:\\.|[^"])*)"/i)?.[1];
    const plain = contentDisposition.match(/filename=([^;]+)/i)?.[1]?.trim();
    let name = quoted || plain || "download";
    if (encoded) {
        try {
            name = decodeURIComponent(encoded);
        } catch {
            name = quoted || plain || "download";
        }
    }
    name = name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "_").replace(/^\.+$/, "");
    return name.slice(0, 180) || "download";
}

async function copyText(value, status) {
    try {
        await navigator.clipboard.writeText(value);
        status.textContent = "Copied.";
    } catch {
        const temporary = document.createElement("textarea");
        temporary.value = value;
        temporary.setAttribute("readonly", "");
        temporary.style.position = "fixed";
        temporary.style.opacity = "0";
        document.body.append(temporary);
        temporary.select();
        const copied = document.execCommand("copy");
        temporary.remove();
        status.textContent = copied ? "Copied." : "Copy failed. Select and copy the text.";
    }
}

const sections = ["send", "receive"];
const modeTabs = sections.map((name) => document.querySelector(`#${name}-tab`));

function sectionFromHash() {
    const name = window.location.hash.slice(1);
    return sections.includes(name) ? name : "send";
}

function showSection(name) {
    sections.forEach((section, index) => {
        const selected = section === name;
        modeTabs[index].setAttribute("aria-selected", String(selected));
        modeTabs[index].tabIndex = selected ? 0 : -1;
        document.querySelector(`#${section}-panel`).hidden = !selected;
    });
}

function selectSection(name, { focus = false } = {}) {
    showSection(name);
    if (window.location.hash !== `#${name}`) {
        window.history.replaceState(null, "", `#${name}`);
    }
    if (focus) {
        modeTabs[sections.indexOf(name)].focus();
    }
}

modeTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectSection(tab.dataset.section));
    tab.addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (step === undefined) return;
        event.preventDefault();
        const next = (index + step + sections.length) % sections.length;
        selectSection(sections[next], { focus: true });
    });
});

window.addEventListener("hashchange", () => showSection(sectionFromHash()));
const pins = new URLSearchParams(window.location.search).getAll("pin");
if (pins.length === 1 && isValidCode(pins[0])) {
    codeInput.value = pins[0];
    showSection("receive");
} else {
    showSection(sectionFromHash());
}
