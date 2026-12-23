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

## Installation

- **PF1 v12:** version 0.2.5, source in [`pf1-v12/`](pf1-v12/).
- **PF1 v11:** version 0.1.8, source in the repository root.

Download the appropriate ZIP from the repository’s [Releases](../../releases) page. Shut down Foundry and extract it. Place the extracted module folder in `Data/modules`; if the archive contains files at its root, place those files inside a `Data/modules/pf1-ai` folder. Confirm that `Data/modules/pf1-ai/module.json` exists. Enable the module and its required dependencies in the world. Install only the distribution matching your PF1 and Foundry versions; both release lines use the same module ID.

These repositories are private, so Foundry cannot use an unauthenticated GitHub release URL as an automatic installation or update manifest. Download the ZIP from GitHub when updating.

---

## Usage

Create an Artificial Intelligence actor and configure its sheet. For an Aggregate, open the host actor’s Source Link controls and select the AI and Aggregate rules. The [PF1 v12 guide](pf1-v12/README.md) describes existing-actor migration limitations; older module-defined AI actors may need to be recreated.

---

## License

See [LICENSE](LICENSE) for the GNU General Public License.

---

## Credits

Designed for the Pathfinder 1e Technology Guide AI rules and integrates with PF1 Source Link.
