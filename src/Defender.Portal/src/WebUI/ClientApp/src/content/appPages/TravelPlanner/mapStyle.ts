import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export const OPEN_FREE_MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

let workerConfigured = false;

export const configureMapWorker = () => {
  if (workerConfigured) return;
  setWorkerUrl(workerUrl);
  workerConfigured = true;
};
