import { cp, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const deployDirectory = resolve(scriptDirectory, "..");
const overlayPath = join(deployDirectory, "homeserver-overlay", "topology", "exchange.json");
const homeServerRoot = resolve(process.argv[2] ?? process.env.HOMESERVER_ROOT ?? "");
const outputRoot = join(deployDirectory, "staged", "homeserver");
const sourceDocs = join(homeServerRoot, "docs");
const outputDocs = join(outputRoot, "docs");
const publicOutputDirectory = join(outputRoot, "ubuntu", "mnt", "system-data", "ubuntu", "home-server-map");

if (!process.argv[2] && !process.env.HOMESERVER_ROOT) {
  throw new Error("Pass the HomeServer repository path or set HOMESERVER_ROOT.");
}

const overlay = JSON.parse(await readFile(overlayPath, "utf8"));
const topologyPath = join(sourceDocs, "home-server-topology.json");
const topology = JSON.parse(await readFile(topologyPath, "utf8"));

if (topology.nodes.some(node => node.id === overlay.node.id)) {
  throw new Error(`Topology already contains ${overlay.node.id}.`);
}

const group = topology.groups.find(candidate => candidate.id === overlay.groupId);
if (!group) {
  throw new Error(`Topology does not contain group ${overlay.groupId}.`);
}

await mkdir(outputDocs, { recursive: true });
const deployRealPath = await realpath(deployDirectory);
const outputRealPath = await realpath(outputDocs);
const outputRelative = relative(deployRealPath, outputRealPath);
if (!outputRelative || outputRelative === ".." || outputRelative.startsWith(`..${sep}`)) {
  throw new Error("Staged output must remain inside the Exchange deploy package.");
}

await cp(topologyPath, join(outputDocs, "home-server-topology.json"));
await cp(join(sourceDocs, "home-server-map.html"), join(outputDocs, "home-server-map.html"));
await cp(join(sourceDocs, "generate-home-server-map.js"), join(outputDocs, "generate-home-server-map.js"));
const publicTopologyPath = join(sourceDocs, "home-server-public-topology.json");
await cp(publicTopologyPath, join(outputDocs, "home-server-public-topology.json"));
await cp(join(sourceDocs, "generate-home-server-public-map.js"), join(outputDocs, "generate-home-server-public-map.js"));

topology.nodes.push(overlay.node);
group.nodes.push(overlay.node.id);
topology.layout ??= {};
topology.layout.positions ??= {};
topology.layout.positions[overlay.node.id] = overlay.position;
topology.edges.push(...overlay.edges);
await writeFile(join(outputDocs, "home-server-topology.json"), `${JSON.stringify(topology, null, 2)}\n`);

const ids = new Set(topology.nodes.map(node => node.id));
if (ids.size !== topology.nodes.length) {
  throw new Error("Generated topology has duplicate node IDs.");
}

for (const [from, to] of topology.edges) {
  if (!ids.has(from) || !ids.has(to)) {
    throw new Error(`Generated edge references a missing node: ${from} -> ${to}.`);
  }
}

for (const node of topology.nodes) {
  if (!topology.layout.positions[node.id]) {
    throw new Error(`Generated topology has no layout position for ${node.id}.`);
  }
}

const generation = spawnSync(process.execPath, [join(outputDocs, "generate-home-server-map.js")], {
  cwd: outputDocs,
  encoding: "utf8"
});

if (generation.status !== 0) {
  throw new Error(generation.stderr || generation.stdout || "HomeServer map generation failed.");
}

const generatedMap = await readFile(join(outputDocs, "home-server-map.html"), "utf8");
if (!generatedMap.includes(`\"id\": \"${overlay.node.id}\"`)) {
  throw new Error("Generated map does not contain the Exchange node.");
}

const publicTopology = JSON.parse(await readFile(join(outputDocs, "home-server-public-topology.json"), "utf8"));
const publicApps = publicTopology.nodes.find(node => node.id === "defender-apps");
if (!publicApps) {
  throw new Error("Public topology does not contain defender-apps.");
}

publicApps.meta = "Kubernetes and container workloads";
publicApps.details = [
  "Product services run across Kubernetes and container platforms.",
  "The public view groups workloads without exposing private infrastructure or service-level connections."
];
await writeFile(join(outputDocs, "home-server-public-topology.json"), `${JSON.stringify(publicTopology, null, 2)}\n`);

await mkdir(publicOutputDirectory, { recursive: true });
const publicGeneration = spawnSync(process.execPath, [join(outputDocs, "generate-home-server-public-map.js")], {
  cwd: outputDocs,
  encoding: "utf8"
});

if (publicGeneration.status !== 0) {
  throw new Error(publicGeneration.stderr || publicGeneration.stdout || "Public HomeServer map generation failed.");
}

const publicMapPath = join(publicOutputDirectory, "index.html");
const publicMap = await readFile(publicMapPath, "utf8");
const publicData = `${JSON.stringify(publicTopology)}\n${publicMap}`;
const privatePatterns = [
  /\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/,
  /\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b/,
  /\b192\.168\.\d{1,3}\.\d{1,3}\b/,
  /\b(?:10|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}\/\d{1,2}\b/,
  /\b[a-z0-9-]+\.home\.coded-by-danil\.dev\b/i,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i,
  /\b(?:LXC|VM)\s*\d+\b/i,
  /(?:localhost|127\.0\.0\.1|[a-z][a-z0-9.-]+):\d{2,5}\b/i,
  /\b(?:password|credential|token)\s*[:=]/i
];

for (const pattern of privatePatterns) {
  if (pattern.test(publicData)) {
    throw new Error(`Generated public map matched private-data pattern ${pattern}.`);
  }
}

if (publicApps.meta !== "Kubernetes and container workloads" || !publicMap.includes(publicApps.meta)) {
  throw new Error("Public map does not contain the sanitized workload summary.");
}

console.log(`Staged ${topology.nodes.length} private nodes and ${topology.edges.length} edges under ${outputDocs}`);
console.log(`Staged ${publicTopology.nodes.length} sanitized public nodes and ${publicTopology.edges.length} edges under ${publicOutputDirectory}`);
