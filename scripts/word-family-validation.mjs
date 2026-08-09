import { validateRegistry } from "./source-registry-validation.mjs";
import { buildCanonicalLookup, validateAliasPayload } from "./word-family-rules.mjs";

function snapshotRecords(words) {
  return (Array.isArray(words) ? words : [])
    .filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry))
    .map(({ word, category, id }) => ({ term: word, category, id }));
}

export function validateCanonicalIdSnapshot(words, canonicalSnapshot) {
  if (!canonicalSnapshot) return [];
  const expected = canonicalSnapshot.records ?? canonicalSnapshot;
  return JSON.stringify(snapshotRecords(words)) === JSON.stringify(expected)
    ? []
    : ["canonical ID snapshot does not match current canonical records"];
}

function sortedValues(value) {
  return Array.isArray(value) ? [...value].sort() : value;
}

function comparePayloadSources(payload, registry, referencedSourceIds, errors) {
  const payloadSources = payload?.sources ?? [];
  const payloadById = new Map();
  for (const [index, source] of payloadSources.entries()) {
    const sourceId = source?.id ?? source?.registryId;
    if (payloadById.has(sourceId)) errors.push(`payload source ${sourceId} is duplicated`);
    payloadById.set(sourceId, source);
    if (!sourceId) errors.push(`payload source ${index} has no ID`);
  }
  const registryById = new Map();
  const registrySources = registry && typeof registry === "object" && !Array.isArray(registry) && Array.isArray(registry.sources)
    ? registry.sources
    : [];
  for (const [index, source] of registrySources.entries()) {
    if (!source || typeof source !== "object" || Array.isArray(source)) continue;
    registryById.set(source.registryId ?? source.id, source);
  }
  const sourceIds = new Set([...payloadById.keys(), ...referencedSourceIds]);
  for (const sourceId of sourceIds) {
    const payloadSource = payloadById.get(sourceId);
    const registrySource = registryById.get(sourceId);
    if (!payloadSource) {
      errors.push(`payload source ${sourceId} is missing from alias payload`);
      continue;
    }
    if (!registrySource) {
      errors.push(`payload source ${sourceId} is missing from source registry`);
      continue;
    }
    const expectedName = registrySource.name ?? registrySource.title;
    const actualName = payloadSource.name ?? payloadSource.title;
    const fields = [
      ["sourceClass", payloadSource.sourceClass, registrySource.sourceClass],
      ["name/title", actualName, expectedName],
      ["url", payloadSource.url, registrySource.url],
      ["licenseStatus", payloadSource.licenseStatus, registrySource.licenseStatus]
    ];
    for (const [field, actual, expected] of fields) {
      if (actual !== expected) errors.push(`payload source ${sourceId} ${field} does not match registry`);
    }
    if (JSON.stringify(sortedValues(payloadSource.approvedFor)) !== JSON.stringify(sortedValues(registrySource.approvedFor))) {
      errors.push(`payload source ${sourceId} approvedFor does not match registry`);
    }
    if (JSON.stringify(payloadSource.permissionEvidence) !== JSON.stringify(registrySource.permissionEvidence)) {
      errors.push(`payload source ${sourceId} permissionEvidence does not match registry`);
    }
  }
}

export function validateWordFamilyData({ words = [], payload, registry, canonicalSnapshot = null } = {}) {
  const errors = [];
  const canonicalLookup = (() => {
    try { return buildCanonicalLookup(words); } catch (error) { errors.push(error.message); return new Map(); }
  })();

  const registryIsObject = registry && typeof registry === "object" && !Array.isArray(registry);
  if (!registryIsObject) {
    errors.push(`source registry: ${registry == null ? "required" : "must be an object"}`);
  }
  const sourcesAreArray = registryIsObject && Array.isArray(registry.sources);
  if (registryIsObject && !sourcesAreArray) {
    errors.push("source registry: sources must be an array");
  }
  const invalidRegistryEntries = (sourcesAreArray ? registry.sources : []).flatMap((source, index) =>
    !source || typeof source !== "object" || Array.isArray(source)
      ? [`source registry: sources[${index}] must be an object`]
      : []
  );
  errors.push(...invalidRegistryEntries);
  const artifactsAreArray = registryIsObject && Array.isArray(registry.artifacts);
  if (registryIsObject && !artifactsAreArray) {
    errors.push("source registry: artifacts must be an array");
  }
  const invalidArtifactEntries = (artifactsAreArray ? registry.artifacts : []).flatMap((artifact, index) =>
    !artifact || typeof artifact !== "object" || Array.isArray(artifact)
      ? [`source registry: artifacts[${index}] must be an object`]
      : []
  );
  errors.push(...invalidArtifactEntries);
  if (registryIsObject && sourcesAreArray && artifactsAreArray && invalidRegistryEntries.length === 0 && invalidArtifactEntries.length === 0) {
    try {
      validateRegistry(registry);
    } catch (error) {
      errors.push(`source registry: ${error.message}`);
    }
  }
  const hasSchoolCore = words.some((word) => word?.sourceTier === "school-core");
  errors.push(...(validateAliasPayload(payload, { words, allowRuntimeCollisions: hasSchoolCore }).errors ?? []));
  comparePayloadSources(payload, registry, [...new Set((payload?.aliases ?? []).flatMap((alias) => alias.sourceRefs ?? []))], errors);

  errors.push(...validateCanonicalIdSnapshot(words, canonicalSnapshot));

  const verificationClasses = { official: 0, "dictionary-verified": 0, "product-policy": 0 };
  for (const alias of payload?.aliases ?? []) {
    if (Object.hasOwn(verificationClasses, alias.verificationClass)) verificationClasses[alias.verificationClass] += 1;
    if (!canonicalLookup.has(String(words.find((word) => word && typeof word === "object" && word.id === alias.canonicalId)?.word ?? "").toLowerCase())) {
      errors.push(`alias ${alias.alias} canonicalId is unresolved`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: { aliasTotal: payload?.aliases?.length ?? 0, verificationClasses }
  };
}
