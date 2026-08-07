import { validateRegistry } from "./source-registry-validation.mjs";
import { buildCanonicalLookup, validateAliasPayload } from "./word-family-rules.mjs";

function snapshotRecords(words) {
  return (words ?? []).map(({ word, category, id }) => ({ term: word, category, id }));
}

export function validateWordFamilyData({ words = [], payload, registry, canonicalSnapshot = null } = {}) {
  const errors = [];
  const canonicalLookup = (() => {
    try { return buildCanonicalLookup(words); } catch (error) { errors.push(error.message); return new Map(); }
  })();

  try {
    validateRegistry(registry);
  } catch (error) {
    errors.push(`source registry: ${error.message}`);
  }
  errors.push(...(validateAliasPayload(payload, { words }).errors ?? []));

  if (canonicalSnapshot) {
    const expected = canonicalSnapshot.records ?? canonicalSnapshot;
    if (JSON.stringify(snapshotRecords(words)) !== JSON.stringify(expected)) {
      errors.push("canonical ID snapshot does not match current canonical records");
    }
  }

  const verificationClasses = { official: 0, "dictionary-verified": 0, "product-policy": 0 };
  for (const alias of payload?.aliases ?? []) {
    if (Object.hasOwn(verificationClasses, alias.verificationClass)) verificationClasses[alias.verificationClass] += 1;
    if (!canonicalLookup.has(String(words.find((word) => word.id === alias.canonicalId)?.word ?? "").toLowerCase())) {
      errors.push(`alias ${alias.alias} canonicalId is unresolved`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: { aliasTotal: payload?.aliases?.length ?? 0, verificationClasses }
  };
}
