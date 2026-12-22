import { MODULE_ID, MENTAL_ABILITIES, TECHNOLOGIST_UUID, baseSave, featBudget, isTechnologist, processorState } from "./rules.mjs";

export function createAIActor() {
  return class ActorAI extends pf1.documents.actor.ActorPF {
    getCR() { return this.system.details.cr.base; }
    get aiState() { return processorState(this.system.abilities, this.system.ai.hostDestroyed); }

    async _preCreate(data, options, user) {
      await super._preCreate(data, options, user);
      this.prototypeToken.updateSource({ actorLink: true, bar1: { attribute: null }, bar2: { attribute: null }, sight: { enabled: false } });
      if ((data.items ?? []).some(isTechnologist)) return;
      const technologist = await fromUuid(TECHNOLOGIST_UUID);
      if (!technologist) {
        ui.notifications.warn("PF1 AI: The PF1 Technologist feat could not be found. Add it from the Feats compendium.");
        return;
      }
      const feat = technologist.toObject();
      delete feat._id;
      foundry.utils.setProperty(feat, `flags.${MODULE_ID}.technologist`, true);
      this.updateSource({ items: [...(data.items ?? []), feat] });
    }

    prepareBaseData() {
      const system = this.system;
      for (const key of MENTAL_ABILITIES) {
        const ability = system.abilities[key];
        ability.damage = Math.max(0, ability.damage ?? 0);
        ability.drain = Math.max(0, ability.drain ?? 0);
      }
      // Native action preparation expects all ability keys. Null means no physical score.
      for (const key of ["str", "dex", "con"]) system.abilities[key] = { value: null, damage: 0, drain: 0, userPenalty: 0 };
      super.prepareBaseData();
      system.attributes.init.ability = "int";
      system.attributes.savingThrows.fort.ability = "";
      system.attributes.savingThrows.ref.ability = "";
      system.attributes.savingThrows.will.ability = "wis";
      for (const [key, save] of Object.entries(system.attributes.savingThrows)) {
        save.crBase = baseSave(this.getCR(), key);
        save.base += save.crBase;
        save.total = save.base;
      }
      for (const ability of Object.values(system.abilities)) {
        if (ability.total !== null) ability.total = Math.max(0, ability.total);
      }
      this.refreshAbilityModifiers();
      system.details.cr.total = this.getCR();
      system.details.xp = { value: pf1.utils.CR.getXP(this.getCR()) };
    }

    _prepareTraits() {
      const traits = this.system.traits;
      traits.creatureTypes = ["construct"];
      traits.creatureSubtypes = [];
      pf1.documents.actor.abstract.BaseCharacterPF.prototype._prepareTraits.call(this);
      traits.construct = true;
      traits.undead = traits.living = traits.humanoid = false;
    }

    _finalizeTraits() {
      pf1.documents.actor.abstract.BaseCharacterPF.prototype._finalizeTraits.call(this);
    }

    _prepareClassSkills() {
      super._prepareClassSkills();
      // The template grants freely selected class skills in addition to any
      // granted by Features. Preserve those selections after native item grants.
      for (const [key, skill] of Object.entries(this.system.skills)) {
        if (!skill) continue;
        skill.cs ||= this._source.system.skills[key]?.cs === true;
        for (const subSkill of Object.values(skill.subSkills ?? {})) if (subSkill) subSkill.cs ||= skill.cs;
      }
    }

    _getInherentTotalsKeys() {
      const keys = {
        "attributes.bab.total": 0,
        "attributes.init.total": this.system.attributes.init.value ?? 0,
        "attributes.init.bonus": 0,
        "details.skills.bonus": 0, "details.feats.bonus": 0,
      };
      for (const key of MENTAL_ABILITIES) {
        for (const field of ["total", "undrained", "checkMod"]) keys[`abilities.${key}.${field}`] = 0;
      }
      for (const key of ["general", "shared", "melee", "ranged", "thrown", "natural", "critConfirm"]) keys[`attributes.attack.${key}`] = 0;
      for (const key of ["general", "shared", "weapon", "natural", "melee", "meleeAll", "ranged", "rangedAll", "thrown", "spell"]) keys[`attributes.damage.${key}`] = 0;
      for (const path of pf1.documents.actor.changes.getChangeFlat(this, "skills")) keys[path.replace(/^system\./, "")] = 0;
      return keys;
    }

    _prepareTypeChanges(changes) {
      const add = (target, formula, flavor, options = {}) => changes.push(new pf1.components.ItemChange({
        target, formula: String(formula), flavor, type: "untypedPerm", operator: "add", ...options,
      }));
      // Use native Changes so sheet totals, PF1 roll breakdowns, feats and buffs agree.
      add("init", "@abilities.int.mod", pf1.config.abilities.int, { priority: -100 });
      add("will", "@abilities.wis.mod", pf1.config.abilities.wis, { priority: -10 });
      for (const [key, skill] of Object.entries(this.system.skills)) {
        if (!skill) continue;
        const addSkill = (id, entry) => {
          const target = `skill.~${id}`;
          add(target, entry.rank ?? 0, game.i18n.localize("PF1.SkillRankPlural"), { type: "base" });
          if (entry.rank > 0 && entry.cs) add(target, pf1.config.classSkillBonus, game.i18n.localize("PF1.CSTooltip"), { type: "untyped" });
          if (entry.ability) add(target, `@abilities.${entry.ability}.mod`, pf1.config.abilities[entry.ability], { priority: -10, type: "untyped" });
        };
        addSkill(key, skill);
        for (const [id, entry] of Object.entries(skill.subSkills ?? {})) if (entry) addSkill(`${key}.${id}`, entry);
      }
      const additional = [];
      if (this.system.details.bonusSkillRankFormula) add("bonusSkillRanks", this.system.details.bonusSkillRankFormula, game.i18n.localize("PF1.SkillBonusRankFormula"));
      for (const [id, active] of Object.entries(this.system.conditions ?? {})) {
        if (!active) continue;
        const condition = pf1.registry.conditions.get(id);
        for (const change of condition?.mechanics?.changes ?? []) changes.push(new pf1.components.ItemChange({ ...change, flavor: condition.name }));
        for (const flag of condition?.mechanics?.flags ?? []) this.changeFlags[flag] = true;
      }
      Hooks.callAll("pf1AddDefaultChanges", this, additional);
      changes.push(...additional.filter(change => change instanceof pf1.components.ItemChange));
    }

    // ItemChange updates ability modifiers when a score changes. Recomputing all
    // modifiers here would erase native Changes that directly target a modifier.
    refreshDerivedData() { this._rollData = null; }

    prepareDerivedData() {
      this._finalizeTraits();
      this.prepareItemLinks();
      this._rollData = null;
      for (const item of this.items) {
        item._prepareDependentData(false);
        this.updateItemResources(item);
      }
      pf1.documents.actor.changes.applyChanges(this);
      for (const ability of Object.values(this.system.abilities)) {
        ability.baseMod = pf1.utils.getAbilityModifier(ability.base);
        ability.unmod = pf1.utils.getAbilityModifier(ability.undrained);
      }
      Hooks.callAll("pf1PrepareDerivedActorData", this);
      this._rollData = null;
      for (const item of this.items) {
        item._prepareDependentData(true);
        this.updateItemResources(item, { warnOnDuplicate: false });
      }
    }

    getRollData({ refresh = false, cache = true } = {}) {
      let result;
      if (!refresh && cache && this._rollData) {
        result = { ...this._rollData };
        for (const key of pf1.config.temporaryRollDataFields.actor) delete result[key];
      } else {
        result = pf1.utils.deepClone(this.system);
        pf1.utils.rollData.addStatic(result);
        result.alignment = pf1.utils.parseAlignment(this.system.details.alignment);
        result.dFlags = this.itemFlags.dictionary ?? {};
        result.bFlags = Object.fromEntries(Object.entries(this.itemFlags.boolean ?? {}).map(([key, value]) => [key, value.sources.length ? 1 : 0]));
        result.classes = {};
        result.size = 4; // Neutral action-formula value; size belongs to the host.
        result.range = { melee: 0, reach: 0 };
        result.spells = {};
        result.ai.effectiveHD = this.getCR();
        if (cache) this._rollData = result;
      }
      if (game.combats?.viewed) result.combat = { round: game.combats.viewed.round ?? 0 };
      // PF1 Source Link owns both @_source and @item._source, including invalidation.
      Hooks.callAll("pf1GetRollData", this, result);
      return result;
    }

    getFeatCount() {
      const result = super.getFeatCount();
      const technologists = this.itemTypes.feat.filter(item => item.subType === "feat" && isTechnologist(item));
      result.active -= technologists.filter(item => item.isActive).length;
      result.owned -= technologists.length;
      result.disabled = result.owned - result.active;
      const oldLevels = result.levels;
      result.levels = featBudget(this.getCR());
      result.max += result.levels - oldLevels;
      return result;
    }

    getDefenseHeaders() {
      return [{ header: "Artificial Intelligence", value: [{ text: "Uses its own saves against effects targeting its mind; physical defenses belong to its host." }] }];
    }

    // The actor has no hit points. Native ability damage/drain still use their normal paths.
    async applyDamage(value, options = {}) {
      if (options?.asNonlethal || !options?.healing) ui.notifications.info("Apply physical damage to the AI's host. Track mental ability damage and drain on the AI sheet.");
      return this;
    }
  };
}
