import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

export const DATA_PAYLOAD_BUDGET_BYTES = 6 * 1024 * 1024;
export const PRECACHE_DATA_BUDGET_BYTES = 8 * 1024 * 1024;

function listFiles(directory) {
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
    throw new Error(`Missing required directory: ${directory}`);
  }

  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(entryPath) : entry.isFile() ? [entryPath] : [];
  });
}

function relativePosix(rootDirectory, filePath) {
  return path.relative(rootDirectory, filePath).split(path.sep).join(path.posix.sep);
}

function readAssetArray(source, name, swPath) {
  const match = source.match(new RegExp(`const\\s+${name}\\s*=\\s*(\\[[\\s\\S]*?\\]);`));
  if (!match) {
    throw new Error(`Missing ${name} in ${swPath}`);
  }
  const assets = vm.runInNewContext(match[1], {}, { filename: swPath });
  if (!Array.isArray(assets)) {
    throw new Error(`${name} must be an array in ${swPath}`);
  }
  return Array.from(assets);
}

export function readPrecacheAssetPaths({ outputDirectory }) {
  const swPath = path.join(outputDirectory, "sw.js");
  if (!fs.existsSync(swPath)) {
    throw new Error(`Missing required file: ${swPath}`);
  }

  const source = fs.readFileSync(swPath, "utf8");
  return {
    required: [...readAssetArray(source, "REQUIRED_ASSET_PATHS", swPath)],
    optional: [...readAssetArray(source, "OPTIONAL_ASSET_SOURCE_PATHS", swPath)]
  };
}

export function readPrecacheAssetRequests({ outputDirectory }) {
  const swPath = path.join(outputDirectory, "sw.js");
  if (!fs.existsSync(swPath)) {
    throw new Error(`Missing required file: ${swPath}`);
  }

  const source = fs.readFileSync(swPath, "utf8");
  const versionMatch = source.match(/const\s+ASSET_VERSION\s*=\s*"([^"]+)"/);
  if (!versionMatch) {
    throw new Error(`Missing ASSET_VERSION in ${swPath}`);
  }
  const version = versionMatch[1];
  const appendVersion = (asset) => `${asset}?v=${version}`;
  return {
    required: readAssetArray(source, "REQUIRED_ASSET_PATHS", swPath).map(appendVersion),
    optional: readAssetArray(source, "OPTIONAL_ASSET_SOURCE_PATHS", swPath).map(appendVersion)
  };
}

function assetPathname(asset) {
  if (typeof asset !== "string" || !asset.startsWith("./")) {
    throw new Error(`Precache asset must be a relative ./ path: ${String(asset)}`);
  }

  const pathname = new URL(asset, "https://performance-budget.invalid/").pathname;
  const relativePath = pathname.replace(/^\//, "");
  const normalizedPath = path.posix.normalize(relativePath || "index.html");
  if (normalizedPath === ".." || normalizedPath.startsWith("../")) {
    throw new Error(`Precache asset escapes output directory: ${asset}`);
  }
  return normalizedPath;
}

function measureDataFiles({ outputDirectory, dataDirectory }) {
  const files = listFiles(dataDirectory).filter((filePath) => filePath.endsWith(".json"));
  if (files.length === 0) {
    throw new Error(`No JSON data files found in ${dataDirectory}`);
  }

  const bytes = files.reduce((total, filePath) => total + fs.readFileSync(filePath).byteLength, 0);
  return {
    bytes,
    files: files.map((filePath) => relativePosix(outputDirectory, filePath)).sort()
  };
}

function measurePrecacheAssets({ outputDirectory, precache }) {
  const requiredAssets = precache.required.map(assetPathname);
  const optionalAssets = precache.optional.map(assetPathname);
  const requiredSet = new Set(requiredAssets);
  const duplicateDeclarations = optionalAssets.filter((asset) => requiredSet.has(asset));
  if (duplicateDeclarations.length > 0) {
    throw new Error(`Precache asset declared as required and optional: ${duplicateDeclarations.join(", ")}`);
  }

  const assets = [...requiredAssets, ...optionalAssets];
  const uniqueAssets = [...new Set(assets)];
  const optionalAssetSet = new Set(optionalAssets);
  const missing = [];
  const optionalMissing = [];
  let bytes = 0;

  for (const assetPath of uniqueAssets) {
    const filePath = path.resolve(outputDirectory, assetPath);
    const relativePath = path.relative(path.resolve(outputDirectory), filePath);
    if (relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
      throw new Error(`Precache asset escapes output directory: ${assetPath}`);
    }

    let entry;
    try {
      entry = fs.lstatSync(filePath);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!entry || !entry.isFile()) {
      if (entry?.isSymbolicLink()) {
        throw new Error(`Precache asset must not be a symbolic link: ${assetPath}`);
      }
      if (optionalAssetSet.has(assetPath)) {
        optionalMissing.push(assetPath);
      } else {
        missing.push(assetPath);
      }
      continue;
    }
    bytes += fs.readFileSync(filePath).byteLength;
  }

  if (missing.length > 0) {
    throw new Error(`Missing required precache assets: ${missing.join(", ")}`);
  }
  if (uniqueAssets.length === 0) {
    throw new Error("Service worker precaches no assets");
  }

  return { bytes, assets: uniqueAssets.sort(), optionalMissing };
}

export function measurePerformanceBudgets({ rootDirectory = process.cwd() } = {}) {
  const outputDirectory = path.join(rootDirectory, "dist-pages");
  const dataDirectory = path.join(outputDirectory, "data");
  const payload = measureDataFiles({ outputDirectory, dataDirectory });
  const precache = readPrecacheAssetPaths({ outputDirectory });
  const precacheAssets = measurePrecacheAssets({ outputDirectory, precache });

  return {
    payload,
    precache: precacheAssets,
    payloadBudgetBytes: DATA_PAYLOAD_BUDGET_BYTES,
    precacheBudgetBytes: PRECACHE_DATA_BUDGET_BYTES
  };
}

function formatBytes(bytes) {
  return `${bytes.toLocaleString("en-US")} bytes (${(bytes / 1024 / 1024).toFixed(2)} MiB)`;
}

export function checkPerformanceBudgets(options = {}) {
  const result = measurePerformanceBudgets(options);
  if (result.payload.bytes > result.payloadBudgetBytes) {
    throw new Error(`dist-pages/data exceeds 6 MiB: ${formatBytes(result.payload.bytes)}`);
  }
  if (result.precache.bytes > result.precacheBudgetBytes) {
    throw new Error(`Service-worker precache exceeds 8 MiB: ${formatBytes(result.precache.bytes)}`);
  }
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const result = checkPerformanceBudgets();
    console.log(`dist-pages/data: ${formatBytes(result.payload.bytes)} / 6 MiB`);
    console.log(`service-worker precache: ${formatBytes(result.precache.bytes)} / 8 MiB`);
    if (result.precache.optionalMissing.length > 0) {
      console.log(`optional missing: ${result.precache.optionalMissing.join(", ")}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
