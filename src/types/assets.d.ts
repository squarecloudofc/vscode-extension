/** An icon's path data: esbuild keeps only its `d` (`iconPathPlugin` in esbuild.js). */
declare module "*.svg" {
  const d: string;
  export default d;
}

/** The webview's stylesheets: esbuild bundles them into dist/webview.css. */
declare module "*.css";

/** False in the production bundle (esbuild `define`): the preview's gallery is left out. */
declare const __PREVIEW__: boolean;
