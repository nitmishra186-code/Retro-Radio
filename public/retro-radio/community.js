(() => {
  const open = document.getElementById("chat-open");
  const close = document.getElementById("chat-close");
  const panel = document.getElementById("community-chat");
  const status = document.getElementById("chat-status");
  const count = document.getElementById("chat-count");
  const presence = document.getElementById("chat-presence");
  const messages = document.getElementById("chat-messages");
  const form = document.getElementById("chat-form");
  const feedback = document.getElementById("chat-feedback");
  const nameInput = document.getElementById("chat-name");
  const textInput = document.getElementById("chat-text");
  const sessionKey = "retroRadio.chatSession";
  let session = sessionStorage.getItem(sessionKey);
  if (!session || !/^[a-z\d_-]{16,64}$/i.test(session)) {
    session = crypto.randomUUID().replaceAll("-", ""); sessionStorage.setItem(sessionKey, session);
  }
  nameInput.value = localStorage.getItem("retroRadio.chatName") || "";
  const history = new Map();
  function render(message) {
    if (!message?.id || history.has(message.id)) return;
    history.set(message.id, message);
    const item = document.createElement("article"); item.className = `chat-message${message.kind === "announcement" ? " chat-announcement" : ""}${message.pinned ? " is-pinned" : ""}`;
    item.dataset.messageId = message.id;
    const head = document.createElement("div"); head.className = "chat-message-head";
    const author = document.createElement("strong"); author.textContent = `${message.kind === "announcement" ? "📌 " : ""}${message.name}`;
    const time = document.createElement("time"); time.dateTime = message.at; time.textContent = new Date(message.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    head.append(author, time);
    const body = document.createElement("p"); body.textContent = message.text; item.append(head, body);
    if (message.kind !== "announcement") {
      const report = document.createElement("button"); report.type = "button"; report.className = "chat-report"; report.textContent = "Report";
      report.addEventListener("click", async () => { report.disabled = true; try { const response = await fetch("/api/retro-radio/chat/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionKey: session, messageId: message.id }) }); if (!response.ok) throw new Error("report_failed"); report.textContent = "Reported"; } catch { report.textContent = "Try again"; report.disabled = false; } }); item.append(report);
    }
    messages.querySelector(".chat-loading, .chat-empty")?.remove();
    if (message.pinned) messages.prepend(item); else messages.append(item);
    messages.scrollTop = messages.scrollHeight;
  }
  let stream;
  function showPresence(online) {
    const known = Number.isInteger(online) && online >= 0;
    count.textContent = known ? String(online) : "—";
    if (presence) presence.textContent = known ? `${online} connected ${online === 1 ? "listener" : "listeners"}` : "Listener count unavailable";
  }
  function connect() {
    status.textContent = "Connecting…"; status.className = "chat-status";
    stream = new EventSource("/api/retro-radio/chat/events");
    stream.onopen = () => { status.textContent = "Connected"; status.classList.add("is-online"); };
    stream.onerror = () => {
      status.classList.remove("is-online");
      showPresence(null);
      status.textContent = stream.readyState === EventSource.CLOSED ? "Offline" : "Reconnecting…";
    };
    stream.addEventListener("snapshot", (event) => { const snapshot = JSON.parse(event.data); history.clear(); messages.replaceChildren(); if (!snapshot.messages.length) { const empty = document.createElement("p"); empty.className = "chat-empty"; empty.textContent = "The room is quiet. Say hello when you’re ready."; messages.append(empty); } snapshot.messages.forEach(render); showPresence(snapshot.online); });
    stream.addEventListener("message", (event) => render(JSON.parse(event.data)));
    stream.addEventListener("remove", (event) => { const { id } = JSON.parse(event.data); history.delete(id); messages.querySelector(`[data-message-id="${CSS.escape(id)}"]`)?.remove(); });
    stream.addEventListener("unpin", (event) => { const { id } = JSON.parse(event.data); const message = history.get(id); if (message) message.pinned = false; messages.querySelector(`[data-message-id="${CSS.escape(id)}"]`)?.classList.remove("is-pinned"); });
    stream.addEventListener("presence", (event) => { showPresence(JSON.parse(event.data).online); });
  }
  function show() { panel.classList.add("is-open"); panel.setAttribute("aria-hidden", "false"); open.setAttribute("aria-expanded", "true"); if (nameInput.value.trim()) textInput.focus(); else nameInput.focus(); }
  function hide() { panel.classList.remove("is-open"); panel.setAttribute("aria-hidden", "true"); open.setAttribute("aria-expanded", "false"); open.focus(); }
  open.addEventListener("click", show); close.addEventListener("click", hide);
  document.addEventListener("keydown", (event) => {
    if (!panel.classList.contains("is-open")) return;
    if (event.key === "Escape") { hide(); return; }
    if (event.key !== "Tab") return;
    const focusable = [...panel.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')].filter((element) => element.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  nameInput.addEventListener("change", () => localStorage.setItem("retroRadio.chatName", nameInput.value.trim().slice(0, 32)));
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); const name = nameInput.value.trim(); const text = textInput.value.trim();
    if (!name) { feedback.textContent = "Choose a display name to join."; nameInput.focus(); return; }
    if (!text) return;
    const button = form.querySelector("button"); button.disabled = true; feedback.textContent = "Sending…";
    try { const response = await fetch("/api/retro-radio/chat/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionKey: session, name, text }) }); const result = await response.json(); if (!response.ok) throw new Error(result.message || "Could not send."); textInput.value = ""; localStorage.setItem("retroRadio.chatName", name); feedback.textContent = "Message sent."; }
    catch (error) { feedback.textContent = error.message; }
    finally { button.disabled = false; textInput.focus(); }
  });
  connect(); window.addEventListener("beforeunload", () => stream?.close());
})();
