# Learning Extension Policy v1

- Policy ID: `learning-extension-v1`
- Dataset: `data/learning-extension-words.json`
- Scope: student-helpful words outside the official curriculum, school-core baseline, and verified textbook scope

## Purpose

This layer increases the dictionary's practical range without changing the meaning of the official curriculum statistics. It is a learning aid, not a claim that a word appears in a particular Korean textbook, grade, publisher, or exam.

The first batch contains 500 previously absent lemmas selected from the NGSL 1.2 frequency order. Each record keeps its candidate source reference, content source references, learning band, and review status. Existing canonical IDs remain untouched.

## Candidate source

The New General Service List 1.2 is published by the New General Service List Project as a 2,809-word general-English learner list. The official page states that the list is licensed under CC BY-SA 4.0. The checked-in source artifact is `data/source-artifacts/NGSL_1.2_stats.csv`; its SHA-256 is recorded in `data/source-registry.json`.

Attribution: Browne, C., Culligan, B., and Phillips, J., *The New General Service List*, New General Service List Project. Adapted candidate selection is distributed under the same CC BY-SA 4.0 boundary.

## Meaning and example boundary

The candidate list determines which English lemmas are eligible. Korean meanings are short study-oriented selections derived from the checked-in review seed and may be edited for clarity. Example sentences are repository-authored learner sentences; they are not copied from textbooks or third-party example databases. Pronunciation uses browser speech when an IPA value is not available, and the data makes that limitation visible by keeping `pronunciationIpa` empty rather than inventing a transcription.

The local review seed is not a textbook corpus. Its dictionary-derived fields remain attributed to the registered dictionary source, while authored examples and learner-facing metadata use `learning-extension-authored-content-v1`.

## Release gate

The dataset must pass candidate deduplication, stable-ID, source-reference, meaning, example, search-keyword, and template-diversity validation. A future batch is appended only after those checks; it must not reorder or rewrite a previously released extension record.
