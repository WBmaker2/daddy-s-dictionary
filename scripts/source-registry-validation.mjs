import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const HEX_SHA256 = /^[a-f0-9]{64}$/;
const PERMISSION_EVIDENCE_TYPES = new Set(["public-url", "repository-record"]);
const SOURCE_CLASSES = new Set(["official-curriculum", "dictionary", "product-policy", "textbook", "learning-extension"]);

export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function requireString(value, label) {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${label} is required`);
}

export function validateRegistry(registry, { rootDir = process.cwd() } = {}) {
  if (!registry || registry.schemaVersion !== 1 || !Array.isArray(registry.sources)) {
    throw new Error("source registry must have schemaVersion 1 and sources[]");
  }
  const sourceIds = new Set();
  for (const [index, source] of registry.sources.entries()) {
    const label = `sources[${index}]`;
    requireString(source.id, `${label}.id`);
    requireString(source.registryId, `${label}.registryId`);
    if (source.id !== source.registryId) throw new Error(`${label}.id must match registryId`);
    const id = source.registryId;
    if (sourceIds.has(id)) throw new Error(`duplicate registryId ${id}`);
    sourceIds.add(id);
    requireString(source.title ?? source.name, `${label}.title`);
    if (typeof source.sourceClass !== "string" || !SOURCE_CLASSES.has(source.sourceClass)) {
      throw new Error(`${label}.sourceClass must be one of ${[...SOURCE_CLASSES].join(", ")}`);
    }
    requireString(source.publisher ?? source.owner, `${label}.publisher/owner`);
    requireString(source.url, `${label}.url`);
    if (!/^https:\/\//.test(source.url)) throw new Error(`${label}.url must be https`);
    requireString(source.retrievalMethod, `${label}.retrievalMethod`);
    requireString(source.retrievedAt, `${label}.retrievedAt`);
    if (source.licenseStatus !== "verified") throw new Error(`${id} licenseStatus must be verified`);
    if (!source.permissionEvidence || typeof source.permissionEvidence !== "object") {
      throw new Error(`${id} permissionEvidence is required`);
    }
    requireString(source.permissionEvidence.type, `${id}.permissionEvidence.type`);
    if (!PERMISSION_EVIDENCE_TYPES.has(source.permissionEvidence.type)) {
      throw new Error(`${id}.permissionEvidence.type is unsupported`);
    }
    requireString(source.permissionEvidence.ref, `${id}.permissionEvidence.ref`);
    if (source.permissionEvidence.type === "repository-record") {
      const evidencePath = path.isAbsolute(source.permissionEvidence.ref)
        ? source.permissionEvidence.ref
        : path.resolve(rootDir, source.permissionEvidence.ref);
      if (!fs.existsSync(evidencePath)) throw new Error(`${id} repository permission evidence is missing: ${source.permissionEvidence.ref}`);
    }
    if (!Array.isArray(source.approvedFor) || source.approvedFor.length === 0) throw new Error(`${id}.approvedFor is required`);
  }
  const artifacts = registry.artifacts ?? registry.sources.flatMap((source) => source.artifacts ?? []);
  if (!Array.isArray(artifacts)) throw new Error("source registry artifacts must be an array");
  const artifactIds = new Set();
  for (const [index, artifact] of artifacts.entries()) {
    const label = `artifacts[${index}]`;
    for (const field of ["artifactId", "scopeId", "registryId", "artifactType", "artifactSha256", "extractedInputSha256", "parserVersion", "retrievedAt", "sourceLink"]) {
      requireString(artifact[field], `${label}.${field}`);
    }
    if (!sourceIds.has(artifact.registryId)) throw new Error(`${artifact.artifactId} references unknown registryId`);
    if (!HEX_SHA256.test(artifact.artifactSha256) || !HEX_SHA256.test(artifact.extractedInputSha256)) {
      throw new Error(`${artifact.artifactId} hashes must be concrete SHA-256 values`);
    }
    if (artifactIds.has(artifact.artifactId)) throw new Error(`duplicate artifactId ${artifact.artifactId}`);
    artifactIds.add(artifact.artifactId);
  }
  return { sourceIds, artifactIds, artifacts, sourceById: new Map(registry.sources.map((source) => [source.registryId, source])) };
}

export function validateArtifactBytes({ artifact, registry, sourceBytes, extractedBytes, rootDir = process.cwd() }) {
  const index = validateRegistry(registry, { rootDir });
  const metadata = index.artifacts.find((item) => item.artifactId === artifact.artifactId);
  if (!metadata) throw new Error(`unknown artifact ${artifact.artifactId}`);
  if (metadata.scopeId !== artifact.scopeId || metadata.registryId !== artifact.registryId) throw new Error("artifact metadata does not match registry");
  if (sha256(sourceBytes) !== metadata.artifactSha256) throw new Error(`${artifact.artifactId} artifactSha256 mismatch`);
  if (sha256(extractedBytes) !== metadata.extractedInputSha256) throw new Error(`${artifact.artifactId} extractedInputSha256 mismatch`);
  const source = index.sourceById.get(metadata.registryId);
  if (source.licenseStatus !== "verified" || !source.permissionEvidence) throw new Error(`${metadata.registryId} is not verified for import`);
  return { metadata, source };
}

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function resolveFromRoot(rootDir, filePath) {
  return path.isAbsolute(filePath) ? filePath : path.resolve(rootDir, filePath);
}
