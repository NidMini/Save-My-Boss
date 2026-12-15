import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppPrivy, privyEnabled } from "./privy";
import "./styles.css";

const app = <App />;
createRoot(document.getElementById("root")).render(privyEnabled ? <AppPrivy>{app}</AppPrivy> : app);
