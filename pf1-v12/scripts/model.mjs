/** PF1 v12 artificial intelligence actor model. */
export function createAIModel() {
  return class AIModel extends pf1.models.actor.NPCModel {
    static defineSchema() {
      const schema = super.defineSchema();
      const { fields } = foundry.data;
      schema.ai = new fields.SchemaField({
        hostDestroyed: new fields.BooleanField({ initial: false }),
        classSkills: new fields.ArrayField(new fields.StringField(), { initial: [] }),
      });
      schema.details.extendFields({ host: new fields.HTMLField({ required: false }) });
      return schema;
    }

    static migrateData(source, ...args) {
      // Old versions stored extra advancements separately from the ability score.
      // Apply these before PF1 converts the remainder of the NPC data model.
      if (source.ai?.advancements) {
        for (const key of ["int", "wis", "cha"]) {
          const ability = source.abilities?.[key];
          const advancement = source.ai.advancements[key];
          if (Number.isFinite(ability?.value) && Number.isFinite(advancement)) {
            ability.value += 2 * advancement;
          }
        }
        delete source.ai.advancements;
      }
      // PF1 v12 no longer persists a class-skill flag on individual skills.
      // Retain the AI's chosen skills separately; PF1 still stages the full
      // legacy skill data for the eventual embedded-item migration.
      if (source.skills) {
        source.ai ??= {};
        const selected = new Set(source.ai.classSkills ?? []);
        for (const [id, skill] of Object.entries(source.skills)) {
          if (!skill) continue;
          if (skill.cs === true) selected.add(pf1.utils.compat.getSkillId(id, { warn: false }));
          for (const [subId, sub] of Object.entries(skill.subSkills ?? {})) {
            if (sub?.cs === true && !skill.cs) selected.add(pf1.utils.compat.getSkillId(`${id}.${subId}`, { warn: false }));
          }
        }
        source.ai.classSkills = [...selected];
      }
      return super.migrateData(source, ...args);
    }

    _setClassSkills() {
      super._setClassSkills();
      for (const skill of this.ai.classSkills ?? []) this.classSkills.add(skill);
    }

    _prepareTraits() {
      super._prepareTraits();
      this.traits.creatureTypes.standard.add("construct");
    }

    prepareBaseData() {
      // PF1 v11 AI actors persisted only their mental scores. PF1 v12's
      // TypedObjectField initializes only the keys present in the source;
      // add missing physical entries before native preparation runs.
      for (const key of ["str", "dex", "con"]) this.abilities[key] ??= { value: null };
      super.prepareBaseData();
      // Physical scores and defenses belong to the host. Keep all six ability
      // keys because PF1's action and change preparation refers to them.
      for (const key of ["str", "dex", "con"]) this.abilities[key].value = null;
      this.attributes.init.ability = "int";
      // PF1 12.1 assumes a valid Reflex ability key when initiative has one.
      // Unset physical scores have a zero modifier.
      this.attributes.savingThrows.fort.ability = "con";
      this.attributes.savingThrows.ref.ability = "dex";
      this.attributes.savingThrows.will.ability = "wis";
    }

    async _preCreate(data, context, user) {
      await super._preCreate(data, context, user);
      const actor = this.parent;
      actor.prototypeToken.updateSource({ actorLink: true, bar1: { attribute: null }, bar2: { attribute: null }, sight: { enabled: false } });
      const updates = {};
      if (!data.system?.abilities) updates["system.abilities"] = {
        str: { value: null }, dex: { value: null }, con: { value: null },
        int: { value: 14 }, wis: { value: 12 }, cha: { value: 10 },
      };
      if (!data.system?.details?.cr) updates["system.details.cr.offset"] = pf1.utils.CR.getStep(1);
      if (!data.system?.traits?.languages) updates["system.traits.languages"] = ["Binary"];
      if (Object.keys(updates).length) actor.updateSource(updates);
      if (actor.items.some(item => item.type === "feat" && item.name?.trim().toLowerCase() === "technologist")) return;
      const feat = await foundry.utils.fromUuid("Compendium.pf1.feats.Item.1foaZv9wfqZVrZ90");
      if (!feat) {
        ui.notifications.warn("PF1 AI: Add the Technologist feat from the PF1 compendium.");
        return;
      }
      const item = feat.toObject();
      delete item._id;
      foundry.utils.setProperty(item, "flags.pf1-ai.technologist", true);
      actor.updateSource({ items: [...actor.toObject().items, item] });
    }

    getRollData(options = {}) {
      const data = super.getRollData(options);
      data.ai ??= {};
      data.ai.effectiveHD = this.getCR();
      return data;
    }

    // AIs have no Hit Dice or hit points; their hosts supply physical health.
    // PF1's character implementation assumes only PC/NPC health settings,
    // which do not exist for a module-defined actor type.
    _prepareHealth(_classes, _changes) {}

    _prepareChanges(changes) {
      super._prepareChanges(changes);
      const cr = this.getCR();
      for (const key of ["fort", "ref", "will"]) {
        const base = key === "will" ? 2 + Math.floor(cr / 2) : Math.floor(cr / 3);
        changes.push(new pf1.models.components.MetaChange({
          target: key, formula: String(base), operator: "add", type: "untypedPerm",
          flavor: "Artificial Intelligence CR", builtIn: true,
        }));
      }
    }
  };
}
