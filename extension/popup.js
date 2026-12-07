(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const { DEFAULTS, SHORTCUTS, clampRate, formatRate, load, save } = globalThis.TempoSettings;
  const playback = document.getElementById("playback");
  const empty = document.getElementById("empty");
  const rateOutput = document.getElementById("rate");
  const shortcuts = document.getElementById("shortcuts");
  const settingsError = document.getElementById("settings-error");
  const presets = document.querySelectorAll("[data-rate]");
  let settings = { ...DEFAULTS };
  let tabId;
  let frameToken;
  let commands = Promise.resolve();

  function renderPlayback(result) {
    playback.hidden = !result;
    empty.hidden = Boolean(result);
    if (!result) return;
    rateOutput.value = formatRate(result.rate);
    for (const button of presets) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.rate) === result.rate));
    }
  }

  document.documentElement.dataset.browser = location.protocol.startsWith("safari") ? "safari" : "chrome";

  function renderSettings() {
    document.documentElement.dataset.theme = settings.appearance;
    for (const input of document.querySelectorAll('input[name="step"]')) {
      input.checked = Number(input.value) === settings.step;
    }
    for (const input of document.querySelectorAll('input[name="appearance"]')) {
      input.checked = input.value === settings.appearance;
    }
    for (const key of ["rememberPerSite", "showOverlay"]) {
      document.getElementById(key).checked = settings[key];
    }
    document.getElementById("preferredSpeed").value = settings.preferredSpeed;
    for (const [action, direction] of [["rewind", "Back"], ["advance", "Forward"]]) {
      shortcuts.querySelector(`[data-action="${action}"]`).textContent = `${direction} ${settings.seekSeconds} s`;
    }
  }

  for (const { action, key, label } of SHORTCUTS) {
    const row = document.createElement("li");
    row.className = "row";
    const caption = document.createElement("span");
    caption.dataset.action = action;
    caption.textContent = label;
    const cap = document.createElement("kbd");
    cap.textContent = key.toUpperCase();
    row.append(caption, cap);
    shortcuts.append(row);
  }

  async function send(message, options) {
    if (tabId === undefined) return;
    try {
      return await api.tabs.sendMessage(tabId, message, options);
    } catch {
      return undefined;
    }
  }

  async function discoverVideo() {
    const query = { type: "get", discover: true };
    const result = await send(query, { frameId: 0 }) ?? await send(query);
    frameToken = result?.frameToken;
    renderPlayback(result);
  }

  function sendCommand(message) {
    commands = commands.then(async () => {
      if (!frameToken) return;
      const result = await send({ ...message, frameToken });
      if (result) renderPlayback(result);
      else await discoverVideo();
    });
  }

  for (const button of document.querySelectorAll("[data-direction]")) {
    button.addEventListener("click", () => sendCommand({ type: "step", direction: Number(button.dataset.direction) }));
  }
  for (const button of presets) {
    button.addEventListener("click", () => sendCommand({ type: "set", rate: Number(button.dataset.rate) }));
  }

  async function saveSetting(key, value) {
    settingsError.hidden = true;
    try {
      await save({ [key]: value });
    } catch {
      renderSettings();
      settingsError.hidden = false;
    }
  }

  for (const input of document.querySelectorAll('input[name="step"]')) {
    input.addEventListener("change", () => void saveSetting("step", Number(input.value)));
  }
  for (const input of document.querySelectorAll('input[name="appearance"]')) {
    input.addEventListener("change", () => {
      document.documentElement.dataset.theme = input.value;
      void saveSetting("appearance", input.value);
    });
  }
  for (const key of ["rememberPerSite", "showOverlay", "preferredSpeed"]) {
    const control = document.getElementById(key);
    control.addEventListener("change", () => {
      void saveSetting(key, control.type === "checkbox" ? control.checked : Number(control.value));
    });
  }

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.settings) return;
    settings = { ...DEFAULTS, ...changes.settings.newValue };
    renderSettings();
  });

  async function start() {
    settings = await load().catch(() => ({ ...DEFAULTS }));
    renderSettings();
    const demo = new URLSearchParams(location.search).get("demo");
    if (demo !== null && Number.isFinite(Number(demo))) return renderPlayback({ rate: clampRate(Number(demo)) });

    try {
      const [tab] = await api.tabs.query({ active: true, currentWindow: true });
      tabId = tab?.id;
    } catch {
      tabId = undefined;
    }
    await discoverVideo();
  }

  void start();
})();
