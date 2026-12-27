import { start } from "./boot";
import { Sidebar } from "./views/sidebar";

// The sidebar's bundle, `dist/sidebar.js`: it is always open, so it loads
// only its own view. Its styles are in the panels' `dist/webview.css`.
start({ sidebar: Sidebar });
