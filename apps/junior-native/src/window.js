if (window === window.top && location.origin === "http://127.0.0.1:18573") {
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      if (!document.getElementById("junior-inter-font")) {
        const fontLink = document.createElement("link");
        fontLink.id = "junior-inter-font";
        fontLink.rel = "stylesheet";
        fontLink.href =
          "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap";
        document.head.append(fontLink);
      }
      const controls = document.createElement("div");
      controls.id = "junior-controls";
      function button(label, glyph, action) {
        const element = document.createElement("button");
        element.type = "button";
        element.title = label;
        element.setAttribute("aria-label", label);
        element.textContent = glyph;
        element.addEventListener("click", () => window.ipc.postMessage(action));
        controls.append(element);
        return element;
      }
      button("Minimize", "\uE921", "minimize");
      const maximize = button("Maximize", "\uE922", "maximize");
      button("Close", "\uE8BB", "close");
      document.body.append(controls);
      function update() {
        const large =
          window.innerWidth >= screen.availWidth && window.innerHeight >= screen.availHeight;
        maximize.textContent = large ? "\uE923" : "\uE922";
        maximize.title = large ? "Restore" : "Maximize";
        maximize.setAttribute("aria-label", maximize.title);
      }
      window.addEventListener("resize", update);
      update();
      const plugIcon =
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>';
      function syncConnectApps() {
        const searchBtn = document.querySelector('[data-testid="sidebar-search-trigger"]');
        if (!searchBtn || !searchBtn.parentElement) return;
        const row = searchBtn.parentElement;
        const sidebar = document.querySelector('[data-slot="sidebar-inner"]') || document;
        const connectBtn = Array.from(sidebar.querySelectorAll("button")).find(
          (btn) =>
            btn.id !== "junior-connect-apps-btn" &&
            btn.textContent?.trim().includes("Connect apps"),
        );
        if (!connectBtn) return;
        connectBtn.setAttribute("data-junior-hidden-connect", "");
        const accountBtn = Array.from(
          connectBtn.parentElement?.querySelectorAll("button") || [],
        ).find((btn) => btn !== connectBtn && !btn.hasAttribute("data-junior-hidden-connect"));
        if (accountBtn) {
          const rawLabel =
            accountBtn.getAttribute("aria-label") ||
            accountBtn.getAttribute("title") ||
            accountBtn.textContent?.trim() ||
            "";
          const cleanName =
            rawLabel
              .replace(/\s*account\s*menu\s*/i, "")
              .replace(/^for\s+/i, "")
              .trim() || "Account";
          const initial = (accountBtn.textContent?.trim() || cleanName).slice(0, 1).toUpperCase();
          if (accountBtn.getAttribute("data-junior-account-name") !== cleanName) {
            accountBtn.setAttribute("data-junior-account-name", cleanName);
          }
          if (accountBtn.getAttribute("data-junior-account-initial") !== initial) {
            accountBtn.setAttribute("data-junior-account-initial", initial);
          }
        }
        let existing = row.querySelector("#junior-connect-apps-btn");
        if (!existing) {
          existing = document.createElement("button");
          existing.id = "junior-connect-apps-btn";
          existing.type = "button";
          existing.title = "Connect apps";
          existing.setAttribute("aria-label", "Connect apps");
          existing.innerHTML = plugIcon;
          existing.addEventListener("click", () => connectBtn.click());
          const plusBtn = row.querySelector("button:last-child");
          if (plusBtn) {
            row.insertBefore(existing, plusBtn);
          } else {
            row.append(existing);
          }
        }
      }
      const observer = new MutationObserver(syncConnectApps);
      observer.observe(document.body, { childList: true, subtree: true });
      syncConnectApps();
      document.addEventListener("mousedown", (event) => {
        if (event.button !== 0 || event.clientY > 40 || !event.isTrusted) return;
        if (
          event.target.closest(
            "button,a,input,textarea,select,[role=button],[role=separator],[contenteditable],hr",
          )
        )
          return;
        if (
          !event.target.closest('[data-testid="chat-header"],.app-drag,#junior-controls') &&
          event.target !== document.body
        )
          return;
        event.preventDefault();
        if (event.detail === 2) {
          window.ipc.postMessage("maximize");
          return;
        }
        const move = (next) => {
          if (Math.hypot(next.clientX - event.clientX, next.clientY - event.clientY) < 4) return;
          document.removeEventListener("mousemove", move);
          if (next.buttons === 1) window.ipc.postMessage("drag");
        };
        document.addEventListener("mousemove", move);
        document.addEventListener(
          "mouseup",
          () => document.removeEventListener("mousemove", move),
          { once: true },
        );
      });
    },
    { once: true },
  );
}
