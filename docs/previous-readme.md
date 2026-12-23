# PF1 Artificial Intelligence

## Project versions

| System | Source | Version |
| --- | --- | --- |
| PF1 v11 | repository root | 0.1.8 |
| PF1 v12 | `pf1-v12/` | 0.2.0-alpha.5 |

The versioned distributions are in `dist/`. Pre-release versions are marked `alpha`.


Artificial Intelligence actors for **Foundry VTT 13** and **PF1 11.11**.

## Install

Extract the `pf1-ai` folder from the 0.1.8 archive into Foundry's `Data/modules` directory, replacing the previous AI module, then reload Foundry. This archive contains only PF1 Artificial Intelligence. Source-link integration uses the separately installed PF1 Source Link 0.4.2 or later.

Create an actor and choose **Artificial Intelligence** in the type menu.

## AI sheet

The actor uses the AI construction rules from the Technology Guide. It exposes Intelligence, Wisdom and Charisma, CR, alignment, initiative, saves, skills, feats, special abilities and notes. Physical defenses, senses, classes and racial Hit Dice belong to the host.

Edit mental scores directly in PF1's normal ability table. The former advancement values migrate into these scores once. Features, skills and buffs use the native PF1 tabs; CR and initiative use native controls, and all three saving throws appear on Summary. Technologist is copied from PF1's compendium when the actor is created and counted as a bonus feat.

The layout follows PF1's vehicle sheet, with Artificial Intelligence and Alignment cells below the name. Summary starts with PF1's haunt-style CR, Experience and Initiative row above mental ability scores and Saving Throws. Initiative shows its signed total and is rolled by selecting its label; edit its custom bonus on Settings. Linked Actors, a Languages section with wrapping entries, and PF1's standard Quick Actions bar follow. Enable Show in Quickbar on an item to add it to this bar. Combat provides PF1's standard attack categories, filters, item actions and charge controls. Description has its own tab. Features, skills and buffs retain their native PF1 tabs.

Linked Actors lists world actors whose actor-wide or item-scoped Source Link points to this AI, once per actor. It does not enumerate canvas token instances. Selecting an entry opens the linked actor. To select class skills, unlock the native Skills list and use its CS checkboxes.

Construction notes are advisory so the GM can apply special abilities and exceptions. Binary is the initial language, matching the supplied d20PFSRD reference; Androffan is available through PF1's language selector.

## Aggregate hosts

On a robot's **Settings → Source Link**, select the AI and enable **Use aggregate rules**. The Source Link heading identifies **Normal source link**, **Familiar** or **Aggregate**. Familiar and aggregate rules are mutually exclusive.

Aggregate mode supplies the AI's mental statistics, alignment, higher skill ranks and additional languages to PF1's normal preparation. It uses Intelligence for initiative and recalculates Will with the AI's Wisdom. The robot retains its physical statistics, BAB, base saves and existing abilities.

The module uses `Compendium.oloringal-pf1.monster-templates.Item.VanaYvYyC1YFCnfh` as its Aggregate baseline when available. The fallback reproduces the supplied template description and uses `systems/pf1/icons/skills/violet_07.jpg`. An existing Aggregate template on the robot is reused, preserving its description and unrelated data. Source Link supplies CR +1 and bonus feat/rank accounting without duplicating its own adjustments. Disabling aggregate mode restores an existing template to its previous data; module-added templates and inherited feature copies are removed.

Manage All-Around Vision manually with a buff. The old sensor toggle and its generated feature are removed. Configure the robot's token vision using its own sensors.

Aggregate skill ranks inherited from the AI use the same blue highlighting as familiar benefits. Mental scores, initiative and Will are also highlighted as AI-supplied values; skill tooltips show the AI's ranks, the robot's own ranks and the difference.

Edit mental scores and track the AI's mental damage/drain on the AI actor. The GM determines whether destruction of a robot also destroys a wholly contained AI, and handles any replacement XP award.

## Source formulas

PF1 Source Link supplies the existing paths. No second linking engine is added by `pf1-ai`.

| Scope | Example |
| --- | --- |
| Actor-wide source | `@_source.abilities.int.mod` |
| Item's source | `@item._source.abilities.int.mod` |
| AI CR | `@_source.details.cr.total` |
| AI's effective HD for saves | `@_source.ai.effectiveHD` |

AI actors retain a zero HD compatibility value; use their CR when a formula specifically needs the AI's effective HD.

## Development and validation

Source Link is maintained in its own repository. For integration tests, clone `pf1-source-link` alongside this repository; the tests use its `pf1-v11` and `pf1-v12` directories. Alternatively, set `PF1_SOURCE_LINK_V11` and `PF1_SOURCE_LINK_V12` to the corresponding source directories. Build the AI-only installation archive with `./build.ps1`. The archive includes the AI runtime files, license and README; development tests remain in the project.

Run `node tests/native.test.mjs` for checks against actual PF1 11.11 actor, Change and sheet code. The default reference location is a sibling `pf1-power-systems/.references/pf1` checkout; `PF1_REFERENCE` can point to another PF1 11.11 source tree. Rendering checks also use that sibling's Handlebars reference.

Run `node ../pf1-source-link/pf1-v11/tests/source-link.test.mjs` for the Source Link regression suite. The optional Damage Suite integration requires its adjacent source checkout.

Validation includes the published Analyst AI, Security AI and Security Mannequin statistics, mental damage/drain, native Changes and rolls, source refresh, sheet rendering, aggregate synchronization/removal, and mode selection. These are automated runtime-adapter checks; installation in a running Foundry world remains to be tested.

## References and credits

- [AI rules supplied by the user](https://www.d20pfsrd.com/bestiary/monster-listings/templates/artificial-intelligence-ai/)
- [Technology Guide AI and Aggregate reference](https://legacy.aonprd.com/technologyGuide/ai.html)
- [PF1 11.11 source](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1/-/tree/v11.11)

PF1 Artificial Intelligence is GPL-3.0-or-later. It extends PF1's existing classes and uses its installed templates and compendium content. Credit to the Pathfinder 1e for Foundry VTT team for those implementations.

Source Link retains its MIT license and attribution to Mana (MKAh)'s original Companion Link / Actor Link module.
