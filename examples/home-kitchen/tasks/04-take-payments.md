---
id: 4
title: Take payments (card and bank transfer)
state: to_check
by: Codex
goal: Course launch
milestone: Launch
due: 2026-12-20
priority: high
order: 1
---
**Done when:** a stranger pays once by card and once by bank transfer, and both unlock the course within 1 minute.

## Steps
- [x] Card gateway in test mode — 12-05
- [x] Bank transfer by QR code, matched by webhook — 12-06
- [x] Unlock the course once the money arrives — 12-07
- [ ] Someone from outside pays both ways — waiting for you

## Notes
- The transfer webhook sometimes arrives twice: duplicates are dropped by transaction code.
