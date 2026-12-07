(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const storage = api.storage.local;
  const DEFAULTS = Object.freeze({
    step: 0.5,
    preferredSpeed: 1.8,
    seekSeconds: 10,
    rememberPerSite: true,
    showOverlay: true,
    appearance: "system", // "system" | "light" | "dark", for the popup
  });

  const SHORTCUTS = [
    { action: "slower", key: "s", label: "Slower" },
    { action: "faster", key: "d", label: "Faster" },
    { action: "reset", key: "r", label: "Normal speed, then back" },
    { action: "preferred", key: "g", label: "Preferred speed" },
    { action: "rewind", key: "z", label: "Back 10 s" },
    { action: "advance", key: "x", label: "Forward 10 s" },
    { action: "overlay", key: "v", label: "Show or hide speed" },
  ];

  const clampRate = (rate) => Math.round(Math.min(16, Math.max(0.1, rate)) * 100) / 100;
  const formatRate = (rate) => `${Math.round(rate * 100) / 100}×`;

  async function load() {
    const { settings } = await storage.get("settings");
    return { ...DEFAULTS, ...settings };
  }

  let writes = Promise.resolve();
  function merge(key, partial) {
    const write = writes.then(async () => {
      const current = await storage.get(key);
      await storage.set({ [key]: { ...current[key], ...partial } });
    });
    writes = write.catch(() => {});
    return write;
  }

  async function getSiteSpeed(host) {
    const { siteSpeeds = {} } = await storage.get("siteSpeeds");
    return Object.hasOwn(siteSpeeds, host) ? siteSpeeds[host] : undefined;
  }

  globalThis.TempoSettings = {
    DEFAULTS,
    SHORTCUTS,
    load,
    save: (partial) => merge("settings", partial),
    getSiteSpeed,
    setSiteSpeed: (host, rate) => merge("siteSpeeds", { [host]: rate }),
    clampRate,
    formatRate,
  };
})();
