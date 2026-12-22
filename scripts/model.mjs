import { MENTAL_ABILITIES } from "./rules.mjs";

/** Open PF1 objects retain the native skill, ability and item Change data shapes. */
export function createAIModel() {
  const f = foundry.data.fields;
  const number = (initial = 0, min) => new f.NumberField({ initial, integer: true, nullable: false, ...(min === undefined ? {} : { min }) });
  return class AIModel extends foundry.abstract.TypeDataModel {
    static defineSchema() {
      return {
        abilities: new f.ObjectField({ initial: () => Object.fromEntries(MENTAL_ABILITIES.map((key, i) => [key, {
          value: [14, 12, 10][i], damage: 0, drain: 0, userPenalty: 0,
        }])) }),
        attributes: new f.ObjectField({ initial: () => ({
          init: { value: 0, ability: "int" },
          savingThrows: { fort: { base: 0, ability: "" }, ref: { base: 0, ability: "" }, will: { base: 0, ability: "wis" } },
          bab: { total: 0 }, attack: {}, damage: {}, acp: { attackPenalty: 0, skill: 0 },
          woundThresholds: { level: 0, penalty: 0 }, energyDrain: 0, spells: { spellbooks: {} }, sr: { total: 0 },
        }) }),
        skills: new f.ObjectField({ initial: () => foundry.utils.deepClone(game.model.Actor.npc.skills) }),
        traits: new f.ObjectField({ initial: () => ({
          languages: ["Binary"], di: [], ci: [], dv: [], dr: "", eres: "", cres: "", senses: {},
        }) }),
        details: new f.SchemaField({
          alignment: new f.StringField({ initial: "tn", choices: () => pf1.config.alignments }),
          cr: new f.SchemaField({ base: number(1, 0) }),
          biography: new f.SchemaField({ value: new f.HTMLField() }),
          notes: new f.SchemaField({ value: new f.HTMLField() }),
          host: new f.HTMLField(),
          // Native PF1 bonus feat/skill formulas and Changes remain available.
          bonusFeatFormula: new f.StringField(),
          bonusSkillRankFormula: new f.StringField(),
          skills: new f.ObjectField({ initial: { bonus: 0 } }),
          feats: new f.ObjectField({ initial: { bonus: 0 } }),
        }),
        ai: new f.SchemaField({
          hostDestroyed: new f.BooleanField(),
        }),
      };
    }

    static migrateData(source) {
      if (source.ai?.advancements) {
        for (const key of MENTAL_ABILITIES) if (Number.isFinite(source.abilities?.[key]?.value)) source.abilities[key].value += 2 * (source.ai.advancements[key] ?? 0);
        delete source.ai.advancements;
      }
      return super.migrateData(source);
    }
  };
}
