# Subject Reading Policy v1

- Policy ID: `subject-reading-v1`
- Dataset: `data/subject-reading-words.json`
- Scope: science, society, math, arts, and digital reading vocabulary

## Purpose

This layer adds 500 student-helpful reading terms that appear in subject-area explanations, charts, reports, and digital reading contexts. It is a learning aid and does not claim that a term appears in a particular Korean textbook, grade, publisher, edition, curriculum list, or examination.

The output is balanced at 100 terms per domain so that the five reading contexts remain discoverable. The balance is a product design constraint, not a frequency or official difficulty claim.

## Candidate boundary

The candidate artifact is a repository-authored curated list: `data/source-artifacts/subject-reading-candidates.json`. Candidates are normalized and de-duplicated against the existing canonical words, forms, school-core output, and first learning-extension batch before selection. The selected candidate artifact and output hash are recorded in `data/source-registry.json`.

## Meaning and content boundary

Where a local `krdict-reader` review seed is available, Korean glosses and part-of-speech hints are retained with that dictionary provenance only after the subject sense is reviewed. Known technical homonyms use explicit curated sense corrections and are marked with `subject-reading-authored-content-v1`; they are not copied textbook definitions. Student examples, reading bands, domain labels, and metadata are authored in this repository. Examples must use the canonical term, and one template may not exceed 10% within a domain. Pronunciation uses browser speech when no verified IPA is available.

## Runtime provenance gate

The browser loader checks every candidate, meaning, pronunciation, example, and metadata source reference against the committed `source-registry.json`, including verified license status and `approvedFor`. If the registry binding is missing, the optional subject-reading layer is rejected while the base dictionary remains usable.

## Release gate

The dataset must pass exact total and per-domain counts, append-only IDs, canonical/form collision checks, source-reference checks, non-empty meanings and examples, search-keyword checks, and template-diversity checks. This policy cannot be used as textbook coverage evidence or as a replacement for the separate textbook coverage manifest.
