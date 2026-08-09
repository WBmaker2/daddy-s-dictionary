# Word Relations Policy v1

- Policy ID: `word-relations-v1`
- Dataset: `data/word-relations.json`
- Scope: idioms, collocations, derivatives, and synonyms linked to existing canonical cards

## Purpose

This layer helps learners connect a known headword with useful expressions and related words. It is a relation index, not an additional canonical dictionary list. A relation group never replaces a canonical word, changes its ID, or claims textbook inclusion.

## Content boundary

Relation terms, Korean learning explanations, examples, and relation metadata are repository-authored and reviewed by the generated validators. Each group names the canonical member IDs it supports. The runtime keeps relation terms in a dedicated relation-search index, separate from ordinary word/form keywords and the alias index. Korean learning notes are displayed but are not searchable, preventing common instructional phrases from polluting ordinary search.

Relation examples use the expression in a learner-facing context. Exact relation terms remain searchable, while partial relation matching is limited to sufficiently long or multi-word queries. Synonym groups also expose individual member terms for direct lookup without creating new canonical cards.

## Runtime provenance gate

The browser loader checks group relation references and meaning/example/metadata references against the committed `source-registry.json`, including verified license status and `approvedFor`. Invalid or unbound relation data is rejected as optional data and cannot block canonical or subject-reading search.

The four relation types are intentionally distinct:

- `idiom`: an expression whose meaning is not simply the sum of its words
- `collocation`: a natural, frequently paired word combination
- `derivative`: a word-family connection based on a shared root or form change
- `synonym`: words with a close meaning in a stated learning context

## Release gate

The dataset must pass stable group-ID, relation-type, member-ID, normalized-term uniqueness, source-reference, explanation, example, and canonical-resolution checks. Invalid relation data is optional at runtime and must never block the base dictionary or subject-reading payload.
