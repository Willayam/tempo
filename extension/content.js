(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const { DEFAULTS, SHORTCUTS, clampRate, formatRate, getSiteSpeed, load, save, setSiteSpeed } =
    globalThis.TempoSettings;
  const host = location.hostname;
  const frameToken = crypto.getRandomValues(new Uint32Array(4)).join("-");
  const videos = new Set();
  const media = new WeakMap();
  const played = new Set();
  let pointer = null;
  let settings = { ...DEFAULTS };
  let savedSpeed;

  const ready = Promise.all([load(), getSiteSpeed(host)]).then(([stored, rate]) => {
    settings = stored;
    savedSpeed = rate;
  }).catch(console.error);

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.settings) {
      const wasShown = settings.showOverlay;
      settings = { ...DEFAULTS, ...changes.settings.newValue };
      if (wasShown && !settings.showOverlay && !flashTimer) hide();
    }
    if (changes.siteSpeeds) {
      const speeds = changes.siteSpeeds.newValue ?? {};
      savedSpeed = Object.hasOwn(speeds, host) ? speeds[host] : undefined;
    }
  });

  function track(video) {
    if (video.getRootNode() !== document) return;
    if (!videos.has(video)) {
      videos.add(video);
      media.set(video, { desired: null, appliedAt: -Infinity, ours: null });
    }
    return media.get(video);
  }

  function discover(node) {
    if (node instanceof HTMLVideoElement) track(node);
    for (const video of node.querySelectorAll("video")) track(video);
  }

  discover(document);
  new MutationObserver((records) => {
    let removed = false;
    for (const record of records) {
      removed ||= record.removedNodes.length > 0;
      for (const node of record.addedNodes) {
        if (node instanceof Element) discover(node);
      }
    }
    if (!removed) return;
    for (const video of videos) {
      if (video.getRootNode() === document) continue;
      videos.delete(video);
      played.delete(video);
      if (overlayVideo === video) closeOverlay();
    }
  }).observe(document, { childList: true, subtree: true });

  function visibleRect(video) {
    if (!video.isConnected) return null;
    const rect = video.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.right <= 0 || rect.bottom <= 0 ||
        rect.left >= innerWidth || rect.top >= innerHeight) return null;
    if (video.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false ||
        getComputedStyle(video).visibility !== "visible") return null;
    return rect;
  }

  function videoUnderPointer() {
    if (!pointer) return null;
    const { x, y } = pointer;
    for (const video of videos) {
      const rect = visibleRect(video);
      if (rect && x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) return video;
    }
    return null;
  }

  function activeVideo() {
    const pointed = videoUnderPointer();
    if (pointed) return pointed;
    const recentlyPlayed = [...played].findLast((video) => video.isConnected);
    if (recentlyPlayed) return recentlyPlayed;

    let largest = null;
    let largestArea = 0;
    for (const video of videos) {
      const rect = visibleRect(video);
      if (rect && rect.width * rect.height > largestArea) {
        largest = video;
        largestArea = rect.width * rect.height;
      }
    }
    return largest;
  }

  function writeRate(video, rate) {
    const state = media.get(video);
    try {
      video.playbackRate = rate;
    } catch (error) {
      if (error.name !== "NotSupportedError") throw error;
      return false;
    }
    state.ours = state.desired = video.playbackRate;
    state.appliedAt = performance.now();
    return true;
  }

  function initializeRate(video, state) {
    if (media.get(video) !== state || !state || state.desired !== null || !video.isConnected) return;
    if (settings.rememberPerSite && Number.isFinite(savedSpeed)) {
      writeRate(video, clampRate(savedSpeed));
    }
    state.desired = video.playbackRate;
  }

  function setRate(video, rate) {
    const next = clampRate(rate);
    if (writeRate(video, next) && settings.rememberPerSite && host) {
      savedSpeed = video.playbackRate;
      setSiteSpeed(host, savedSpeed).catch(console.error);
    }
    show(video);
    return video.playbackRate;
  }

  function handleMedia(event) {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    const state = track(video);
    if (!state) return;

    switch (event.type) {
      case "loadstart":
        state.desired = state.ours = null;
        state.appliedAt = -Infinity;
        break;
      case "play":
        played.delete(video);
        played.add(video);
        // Fall through to initialize a video whose metadata event was missed.
      case "loadedmetadata":
        void ready.then(() => initializeRate(video, state));
        break;
      case "ratechange": {
        const rate = video.playbackRate;
        if (rate === state.ours) {
          if (overlayVideo === video && !flashTimer) updateReadout(video);
        } else if (rate === 1 && state.desired !== null && state.desired !== 1 &&
                   performance.now() - state.appliedAt < 1500) {
          writeRate(video, state.desired);
        } else {
          state.ours = null;
          state.desired = rate;
          state.appliedAt = -Infinity;
          if (activeVideo() === video) show(video);
        }
        break;
      }
    }
  }

  for (const type of ["play", "loadedmetadata", "loadstart", "ratechange"]) {
    document.addEventListener(type, handleMedia, true);
  }
  void ready.then(() => {
    for (const video of videos) {
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) initializeRate(video, media.get(video));
    }
  });

  const overlay = document.createElement("tempo-overlay");
  const shadow = overlay.attachShadow({ mode: "closed" });
  const hasPopover = typeof overlay.showPopover === "function";
  if (hasPopover) overlay.setAttribute("popover", "manual");
  const hostStyles = {
    position: "fixed", inset: "auto", margin: "0", padding: "0", border: "0",
    background: "transparent", overflow: "visible", width: "auto", height: "auto",
    "color-scheme": "normal", display: "none", "pointer-events": "none",
  };
  if (!hasPopover) hostStyles["z-index"] = "2147483647";
  for (const [name, value] of Object.entries(hostStyles)) {
    overlay.style.setProperty(name, value, "important");
  }
  document.documentElement.append(overlay);

  const css = `
    .pill {
      --enter: 160ms cubic-bezier(0.2, 0, 0, 1);
      display: flex;
      align-items: center;
      box-sizing: border-box;
      height: 28px;
      padding: 0 10px;
      border-radius: 14px;
      background: rgba(30, 30, 32, 0.55);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      backdrop-filter: blur(20px) saturate(180%);
      box-shadow: inset 0 0 0 0.5px rgba(255,255,255,0.12), 0 2px 8px rgba(0,0,0,0.25);
      color: rgba(255,255,255,0.95);
      font: 600 13px/28px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
      -webkit-font-smoothing: antialiased;
      white-space: nowrap;
      direction: ltr;
      opacity: 0;
      transform: scale(0.96);
      transform-origin: left center;
      transition: opacity 200ms ease-out;
      pointer-events: none;
    }
    .pill.shown {
      opacity: 1;
      transform: scale(1);
      transition: opacity var(--enter), transform var(--enter);
      pointer-events: auto;
    }
    .pill.fading { transform: scale(1); }
    button {
      appearance: none;
      border: 0;
      padding: 0;
      font: inherit;
      color: inherit;
      background: transparent;
      cursor: pointer;
      border-radius: 11px;
      height: 22px;
      display: grid;
      place-items: center;
    }
    button:hover { background: rgba(255,255,255,0.15); }
    button:focus-visible { outline: 2px solid white; outline-offset: -2px; }
    .step {
      width: 22px;
      max-width: 0;
      opacity: 0;
      overflow: hidden;
      transition: max-width var(--enter), opacity var(--enter), margin var(--enter);
    }
    .pill:is(:hover, :focus-within) .step { max-width: 22px; opacity: 1; }
    .pill:is(:hover, :focus-within) .step:first-child { margin-right: 4px; }
    .pill:is(:hover, :focus-within) .step:last-child { margin-left: 4px; }
    @media (prefers-reduced-motion: reduce) {
      .pill, .pill.shown, .pill.fading { transform: none; transition-property: opacity; }
      .step { transition-property: opacity; }
    }
  `;

  if ("adoptedStyleSheets" in shadow && typeof CSSStyleSheet.prototype.replaceSync === "function") {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    shadow.adoptedStyleSheets = [sheet];
  } else {
    const style = document.createElement("style");
    style.textContent = css;
    shadow.append(style);
  }

  const pill = document.createElement("div");
  pill.className = "pill";
  pill.setAttribute("role", "group");
  pill.setAttribute("aria-label", "Playback speed");
  const readout = document.createElement("span");
  readout.setAttribute("aria-live", "polite");

  function overlayButton(label, action, path) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", label);
    if (path) {
      button.className = "step";
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      const glyph = document.createElementNS(ns, "path");
      svg.setAttribute("width", "12");
      svg.setAttribute("height", "12");
      svg.setAttribute("viewBox", "0 0 12 12");
      svg.setAttribute("aria-hidden", "true");
      glyph.setAttribute("d", path);
      glyph.setAttribute("stroke", "currentColor");
      glyph.setAttribute("stroke-width", "1.5");
      glyph.setAttribute("stroke-linecap", "round");
      svg.append(glyph);
      button.append(svg);
    } else {
      button.append(readout);
    }
    button.addEventListener("click", () => {
      if (overlayVideo?.isConnected) actions[action](overlayVideo);
    });
    return button;
  }

  const reset = overlayButton("Reset speed", "reset");
  const slower = overlayButton("Slower", "slower", "M2 6h8");
  const faster = overlayButton("Faster", "faster", "M2 6h8M6 2v8");
  pill.append(slower, reset, faster);
  shadow.append(pill);

  for (const type of ["pointerdown", "mousedown", "click"]) {
    pill.addEventListener(type, (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
  }

  let overlayVideo = null;
  let frame = 0;
  let idleTimer;
  let closeTimer;
  let flashTimer;
  let holdPointer = false;

  function updateReadout(video, message = formatRate(video.playbackRate)) {
    if (readout.textContent !== message) readout.textContent = message;
  }

  function closeOverlay() {
    clearTimeout(idleTimer);
    clearTimeout(closeTimer);
    clearTimeout(flashTimer);
    cancelAnimationFrame(frame);
    closeTimer = undefined;
    flashTimer = undefined;
    holdPointer = false;
    overlayVideo = null;
    pill.classList.remove("shown", "fading");
    if (hasPopover && overlay.matches(":popover-open")) overlay.hidePopover();
    overlay.style.setProperty("display", "none", "important");
  }

  function hide() {
    if (!overlayVideo || closeTimer) return;
    pill.classList.add("fading");
    pill.classList.remove("shown");
    closeTimer = setTimeout(() => {
      closeTimer = undefined;
      closeOverlay();
    }, 200);
  }

  function positionOverlay() {
    const rect = overlayVideo && visibleRect(overlayVideo);
    if (!rect || rect.width < 160 || rect.height < 90) {
      closeOverlay();
      return false;
    }
    overlay.style.setProperty("left", `${rect.left + 12}px`, "important");
    overlay.style.setProperty("top", `${rect.top + 12}px`, "important");
    return true;
  }

  function followVideo() {
    if (positionOverlay()) frame = requestAnimationFrame(followVideo);
  }

  function scheduleHide(delay) {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!holdPointer && !shadow.activeElement) hide();
    }, delay);
  }

  function show(video, delay = 1200, message) {
    if (!settings.showOverlay && !message) return;
    const wasOpen = Boolean(overlayVideo);
    if (overlayVideo && overlayVideo !== video) {
      clearTimeout(flashTimer);
      flashTimer = undefined;
    }
    overlayVideo = video;
    if (!positionOverlay()) return;

    if (!overlay.isConnected) document.documentElement.append(overlay);
    clearTimeout(closeTimer);
    closeTimer = undefined;
    if (!wasOpen) {
      overlay.style.setProperty("display", "block", "important");
      if (hasPopover) overlay.showPopover();
      // Give the transition a rendered starting style.
      pill.getBoundingClientRect();
      frame = requestAnimationFrame(followVideo);
    }
    pill.classList.remove("fading");
    pill.classList.add("shown");
    if (message) {
      clearTimeout(flashTimer);
      updateReadout(video, message);
      flashTimer = setTimeout(() => {
        flashTimer = undefined;
        if (settings.showOverlay) updateReadout(video);
        else hide();
      }, settings.showOverlay ? 900 : 1200);
    } else if (!flashTimer) {
      updateReadout(video);
    }
    scheduleHide(delay);
  }

  pill.addEventListener("pointerenter", () => { holdPointer = true; });
  pill.addEventListener("pointerleave", () => {
    holdPointer = false;
    scheduleHide(2000);
  });
  pill.addEventListener("focusout", () => scheduleHide(1200));

  document.addEventListener("pointermove", (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    if (!settings.showOverlay || holdPointer) return;
    const video = videoUnderPointer();
    if (video) show(video, 2000);
  }, { capture: true, passive: true });

  document.addEventListener("pointerout", (event) => {
    if (!event.relatedTarget) pointer = null;
  }, { capture: true, passive: true });

  function raiseOverlay() {
    const fullscreen = document.fullscreenElement ?? document.webkitFullscreenElement;
    // Chromium limits pointer hits to the fullscreen subtree, even for top-layer popovers.
    const parent = hasPopover && fullscreen instanceof HTMLVideoElement
      ? document.documentElement
      : fullscreen ?? document.documentElement;
    if (hasPopover && overlay.matches(":popover-open")) overlay.hidePopover();
    if (overlay.parentElement !== parent) parent.append(overlay);
    if (hasPopover && overlayVideo) overlay.showPopover();
  }

  document.addEventListener("fullscreenchange", raiseOverlay);
  document.addEventListener("webkitfullscreenchange", raiseOverlay);

  function seek(video, direction) {
    if (Number.isNaN(video.duration)) return;
    const offset = direction * settings.seekSeconds;
    video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + offset));
    if (settings.showOverlay) show(video, 1200, `${offset < 0 ? "−" : "+"}${Math.abs(offset)} s`);
  }

  function toggleOverlay(video) {
    settings.showOverlay = !settings.showOverlay;
    save({ showOverlay: settings.showOverlay }).catch(console.error);
    show(video, 1200, settings.showOverlay ? "Speed shown" : "Speed hidden");
  }

  const actions = {
    slower: (video) => setRate(video, video.playbackRate - settings.step),
    faster: (video) => setRate(video, video.playbackRate + settings.step),
    reset: (video) => setRate(video, 1),
    preferred: (video) => setRate(video, video.playbackRate === settings.preferredSpeed ? 1 : settings.preferredSpeed),
    rewind: (video) => seek(video, -1),
    advance: (video) => seek(video, 1),
    overlay: toggleOverlay,
  };
  const keys = new Map(SHORTCUTS.map(({ key, action }) => [key, actions[action]]));
  const nonEditingInputTypes = new Set(["button", "checkbox", "color", "file", "hidden", "image",
    "radio", "range", "reset", "submit"]);

  window.addEventListener("keydown", (event) => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.composedPath()[0];
    if (target?.isContentEditable || target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLInputElement && !nonEditingInputTypes.has(target.type))) return;

    const action = keys.get(event.key.toLowerCase());
    const video = action && activeVideo();
    if (!video) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void ready.then(() => { if (video.isConnected) action(video); });
  }, true);

  api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!["get", "set", "step"].includes(message?.type)) return;
    if (message.frameToken && message.frameToken !== frameToken) return;
    const video = activeVideo();
    if (!video) return;

    void ready.then(() => {
      if (!video.isConnected) return sendResponse();
      if (message.type === "set" && Number.isFinite(message.rate)) setRate(video, message.rate);
      if (message.type === "step" && (message.direction === 1 || message.direction === -1)) {
        setRate(video, video.playbackRate + message.direction * settings.step);
      }
      const result = { rate: video.playbackRate, host };
      if (message.discover) result.frameToken = frameToken;
      sendResponse(result);
    });
    return true;
  });
})();
