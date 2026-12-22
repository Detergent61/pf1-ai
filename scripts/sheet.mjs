import { MENTAL_ABILITIES, constructionSummary } from "./rules.mjs";
import { linkedActors } from "./links.mjs";
const PARTIALS = ["statistics", "ability-scores", "saving-throws", "quick-actions", "combat", "languages"].map(name => `modules/pf1-ai/templates/parts/${name}.hbs`);
let partials;
function loadPartials() { return partials ??= (foundry.applications?.handlebars?.loadTemplates ?? globalThis.loadTemplates)(PARTIALS); }

export function createAISheet() {
  return class AISheet extends pf1.applications.actor.ActorSheetPFNPC {
    static get defaultOptions() {
      const options = super.defaultOptions;
      return { ...options, classes: [...options.classes.filter(name => name !== "npc"), "pf1-ai"], width: 800, height: 680,
        tabs: [{ navSelector: "nav.tabs[data-group='primary']", contentSelector: "section.primary-body", initial: "summary", group: "primary" }],
        scrollY: [...options.scrollY, ".tab.summary", ".tab.settings"] };
    }
    static EDIT_TRACKING = ["system.details.biography.value", "system.details.notes.value"];
    get template() { return this.actor.limited ? "systems/pf1/templates/actors/limited-sheet.hbs" : "modules/pf1-ai/templates/ai-sheet.hbs"; }

    async getData() {
      const actor = this.actor;
      if (actor.limited) return { actor, limited: true, owner: false, editable: false, cssClass: "locked" };
      await loadPartials();
      const system = pf1.utils.deepClone(actor.system);
      const context = { actor, document: actor, appId: this.appId, token: this.token, system, source: actor._source.system,
        rollData: actor.getRollData(), owner: actor.isOwner, editable: this.isEditable,
        cssClass: actor.isOwner ? "editable" : "locked", config: pf1.config, isGM: game.user.isGM,
        hasHD: false, isCharacter: false, inCharacterGeneration: false, skillsLocked: this._skillsLocked,
        options: this.options, filters: this._filters, summary: constructionSummary(actor),
        linkedActors: linkedActors(actor), featCount: actor.getFeatCount(),
        labels: { cr: pf1.utils.CR.fromNumber(actor.getCR()), alignment: pf1.config.alignments[system.details.alignment] },
        items: actor.items.map(item => this._prepareItem(item)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)) };
      context.featCount.bonus = context.featCount.formula + context.featCount.changes;
      context.featCount.issues = Number(context.featCount.missing > 0 || context.featCount.excess > 0) + Number(context.featCount.disabled > 0);
      system.abilities = Object.fromEntries(MENTAL_ABILITIES.map(key => [key, { ...system.abilities[key], label: pf1.config.abilities[key], enabled: true, totalLabel: system.abilities[key].total }]));
      for (const [key, save] of Object.entries(system.attributes.savingThrows)) save.label = pf1.config.savingThrows[key];
      for (const [id, skill] of Object.entries(system.skills)) {
        if (!skill) continue;
        Object.assign(skill, { key: id, path: id, skillId: id, label: pf1.config.skills[id] ?? skill.name ?? id,
          arbitrary: pf1.config.arbitrarySkills.includes(id), compendiumEntry: pf1.config.skillCompendiumEntries[id] ?? skill.journal ?? null,
          untrained: skill.rt === true && !(skill.rank > 0) });
        for (const [subId, sub] of Object.entries(skill.subSkills ?? {})) if (sub) Object.assign(sub, {
          key: `${id}.${subId}`, path: `${id}.subSkills.${subId}`, skillId: id, subSkillId: subId,
          label: sub.name ?? subId, compendiumEntry: sub.journal ?? null, untrained: sub.rt === true && !(sub.rank > 0), custom: true });
      }
      this._prepareItems(context);
      for (const section of context.attacks) if (section.id === "ability") section.label = game.i18n.localize("PF1.AbilityPlural");
      this._prepareTraits(system.traits);
      this._prepareSkillsets(context);
      this._prepareSkills(context);
      const options = { secrets: actor.isOwner, rollData: context.rollData, relativeTo: actor };
      [context.biographyHTML, context.notesHTML] = await Promise.all([
        pf1.utils.enrichHTMLUnrolled(system.details.biography.value, options), pf1.utils.enrichHTMLUnrolled(system.details.notes.value, options) ]);
      context._editorState = pf1.applications.utils.restoreEditState(this, context);
      return context;
    }
    _prepareSkills(context) {
      super._prepareSkills(context);
      context.useBGSkills = false;
      context.skillRanks.allowed = context.summary.skills.max;
      context.skillRanks.used = context.summary.skills.used;
    }
    activateListeners(html) {
      // Unlocking the native skill list enables freely chosen AI class skills.
      for (const row of html[0].querySelectorAll(".skill[data-skill]")) {
        const input = row.querySelector(".skill-cs input");
        if (!input) continue;
        const path = row.dataset.subSkill ? `${row.dataset.skill}.subSkills.${row.dataset.subSkill}` : row.dataset.skill;
        input.name = `system.skills.${path}.cs`;
        input.disabled = !this.isEditable || this._skillsLocked;
        input.classList.add("lockable");
      }
      super.activateListeners(html);
      html.find('[data-action="open-linked-actor"]').on("click", event => { event.preventDefault(); game.actors.get(event.currentTarget.dataset.actorId)?.sheet.render(true, { focus: true }); });
    }
    async _onDropItemCreate(itemData) {
      const items = Array.isArray(itemData) ? itemData : [itemData];
      if (items.some(item => ["class", "race", "spell"].includes(item.type) || CONFIG.Item.documentClasses[item.type]?.isPhysical)) {
        ui.notifications.warn("Add classes, physical equipment and spellbooks to the host. AI special abilities use PF1 Features, Buffs or Attack items."); return [];
      }
      return super._onDropItemCreate(itemData);
    }
    _focusTabByItem(item) { this.activateTab(item.type === "buff" ? "buffs" : item.type === "attack" ? "combat" : "feats", { group: "primary" }); }
    _updateObject(event, formData) {
      const data = foundry.utils.expandObject(formData);
      for (const [key, skill] of Object.entries(data.system?.skills ?? {})) {
        if (typeof skill.cs !== "boolean") continue;
        for (const id of Object.keys(this.actor._source.system.skills[key]?.subSkills ?? {})) foundry.utils.setProperty(data, `system.skills.${key}.subSkills.${id}.cs`, skill.cs);
      }
      return super._updateObject(event, foundry.utils.flattenObject(data));
    }
  };
}
