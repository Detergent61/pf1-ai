# PF1 Artificial Intelligence — PF1 v12

This separate development release targets Foundry VTT 14.371 or later within version 14 and Pathfinder 1e 12.1. Extract the `pf1-ai` folder from the archive to `Data/modules`, replacing an installed PF1 AI copy for this world. PF1 Source Link 0.5.2 or later is recommended for Aggregate links. The PF1 v11 release remains separately available.

Create an Artificial Intelligence actor. The sheet uses PF1 v12's embedded skill items and native features, buffs and rolls. In edit mode, click a skill's CS marker to select or deselect it as an AI class skill. Link a robot to the AI using **Source Link** in the robot sheet's Toggle Controls, then choose Aggregate rules. Source Link owns Aggregate statistics and feature synchronization.

## Existing actors

PF1 v12's built-in migration does not migrate module-defined actors. Existing PF1 v11 AI actors may retain pending migration data, including old skills, and may be unusable in this release. If that happens, create a new AI and re-enter its scores, skills, features and source links. Do not expect this release to migrate an existing AI automatically.

## Alpha status

The model and Source Link Aggregate interactions have automated checks with test adapters; they have not yet been tested in a running Foundry world. Review scores, saves, skill ranks and Aggregate behavior before relying on the actor in play.

Development tests: `node pf1-v12/tests/model.test.mjs`, `node pf1-v12/tests/links.test.mjs` and `node pf1-v12/tests/aggregate.test.mjs`. The last test uses the PF1 Source Link v12 working copy in this project (override with `PF1_SOURCE_LINK_V12`).

GPL-3.0-or-later. PF1 is developed by the Pathfinder 1e for Foundry VTT team.
