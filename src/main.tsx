import React from "react";
import ReactDOM from "react-dom/client";
import { flushSync } from "react-dom";
import "@fontsource/dynapuff/700.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource-variable/noto-sans-kr";
import "lenis/dist/lenis.css";
import "./styles.css";
import { ArchiveRouter } from "./components/ArchiveRouter";
import { isArchiveSwitch } from "./lib/navigation";

window.addEventListener("pageswap", (event) => {
  if (!isArchiveSwitch(window.location.href, event.activation?.entry.url)) {
    event.viewTransition?.skipTransition();
  }
});

// Commit the incoming React page before the browser captures it for a transition.
const root = ReactDOM.createRoot(document.getElementById("root")!);
flushSync(() => {
  root.render(
    <React.StrictMode>
      <ArchiveRouter />
    </React.StrictMode>,
  );
});
