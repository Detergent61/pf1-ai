import { linkedActors } from "./links.mjs";

export function createAISheet() {
  const Base = pf1.applications.actor.NPCSheetPF;
  return class AISheetPF extends Base {
    static DEFAULT_OPTIONS = {
      classes: ["pf1-ai"],
      position: { width: 800, height: 720 },
      actions: { openLinkedAIHost: this.openLinkedAIHost },
    };

    static PARTS = {
      ...Base.PARTS,
      main: { ...Base.PARTS.main, template: "modules/pf1-ai/templates/main.hbs" },
      header: { template: "modules/pf1-ai/templates/header.hbs" },
      summary: { template: "modules/pf1-ai/templates/summary.hbs", scrollable: [".ai-summary-content"] },
    };

    static TABS = {
      ...Base.TABS,
      primary: { initial: "summary", tabs: [
        { id: "summary", label: "PF1.Summary" },
        { id: "combat", label: "PF1.Combat" },
        { id: "feats", label: "PF1.Feature.many" },
        { id: "skills", label: "PF1.Skill.many" },
        { id: "buffs", label: "PF1.Buffs" },
        { id: "biography", label: "PF1.Biography" },
        { id: "notes", label: "PF1.Notes" },
      ] },
    };

    get inCharacterGeneration() { return false; }

    async _prepareContext(options) {
      const context = await super._prepareContext(options);
      context.aiAbilities = Object.fromEntries(["int", "wis", "cha"].map(key => [key, {
        ...context.system.abilities[key], label: pf1.config.abilities[key],
      }]));
      context.linkedActors = linkedActors(this.actor);
      context.aiLanguages = this.actor.system.traits.languages.clone({ sheet: true });
      const abilities = this.actor.system.abilities;
      const mental = ["int", "wis", "cha"].map(key => abilities[key]);
      context.processorState = mental.every(a => a.total <= 0) ? "Destroyed"
        : mental.some(a => a.total <= 0 || a.damage >= a.total) ? "Comatose" : "Operational";
      return context;
    }

    _prepareSkills(context) {
      super._prepareSkills(context);
      context.skills.ranks.allowed = Math.max(0, (6 + (this.actor.system.abilities.int.baseMod ?? 0)) * this.actor.system.getCR() + (this.actor.system.details.skills.bonus ?? 0));
      context.skills.ranks.used = this.actor.itemTypes.skill.reduce((n, skill) => n + (skill.system.rank ?? 0), 0);
    }

    async _onRender(context, options) {
      await super._onRender(context, options);
      if (!this.isEdit || !this.isEditable) return;
      for (const row of this.element.querySelectorAll(".skill[data-skill]")) {
        const marker = row.querySelector(":scope > .skill-entry .skill-cs");
        if (!marker) continue;
        const id = row.dataset.skill;
        const selected = this.actor.system.ai.classSkills.includes(id);
        marker.style.cursor = "pointer";
        marker.title = selected ? "Remove AI class skill" : "Select AI class skill";
        marker.addEventListener("click", async event => {
          event.preventDefault();
          const skills = new Set(this.actor.system.ai.classSkills);
          if (skills.has(id)) skills.delete(id); else skills.add(id);
          await this.actor.update({ "system.ai.classSkills": [...skills] });
        });
      }
    }

    static openLinkedAIHost(event, target) {
      event.preventDefault();
      game.actors.get(target.dataset.actorId)?.sheet.render({ force: true });
    }
  };
}
