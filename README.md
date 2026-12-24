# PF1 Artificial Intelligence

Adds an Artificial Intelligence actor type with a dedicated sheet, ability scores, saves, initiative, skills, feats, features, buffs, and PF1 rolls.

---

## Requirements

- Pathfinder 1e 12.1 on Foundry VTT 14.371 or later in v14.
- [PF1 Source Link](https://github.com/Detergent61/pf1-source-link) 0.5.2 or later is recommended for Aggregate linking.

---

## Artificial Intelligence Actors

Adds an Artificial Intelligence actor type with a dedicated sheet, ability scores, saves, initiative, skills, feats, features, buffs, and PF1 rolls.

---

## Aggregate Hosts

Integrates with PF1 Source Link to link an AI to a host and apply Aggregate statistics and synchronized features. Source Link manages the host-side rules.

---

> The following usage reference describes the PF1 v12 release. For PF1 v11, see the [earlier documentation](docs/previous-readme.md).

## Creating an AI and Linking a Host

Create an actor and choose **Artificial Intelligence** as its type. Its sheet provides mental ability scores, CR, initiative, saving throws, languages, skills, features, buffs and native PF1 rolls. Use Edit mode and the Skills list's **CS** controls to select class skills. The sheet's linked actors list provides access to actors linked to the AI; native item actions and the Quickbar are available on the sheet.

To use an AI as an Aggregate, install PF1 Source Link, open the host's **Source Link** control, choose the AI as the source and enable Aggregate rules. The host receives the applicable AI mental statistics, skill ranks, languages, immunities and synchronized features; it retains its own physical statistics, BAB and base saves. Source Link handles the host-side link and synchronization. All-Around Vision is configured separately when appropriate.

### Formulas and migration

Source Link exposes actor-wide data through `@_source` and item-specific source data through `@item._source`. For example, `@_source.abilities.int.mod` reads the linked source's Intelligence modifier; `@item._source.abilities.int.mod` reads the item-specific source instead. Availability depends on the corresponding link and the source actor's PF1 roll data.

PF1 v12 does not automatically migrate this module's custom AI actor type. Existing v11 AI actors may retain pending migration data and need to be recreated; preserve the original world data and check the [PF1 v12 guide](pf1-v12/README.md) when upgrading.

---

## Installation

- **PF1 v12:** version 0.2.5, source in [`pf1-v12/`](pf1-v12/).
- **PF1 v11:** version 0.1.8, source in the repository root.

To install through Foundry, open **Add-on Modules → Install Module** and paste the appropriate manifest URL:

- **PF1 v12 / Foundry 14:** `https://raw.githubusercontent.com/Detergent61/pf1-ai/main/pf1-v12/module.json`
- **PF1 v11:** `https://raw.githubusercontent.com/Detergent61/pf1-ai/main/module.json`

Enable the module and its required dependencies in the world. Foundry uses this manifest to check the corresponding release line for updates. Install only the distribution matching your PF1 and Foundry versions; the two lines use the same module ID. When moving to the other PF1 release line, install using its manifest URL.

Existing copies installed from an older ZIP may not have update metadata. To enable updates, install the appropriate manifest or replace the module once with the matching `-foundry.zip` from [Releases](../../releases). For manual installation, shut down Foundry and ensure the extracted files are in `Data/modules/pf1-ai/` with `module.json` directly inside that folder.

For maintainers, see [Publishing Foundry releases](RELEASING.md) for the steps required when publishing a new version.

---

## Usage

Create an Artificial Intelligence actor and configure its sheet. For an Aggregate, open the host actor’s Source Link controls and select the AI and Aggregate rules. The [PF1 v12 guide](pf1-v12/README.md) describes existing-actor migration limitations; older module-defined AI actors may need to be recreated.

---

## License

See [LICENSE](LICENSE) for the GNU General Public License.

---

## Credits

Designed for the Pathfinder 1e Technology Guide AI rules and integrates with PF1 Source Link.
