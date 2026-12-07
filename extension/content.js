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
    redock();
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
          if (!flashTimer) updateReadout(video);
        } else if (rate === 1 && state.desired !== null && state.desired !== 1 &&
                   performance.now() - state.appliedAt < 1500) {
          writeRate(video, state.desired);
        } else {
          state.ours = null;
          state.desired = rate;
          state.appliedAt = -Infinity;
          if (skin.feedback === "pill" && activeVideo() === video) show(video);
          else {
            // The site showed its own feedback for its own change; don't stack Tempo's on top.
            if (overlayMode === "bezel") closeOverlay();
            updateReadout(video);
          }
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

  // A skin is how Tempo looks on one site. YouTube gets a control inside its own control bar
  // and its own speed bezel for feedback. Every other site gets a floating pill in the site's font.
  const skin = /(^|\.)youtube(-nocookie)?\.com$/.test(host)
    ? { format: (rate) => `${Math.round(rate * 100) / 100}x`, dock: dockYouTube, docks: true, feedback: "bezel" }
    : { format: formatRate, dock: () => null, docks: false, feedback: "pill" };

  const css = `
    :host { all: initial; }
    .pill {
      --size: 32px;
      --inner: 26px;
      display: flex;
      align-items: center;
      box-sizing: border-box;
      height: var(--size);
      padding: 0 calc((var(--size) - var(--inner)) / 2);
      border-radius: calc(var(--size) / 2);
      color: rgb(255 255 255 / 0.96);
      font-family: var(--tempo-font, -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif);
      font-size: 13px;
      font-weight: 600;
      line-height: 1;
      font-variant-numeric: tabular-nums;
      -webkit-font-smoothing: antialiased;
      white-space: nowrap;
      direction: ltr;
      user-select: none;
    }
    .floating {
      background: rgb(28 28 30 / 0.62);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      backdrop-filter: blur(20px) saturate(180%);
      box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.14), 0 2px 10px rgb(0 0 0 / 0.22);
      opacity: 0;
      transform: scale(0.96);
      transform-origin: left center;
      transition: opacity 200ms ease-out;
      pointer-events: none;
    }
    .floating.shown {
      opacity: 1;
      transform: scale(1);
      transition: opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 160ms cubic-bezier(0.2, 0, 0, 1);
      pointer-events: auto;
    }
    .docked {
      --size: 40px;
      --inner: 32px;
      background: rgb(0 0 0 / 0.3);
      color: #fff;
      font-family: "YouTube Noto", Roboto, Arial, Helvetica, sans-serif;
      font-size: 14px;
      font-weight: 500;
    }
    button {
      all: unset;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: center;
      height: var(--inner);
      border-radius: calc(var(--inner) / 2);
      cursor: pointer;
      transition: background-color 120ms ease-out;
    }
    button:hover { background: rgb(255 255 255 / 0.16); }
    button:active { background: rgb(255 255 255 / 0.24); }
    button:focus-visible { box-shadow: inset 0 0 0 2px #fff; }
    .rate { min-width: 2.6em; padding: 0 8px; }
    .step {
      width: var(--inner);
      max-width: 0;
      opacity: 0;
      overflow: hidden;
      transition: max-width 160ms cubic-bezier(0.2, 0, 0, 1), opacity 160ms cubic-bezier(0.2, 0, 0, 1);
    }
    .pill:is(:hover, :focus-within) .step { max-width: var(--inner); opacity: 1; }
    svg { display: block; flex: none; }
    .bezel {
      display: none;
      position: absolute;
      left: 0;
      top: 0;
      transform: translateX(-50%);
      padding: 10px 20px;
      border-radius: 3px;
      background: rgb(0 0 0 / 0.6);
      color: #eee;
      font: 400 19px/1.3 "YouTube Noto", Roboto, Arial, Helvetica, sans-serif;
      white-space: nowrap;
      pointer-events: none;
    }
    .bezel.shown { display: block; }
    @media (prefers-reduced-motion: reduce) {
      .floating, .floating.shown { transform: none; transition-property: opacity; }
      .step { transition-property: opacity; }
    }
  `;

  function adopt(root) {
    if ("adoptedStyleSheets" in root && typeof CSSStyleSheet.prototype.replaceSync === "function") {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    } else {
      const style = document.createElement("style");
      style.textContent = css;
      root.append(style);
    }
  }

  const glyph = (d) => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const path = document.createElementNS(ns, "path");
    for (const [name, value] of Object.entries({ width: 12, height: 12, viewBox: "0 0 12 12", "aria-hidden": "true" })) {
      svg.setAttribute(name, value);
    }
    for (const [name, value] of Object.entries({ d, fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round" })) {
      path.setAttribute(name, value);
    }
    svg.append(path);
    return svg;
  };

  // One pill: slower, the rate (click resets), faster. `target` returns the video it controls.
  function makeControl(className, target) {
    const pill = document.createElement("div");
    pill.className = `pill ${className}`;
    pill.setAttribute("role", "group");
    pill.setAttribute("aria-label", "Playback speed");
    const rate = document.createElement("span");
    rate.setAttribute("aria-live", "polite");
    for (const [action, label, d] of [["slower", "Slower", "M2.5 6h7"], ["reset", "Normal speed or back"], ["faster", "Faster", "M2.5 6h7M6 2.5v7"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", label);
      button.className = d ? "step" : "rate";
      button.append(d ? glyph(d) : rate);
      button.addEventListener("click", () => {
        const video = target();
        if (video?.isConnected) actions[action](video);
      });
      pill.append(button);
    }
    for (const type of ["pointerdown", "mousedown", "click", "dblclick"]) {
      pill.addEventListener(type, (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
    }
    return {
      pill,
      set(text) { if (rate.textContent !== text) rate.textContent = text; },
    };
  }

  // YouTube: a pill next to the time display, so it shows and hides with YouTube's controls.
  const docks = new WeakMap();
  function dockYouTube(video) {
    const bar = video.closest(".html5-video-player")?.querySelector(".ytp-left-controls");
    if (!bar) return null;
    let dock = docks.get(video);
    if (!dock) {
      const element = document.createElement("tempo-speed");
      const root = element.attachShadow({ mode: "closed" });
      adopt(root);
      dock = { element, ...makeControl("docked", () => video) };
      root.append(dock.pill);
      element.style.setProperty("display", "flex", "important");
      element.style.setProperty("align-items", "center", "important");
      docks.set(video, dock);
    }
    if (dock.element.parentElement !== bar) {
      const time = bar.querySelector(".ytp-time-display");
      if (time) time.after(dock.element);
      else bar.append(dock.element);
    }
    dock.element.style.setProperty("display", settings.showOverlay ? "flex" : "none", "important");
    dock.set(skin.format(video.playbackRate));
    return dock;
  }

  let dockQueued = false;
  function redock() {
    if (dockQueued || !skin.docks) return;
    dockQueued = true;
    requestAnimationFrame(() => {
      dockQueued = false;
      for (const video of videos) skin.dock(video);
    });
  }

  // The floating layer lives in the browser's top layer, above the page and its fullscreen element.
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
  adopt(shadow);
  const floating = makeControl("floating", () => overlayVideo);
  const pill = floating.pill;
  const bezel = document.createElement("div");
  bezel.className = "bezel";
  shadow.append(pill, bezel);
  document.documentElement.append(overlay);

  let overlayVideo = null;
  let overlayMode = "pill";
  let frame = 0;
  let idleTimer;
  let closeTimer;
  let flashTimer;
  let holdPointer = false;
  let opened = false;

  function siteFont(video) {
    const font = getComputedStyle(video.parentElement ?? video).fontFamily;
    return /^["']?(times|serif)/i.test(font) ? "" : font;
  }

  function updateReadout(video, message = skin.format(video.playbackRate)) {
    docks.get(video)?.set(skin.format(video.playbackRate));
    if (overlayMode === "pill" && overlayVideo === video) floating.set(message);
  }

  function closeOverlay() {
    clearTimeout(idleTimer);
    clearTimeout(closeTimer);
    clearTimeout(flashTimer);
    cancelAnimationFrame(frame);
    closeTimer = undefined;
    flashTimer = undefined;
    holdPointer = false;
    opened = false;
    overlayVideo = null;
    pill.classList.remove("shown");
    bezel.classList.remove("shown");
    if (hasPopover && overlay.matches(":popover-open")) overlay.hidePopover();
    overlay.style.setProperty("display", "none", "important");
  }

  function hide() {
    if (!overlayVideo || closeTimer) return;
    if (overlayMode === "bezel") return closeOverlay();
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
    const [left, top] = overlayMode === "bezel"
      ? [rect.left + rect.width / 2, rect.top + rect.height * 0.1]
      : [rect.left + 12, rect.top + 12];
    overlay.style.setProperty("left", `${left}px`, "important");
    overlay.style.setProperty("top", `${top}px`, "important");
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

  function open(video, mode) {
    if (overlayVideo !== video || overlayMode !== mode) closeOverlay();
    overlayVideo = video;
    overlayMode = mode;
    if (!positionOverlay()) return false;
    if (!overlay.isConnected) document.documentElement.append(overlay);
    clearTimeout(closeTimer);
    closeTimer = undefined;
    if (!opened) {
      opened = true;
      overlay.style.setProperty("--tempo-font", mode === "pill" ? siteFont(video) : "", "important");
      overlay.style.setProperty("display", "block", "important");
      if (hasPopover) overlay.showPopover();
      // Give the transition a rendered starting style.
      pill.getBoundingClientRect();
      frame = requestAnimationFrame(followVideo);
    }
    return true;
  }

  // Pointer over a video: YouTube's control bar already shows the docked pill; elsewhere, float one.
  function hover(video) {
    if (!settings.showOverlay || skin.dock(video)) return;
    if (!open(video, "pill")) return;
    pill.classList.add("shown");
    if (!flashTimer) updateReadout(video);
    scheduleHide(2000);
  }

  // Feedback after a change. `message` overrides the rate text briefly, and shows even when hidden.
  function show(video, message) {
    if (!settings.showOverlay && !message) return;
    const docked = skin.dock(video);
    if (docked || skin.feedback === "bezel") {
      updateReadout(video);
      if (!open(video, "bezel")) return;
      bezel.textContent = message ?? skin.format(video.playbackRate);
      bezel.classList.add("shown");
      scheduleHide(message ? 1200 : 900);
      return;
    }
    if (!open(video, "pill")) return;
    pill.classList.add("shown");
    clearTimeout(flashTimer);
    flashTimer = undefined;
    if (message) {
      floating.set(message);
      flashTimer = setTimeout(() => {
        flashTimer = undefined;
        if (settings.showOverlay) updateReadout(video);
        else hide();
      }, settings.showOverlay ? 900 : 1200);
    } else {
      updateReadout(video);
    }
    scheduleHide(1200);
  }

  pill.addEventListener("pointerenter", () => { holdPointer = true; });
  pill.addEventListener("pointerleave", () => {
    holdPointer = false;
    scheduleHide(2000);
  });
  pill.addEventListener("focusout", () => scheduleHide(1200));

  document.addEventListener("pointermove", (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    if (holdPointer) return;
    const video = videoUnderPointer();
    if (video) hover(video);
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
    if (settings.showOverlay) show(video, `${offset < 0 ? "−" : "+"}${Math.abs(offset)} s`);
  }

  function toggleOverlay(video) {
    settings.showOverlay = !settings.showOverlay;
    save({ showOverlay: settings.showOverlay }).catch(console.error);
    for (const known of videos) skin.dock(known);
    show(video, settings.showOverlay ? "Speed shown" : "Speed hidden");
  }

  let resumeRate = null;
  const actions = {
    slower: (video) => setRate(video, video.playbackRate - settings.step),
    faster: (video) => setRate(video, video.playbackRate + settings.step),
    // R toggles: away from 1× it remembers the speed and resets; at 1× it goes back to that speed.
    reset: (video) => {
      if (video.playbackRate !== 1) {
        resumeRate = video.playbackRate;
        setRate(video, 1);
      } else {
        setRate(video, resumeRate ?? settings.preferredSpeed);
      }
    },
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
