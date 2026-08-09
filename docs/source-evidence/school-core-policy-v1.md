# School Core Policy v1

- Policy ID: `school-core-policy-v1`
- Inventory: `data/school-core-vocabulary.json`
- Scope: elementary grades 3-6 and middle grades 7-9

## Purpose

This repository record defines the product's fixed `school-core-v1` baseline. It is a reviewed learning guarantee for vocabulary that the dictionary must be able to provide for elementary and middle school learners. It is not an unbounded frequency list and it does not replace the existing 2022 curriculum base data.

The inventory covers calendar, classroom, family, daily-life, action, state, place, transport, number, color, and weather domains. Each required entry records a reason for inclusion and is checked against the fixed domain and grade enums.

## Calendar requirement

The calendar smoke set is intentionally indivisible: all twelve months, all seven weekdays, all four seasons, and the date-related terms `month`, `weekday`, `date`, `day`, `week`, `year`, `today`, `tomorrow`, and `yesterday` are required. Named calendar words are included because learners need to read schedules, dates, birthdays, seasons, classroom calendars, and everyday time references. A single month or weekday omission must fail validation rather than being hidden by an aggregate count.

## Evidence boundary

This product-policy record is evidence for inclusion in the internal school-core baseline only. It is not evidence that every listed term appears in every elementary or middle school textbook, publisher, edition, or grade. Actual textbook coverage remains a separate, explicitly unavailable or verified scope in `data/coverage-manifest.json` and must have its own permission and hash evidence.
