import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAliasSearchIndex,
  detectAliasCollisions,
  normalizeAlias,
  stableSortAliases,
  validateAliasOverrides,
  validateAliasPayload
} from "./word-family-rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));

export function generateAliasPayload({ words, overrides, registry }) {
  const sources = registry.sources ?? [];
  const validation = validateAliasOverrides(overrides, { words, sources });
  if (validation.errors.length) throw new Error(validation.errors.join("\n"));
  const resolved = overrides.map((entry) => ({
    ...entry,
    canonicalId: validation.canonicalLookup.get(normalizeAlias(entry.canonicalTerm)).id
  }));
  const collisions = detectAliasCollisions(resolved, { words });
  if (collisions.multiTargetAliases.length > 0) {
    throw new Error(`aliases map to multiple canonical IDs: ${collisions.multiTargetAliases.join(", ")}`);
  }
  const index = buildAliasSearchIndex(resolved, { words });
  const aliases = stableSortAliases([...index.values()]).map((entry) => ({
    alias: entry.alias,
    normalizedAlias: normalizeAlias(entry.alias),
    canonicalId: entry.canonicalId,
    relation: entry.relation,
    verificationClass: entry.verificationClass,
    partOfSpeech: entry.partOfSpeech,
    senseRef: entry.senseRef,
    sourceRefs: entry.sourceRefs,
    verified: true
  }));
  const selectedSourceIds = new Set(aliases.flatMap((entry) => entry.sourceRefs));
  const outputSources = sources
    .filter((source) => selectedSourceIds.has(source.id))
    .map(({ id, registryId, name, sourceClass, url, licenseStatus, approvedFor, permissionEvidence }) => ({
      id,
      registryId,
      name,
      sourceClass,
      url,
      licenseStatus,
      approvedFor,
      permissionEvidence
    }));
  const stats = { total: aliases.length, inflection: 0, derivation: 0, "explicit-form": 0, "related-form": 0 };
  for (const entry of aliases) stats[entry.relation] += 1;
  const payload = { schemaVersion: 1, policyVersion: "kice-2022-word-family-v1", sources: outputSources, stats, aliases };
  const payloadValidation = validateAliasPayload(payload, { words });
  if (payloadValidation.errors.length) throw new Error(payloadValidation.errors.join("\n"));
  return payload;
}

export function main() {
  const payload = generateAliasPayload({
    words: readJson("data/words.json").words,
    overrides: readJson("data/word-family-overrides.json"),
    registry: readJson("data/source-registry.json")
  });
  fs.writeFileSync(path.join(ROOT, "data/word-aliases.json"), `${JSON.stringify(payload, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
