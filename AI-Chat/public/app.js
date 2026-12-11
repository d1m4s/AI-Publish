const form = document.querySelector("#chat-form");
const input = document.querySelector("#message");
const messagesElement = document.querySelector("#messages");
const sendButton = document.querySelector("#send");
const conversationList = document.querySelector("#conversation-list");
const titleElement = document.querySelector("#conversation-title");
const storageKey = "nebula-conversations-v1";
let conversations = loadConversations();
let activeId = conversations[0]?.id || createConversation();
let history = activeConversation().messages;

function loadConversations() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(saved) ? saved.filter((item) => item?.id && Array.isArray(item.messages)) : [];
  } catch { return []; }
}

function createConversation() {
  const conversation = { id: crypto.randomUUID(), title: "New conversation", messages: [], updatedAt: Date.now() };
  conversations.unshift(conversation);
  persist();
  return conversation.id;
}

function activeConversation() { return conversations.find((item) => item.id === activeId); }
function persist() { localStorage.setItem(storageKey, JSON.stringify(conversations)); }
function saveActive() {
  const active = activeConversation();
  active.messages = history;
  active.updatedAt = Date.now();
  if (history[0]?.content) active.title = history[0].content.replace(/\s+/g, " ").slice(0, 34);
  conversations.sort((a, b) => b.updatedAt - a.updatedAt);
  persist();
  renderConversationList();
  titleElement.textContent = active.title;
}

function renderConversationList() {
  conversationList.innerHTML = "";
  conversations.forEach((conversation) => {
    const button = document.createElement("button");
    button.className = `conversation-item${conversation.id === activeId ? " active" : ""}`;
    button.textContent = conversation.title || "New conversation";
    button.title = conversation.title || "New conversation";
    button.addEventListener("click", () => selectConversation(conversation.id));
    conversationList.append(button);
  });
}

function welcomeMarkup() {
  return `<article class="welcome"><div class="orb">&#10022;</div><h2>How can I help today?</h2><p>Ask a question, brainstorm an idea, or get help with your next task.</p><div class="prompts"><button data-prompt="Help me plan my week">Plan my week <span>&rarr;</span></button><button data-prompt="Explain a difficult topic simply">Explain a topic <span>&rarr;</span></button><button data-prompt="Give me ideas for a creative project">Creative ideas <span>&rarr;</span></button></div></article>`;
}

function renderMessages() {
  messagesElement.innerHTML = "";
  if (!history.length) messagesElement.innerHTML = welcomeMarkup();
  history.forEach(({ role, content }) => addMessage(role, content));
  bindPromptButtons();
}

function selectConversation(id) {
  activeId = id;
  history = activeConversation().messages;
  titleElement.textContent = activeConversation().title;
  renderConversationList();
  renderMessages();
}

function addMessage(role, content) {
  const article = document.createElement("article");
  article.className = `message ${role}`;
  const name = role === "user" ? "You" : "Nebula";
  article.innerHTML = `<div class="avatar">${role === "user" ? "Y" : "&#10022;"}</div><div><strong>${name}</strong><p></p></div>`;
  article.querySelector("p").textContent = content;
  messagesElement.append(article);
  messagesElement.scrollTop = messagesElement.scrollHeight;
  return article;
}

function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
}

async function sendMessage(text) {
  const content = text.trim();
  if (!content) return;
  const conversationId = activeId;
  const conversation = activeConversation();
  const requestHistory = [...conversation.messages, { role: "user", content }];
  document.querySelector(".welcome")?.remove();
  addMessage("user", content);
  history = requestHistory;
  saveActive();
  input.value = "";
  resizeInput();
  sendButton.disabled = true;
  const pending = addMessage("assistant", "Thinking…");
  pending.classList.add("pending");
  try {
    const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: requestHistory }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed.");
    pending.remove();
    if (activeId !== conversationId) {
      conversation.messages.push({ role: "assistant", content: data.message });
      conversation.updatedAt = Date.now();
      conversations.sort((a, b) => b.updatedAt - a.updatedAt);
      persist();
      renderConversationList();
      return;
    }
    addMessage("assistant", data.message);
    history.push({ role: "assistant", content: data.message });
    saveActive();
  } catch (error) {
    pending.remove();
    const errorMessage = `Sorry, ${error.message}`;
    if (activeId === conversationId) addMessage("assistant", errorMessage);
    conversation.messages.push({ role: "assistant", content: errorMessage });
    conversation.updatedAt = Date.now();
    persist();
    renderConversationList();
  } finally {
    sendButton.disabled = false;
    input.focus();
  }
}

form.addEventListener("submit", (event) => { event.preventDefault(); sendMessage(input.value); });
input.addEventListener("input", resizeInput);
input.addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); } });
function bindPromptButtons() { document.querySelectorAll("[data-prompt]").forEach((button) => button.addEventListener("click", () => sendMessage(button.dataset.prompt))); }
document.querySelector("#new-chat").addEventListener("click", () => { activeId = createConversation(); history = activeConversation().messages; titleElement.textContent = "New conversation"; renderConversationList(); renderMessages(); input.focus(); });
document.querySelector("#delete-chat").addEventListener("click", () => {
  const active = activeConversation();
  if (!confirm(`Delete \"${active.title}\"? This cannot be undone.`)) return;
  conversations = conversations.filter((item) => item.id !== activeId);
  activeId = conversations[0]?.id || createConversation();
  history = activeConversation().messages;
  persist(); selectConversation(activeId);
});
document.querySelector("#share-chat").addEventListener("click", async () => {
  const active = activeConversation();
  const transcript = [`Nebula Chat — ${active.title}`, "", ...active.messages.map((message) => `${message.role === "user" ? "You" : "Nebula"}: ${message.content}`)].join("\n\n");
  try { await navigator.clipboard.writeText(transcript); alert("Conversation copied to your clipboard."); }
  catch { prompt("Copy this conversation:", transcript); }
});
renderConversationList();
renderMessages();
