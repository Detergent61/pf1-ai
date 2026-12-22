export const MODULE_ID = "pf1-ai";
export const ACTOR_TYPE = "pf1-ai.ai";
export const MENTAL_ABILITIES = Object.freeze(["int", "wis", "cha"]);
export const TECHNOLOGIST_UUID = "Compendium.pf1.feats.Item.1foaZv9wfqZVrZ90";

export function featBudget(cr) { return Math.max(1, Math.floor(cr / 2)); }
export function baseSave(cr, save) {
  return save === "will" ? 2 + Math.floor(cr / 2) : Math.floor(cr / 3);
}

/** The core processor must lose all three scores to drain before the AI is destroyed. */
export function processorState(abilities, hostDestroyed = false) {
  if (hostDestroyed || MENTAL_ABILITIES.every(key => abilities[key].total <= 0)) return "Destroyed";
  if (MENTAL_ABILITIES.some(key => abilities[key].total <= 0 || abilities[key].damage >= abilities[key].total)) return "Comatose";
  return "Operational";
}

export function skillEntries(skills) {
  return Object.entries(skills).flatMap(([key, skill]) => {
    if (!skill) return [];
    const entries = [{ id: key, path: key, skill, parent: null }];
    for (const [id, subSkill] of Object.entries(skill.subSkills ?? {})) {
      if (subSkill) entries.push({ id: `${key}.${id}`, path: `${key}.subSkills.${id}`, skill: subSkill, parent: key });
    }
    return entries;
  });
}

export function isTechnologist(item) {
  return item.getFlag?.(MODULE_ID, "technologist") === true
    || item._stats?.compendiumSource === TECHNOLOGIST_UUID
    || (item.type === "feat" && item.name?.trim().toLowerCase() === "technologist");
}

/** Report construction limits without deleting GM adjustments or special-ability exceptions. */
export function constructionSummary(actor) {
  const { system } = actor;
  const cr = actor.getCR();
  const entries = skillEntries(system.skills);
  const ranks = entries.filter(({ skill }) => !Object.keys(skill.subSkills ?? {}).length)
    .reduce((sum, { skill }) => sum + (skill.rank ?? 0), 0);
  const classSkills = Object.values(system.skills).filter(skill => skill?.cs).length;
  const intMod = system.abilities.int.baseMod;
  const chaMod = system.abilities.cha.baseMod;
  const feats = actor.getFeatCount();
  const languages = system.traits.languages.names.filter(name => name.toLowerCase() !== "binary");
  const result = {
    skills: { used: ranks, max: Math.max(0, (6 + intMod) * cr + (system.details.skills.bonus ?? 0)) },
    classSkills: { used: classSkills, max: Math.max(0, chaMod) },
    feats, languages: { used: languages.length, max: Math.max(0, intMod) }, warnings: [],
  };
  if (ranks > result.skills.max) result.warnings.push("Allocated skill ranks exceed the CR-based skill point allowance.");
  if (entries.some(({ skill }) => skill.rank > cr)) result.warnings.push("A skill has more ranks than the AI's CR.");
  if (classSkills > result.classSkills.max) result.warnings.push("Selected class skills exceed the Charisma-based allowance; special abilities may grant additional class skills.");
  if (feats.excess) result.warnings.push("Selected feats exceed the CR-based allowance. Technologist is counted separately as a bonus feat.");
  if (!actor.items.some(isTechnologist)) result.warnings.push("The AI is missing its bonus Technologist feat.");
  return result;
}
