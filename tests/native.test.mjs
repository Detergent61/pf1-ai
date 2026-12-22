import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import vm from "node:vm";
import { createAIActor } from "../scripts/actor.mjs";
import { createAIModel } from "../scripts/model.mjs";
import { createAISheet } from "../scripts/sheet.mjs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { linkedActors } from "../scripts/links.mjs";
import { constructionSummary, ACTOR_TYPE } from "../scripts/rules.mjs";

// Execute the actual PF1 11.11 classes and Source Link implementation with a small
// Foundry runtime adapter. No PF1 rules or Change application are reimplemented.
const reference = process.env.PF1_REFERENCE
  ? new URL(`file:///${process.env.PF1_REFERENCE.replaceAll("\\", "/")}/`)
  : new URL("../../pf1-power-systems/.references/pf1/", import.meta.url);
const sourceLinkRoot = process.env.PF1_SOURCE_LINK_V11
  ? pathToFileURL(path.resolve(process.env.PF1_SOURCE_LINK_V11) + path.sep)
  : new URL("../../pf1-source-link/pf1-v11/", import.meta.url);
const { createAggregateSupport } = await import(new URL("aggregate.mjs", sourceLinkRoot));
const sourceLinkURL = new URL("source-link.mjs", sourceLinkRoot);
let available = true;
try { await access(new URL("module/documents/actor/actor-pf.mjs", reference)); } catch { available = false; }
const getProperty = (o, path) => path.split(".").reduce((v, k) => v?.[k], o);
function setProperty(o, path, value) {
  const keys = path.split("."); const last = keys.pop();
  for (const key of keys) o = o[key] ??= {};
  o[last] = value; return true;
}
function clone(value) {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Set) return new Set(value);
  if (Array.isArray(value)) return value.map(clone);
  return Object.fromEntries(Object.entries(value).map(([key, value]) => [key, clone(value)]));
}
function merge(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (value && typeof value === "object" && !Array.isArray(value)) merge(target[key] ??= {}, value);
    else target[key] = clone(value);
  }
  return target;
}
class Collection extends Map {
  [Symbol.iterator]() { return this.values(); }
  map(fn) { return [...this.values()].map(fn); }
  filter(fn) { return [...this.values()].filter(fn); }
  find(fn) { return [...this.values()].find(fn); }
  some(fn) { return [...this.values()].some(fn); }
}
class Field {
  constructor(options = {}) { this.options = options; }
  initial() { return clone(typeof this.options.initial === "function" ? this.options.initial() : this.options.initial); }
}
class NumberField extends Field { initial() { return super.initial() ?? 0; } }
class StringField extends Field { initial() { return super.initial() ?? ""; } }
class ObjectField extends Field { initial() { return super.initial() ?? {}; } }
class BooleanField extends Field { initial() { return super.initial() ?? false; } }
class SchemaField extends Field {
  constructor(fields) { super(); this.fields = fields; }
  initial() { return Object.fromEntries(Object.entries(this.fields).map(([key, field]) => [key, field.initial()])); }
}
class DataModel {
  static migrateData(source) { return source; }
  constructor(data = {}, options = {}) {
    this.parent = options.parent;
    this._source = merge(Object.fromEntries(Object.entries(this.constructor.defineSchema()).map(([key, f]) => [key, f.initial()])), data);
    this._initialize();
  }
  _initialize() { Object.assign(this, clone(this._source)); }
  toObject() { return clone(this._source); }
}
class Roll {
  static parse() { return [{ isDeterministic: true }]; }
  static safeRollSync(formula, data = {}) {
    const expression = String(formula).replace(/@([\w.]+)/g, (_, path) => String(getProperty(data, path) ?? 0));
    if (!/^[\d\s+*/().,\-a-z]+$/i.test(expression)) throw new Error(`Unsupported test formula: ${formula}`);
    return { total: Function("floor", "max", "min", "lookup", "ifelse", "gt", `return (${expression})`)(
      Math.floor, Math.max, Math.min, (index, fallback, ...values) => values[index - 1] ?? fallback,
      (condition, yes, no) => condition ? yes : no, (a, b) => a > b,
    ) };
  }
}
async function native(path, dependencies) {
  const source = await readFile(new URL(path, reference), "utf8");
  const key = `native${Object.keys(globalThis.__aiNative ?? {}).length}`;
  (globalThis.__aiNative ??= {})[key] = dependencies;
  const code = `const {${Object.keys(dependencies)}} = globalThis.__aiNative.${key};\n`
    + source.replace(/^import [\s\S]*?;\r?$/gm, "") + `\n//# sourceURL=pf1-reference/${path}`;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}

test("PF1 11.11 native actor, Change and Source Link integration", { skip: !available }, async t => {
  const callbacks = new Map();
  Set.prototype.map ??= function(fn) { return new Set([...this].map(fn)); };
  const fields = { NumberField, StringField, ObjectField, BooleanField, SchemaField, HTMLField: StringField };
  let nextID = 0;
  globalThis.foundry = { abstract: { DataModel, TypeDataModel: DataModel }, data: { fields }, utils: {
    deepClone: clone, getProperty, setProperty, mergeObject: merge, isEmpty: value => !Object.keys(value).length,
    randomID: () => String(++nextID).padStart(8, "0"),
  } };
  globalThis.Collection = Collection;
  globalThis.Hooks = {
    events: {},
    on(key, fn) { if (!callbacks.has(key)) callbacks.set(key, []); callbacks.get(key).push(fn); this.events[key] = callbacks.get(key); },
    once(key, fn) { this.on(key, fn); },
    callAll(key, ...args) { for (const fn of callbacks.get(key) ?? []) fn(...args); },
    call(key, ...args) { return (callbacks.get(key) ?? []).every(fn => fn(...args) !== false); },
    onError(_, error) { throw error; },
  };
  globalThis.ui = { notifications: { warn() {}, info() {}, error(error) { throw new Error(error); } } };
  globalThis.Actor = class Actor {
    _configure() {}
    prepareBaseData() {}
    applyActiveEffects() {}
    reset() { this.prepareData(); }
    async _preCreate() {}
    getFlag(scope, key) { return this.flags?.[scope]?.[key]; }
    get itemTypes() { return Object.fromEntries(["base", "class", "feat", "buff", "race", "attack", "equipment", "spell", "weapon", "implant", "container", "consumable", "loot"].map(key => [key, this.items.filter(i => i.type === key)])); }
    prepareData() {
      this.system = clone(this._source.system);
      this.prepareBaseData(); this.applyActiveEffects(); this.prepareDerivedData();
    }
  };
  globalThis.Item = class Item {};
  const template = JSON.parse(await readFile(new URL("public/template.json", reference), "utf8"));
  globalThis.game = { model: { Actor: { npc: { skills: template.Actor.templates.common.skills } } },
    actors: new Collection(), modules: new Map([["pf1-source-link", { active: true }]]),
    user: { isGM: true }, settings: { get: () => false }, i18n: { localize: key => key, format: key => key },
  };
  const configSource = await readFile(new URL("module/config.mjs", reference), "utf8");
  function configValue(name) {
    const start = configSource.indexOf(`export const ${name} =`);
    const end = configSource.indexOf("\n});", start) + 4;
    return vm.runInNewContext(configSource.slice(start, end).replace("export const ", "globalThis."), { baseActorFilters: () => ({}) });
  }
  const config = { buffTargets: configValue("buffTargets"), bonusTypes: configValue("bonusTypes"),
    stackingBonusTypes: ["untyped", "untypedPerm", "dodge", "racial", "circumstance"],
    abilities: { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" },
    languages: { common: "Common" }, damageTypes: {}, conditionTypes: {}, creatureTypes: { construct: "Construct" },
    armorProficiencies: {}, weaponProficiencies: {}, creatureSubtypes: {},
    classSkillBonus: 3, temporaryRollDataFields: { actor: [] }, shieldTypes: { none: 0 }, armorTypes: { none: 0 },
  };
  globalThis.pf1 = { config, dice: { RollPF: Roll }, components: {}, documents: { actor: {} },
    registry: { conditions: new Map(), damageTypes: { getLabels: () => ({}) } }, utils: { deepClone: clone, parseAlignment: () => ({}),
      getAbilityModifier: (score, { damage = 0, penalty = 0 } = {}) => score === null ? 0 : Math.max(-5, Math.floor((score - 10) / 2) - Math.floor(damage / 2) - Math.floor(Math.abs(penalty) / 2)),
      rollData: { addStatic() {} }, i18n: { join: values => values.join(", ") }, CR: { getXP: cr => ({ 1: 400, 8: 4800, 12: 19200 }[cr] ?? 0) },
    },
  };
  const changes = await native("module/documents/actor/utils/apply-changes.mjs", { RollPF: Roll });
  const { ItemChange } = await native("module/components/change.mjs", { ...changes, RollPF: Roll,
    ReplaceableSourceMixin: cls => cls, CompactingMixin: cls => cls, FormulaField: StringField });
  pf1.components.ItemChange = ItemChange;
  pf1.documents.actor.changes = changes;
  const { ActorBasePF } = await native("module/documents/actor/actor-base.mjs", {});
  const { ActorPF } = await native("module/documents/actor/actor-pf.mjs", { ActorBasePF, ...changes, RollPF: Roll });
  pf1.documents.actor.ActorPF = ActorPF;
  const { BaseCharacterPF } = await native("module/documents/actor/abstract/base-character.mjs", { ActorPF, ...changes, RollPF: Roll });
  pf1.documents.actor.abstract = { BaseCharacterPF };
  const AI = createAIActor();
  const Model = createAIModel();
  await t.test("legacy advancements migrate into native ability scores once", () => {
    const source = new Model().toObject();
    source.ai.advancements = { int: 5, wis: 0, cha: 1 };
    Model.migrateData(source);
    assert.equal(source.abilities.int.value, 24);
    assert.equal(source.abilities.cha.value, 12);
    assert.equal(source.ai.advancements, undefined);
    Model.migrateData(source);
    assert.equal(source.abilities.int.value, 24);
  });
  function fixture({ cr = 8, base = [14, 10, 12], advances = [0, 3, 1], items = [], system = {} } = {}) {
    const ai = Object.create(AI.prototype);
    const defaults = new Model().toObject();
    defaults.details.cr.base = cr;
    ["int", "wis", "cha"].forEach((key, i) => { defaults.abilities[key].value = base[i] + 2 * advances[i]; });
    ai._source = { system: merge(defaults, system) };
    ai.items = new Collection(items.map((item, index) => [String(index), item]));
    ai.statuses = new Set(); ai.flags = {}; ai.type = ACTOR_TYPE;
    ai.id = `ai${++nextID}`; ai.uuid = `Actor.${ai.id}`; ai.documentName = "Actor"; ai.name = "Test AI"; ai.isOwner = true;
    ai._configure(); ai.prepareData(); game.actors.set(ai.id, ai);
    return ai;
  }
  const feat = (name, data) => ({ name, type: "feat", subType: "feat", isActive: true,
    getFlag() {}, system: {}, changes: new Collection([[name, new ItemChange(data)]]), hasChanges: true,
    _prepareDependentData() {},
  });

  await t.test("published Security AI matches mental scores, initiative and all saves", () => {
    const ai = fixture({ items: [feat("Improved Initiative", { target: "init", formula: "4", type: "untyped" })] });
    assert.deepEqual([ai.system.abilities.int.total, ai.system.abilities.wis.total, ai.system.abilities.cha.total], [14, 16, 14]);
    assert.equal(ai.system.attributes.init.total, 6);
    assert.deepEqual(Object.values(ai.system.attributes.savingThrows).map(s => s.total), [2, 2, 9]);
    assert.equal(ai.system.details.xp.value, 4800);
    assert.equal(ai.system.attributes.hd.total, 0);
    assert.equal(ai.system.attributes.hp, undefined);
    assert.equal(ai.system.abilities.dex.value, null);
    assert.equal(ai.getRollData().ai.effectiveHD, 8);
  });
  await t.test("published Analyst AI includes native feat bonuses and CR-based Will", () => {
    const ai = fixture({ cr: 12, base: [14, 12, 10], advances: [5, 0, 1], items: [
      feat("Improved Initiative", { target: "init", formula: "4", type: "untyped" }),
      feat("Iron Will", { target: "will", formula: "2", type: "untyped" }),
    ] });
    assert.equal(ai.system.abilities.int.total, 24);
    assert.equal(ai.system.attributes.init.total, 11);
    assert.deepEqual(Object.values(ai.system.attributes.savingThrows).map(s => s.total), [4, 4, 11]);
    assert.equal(ai.getFeatCount().max, 6);
  });
  await t.test("native item Changes, skill ranks, class skills and ability substitutions apply", () => {
    const ai = fixture({ system: { skills: {
      per: { rank: 8, cs: true }, dev: { rank: 8, ability: "int", cs: true },
    } }, items: [feat("Alertness", { target: "skill.per", formula: "2", type: "untyped" })] });
    assert.equal(ai.system.skills.per.mod, 16);
    assert.equal(ai.system.skills.dev.mod, 13);
    assert.equal(constructionSummary(ai).skills.max, 64);
    assert.equal(constructionSummary(ai).classSkills.max, 2);
  });
  await t.test("feature class skills supplement the AI's chosen class skills", () => {
    const knowledge = feat("Expert knowledge", { target: "init", formula: "0" });
    knowledge.system.classSkills = { ken: true };
    const ai = fixture({ items: [knowledge], system: { skills: { dip: { cs: true, rank: 8 } } } });
    assert.equal(ai.system.skills.ken.cs, true);
    assert.equal(ai.system.skills.dip.cs, true);
    assert.equal(ai.system.skills.dip.mod, 13);
  });
  await t.test("ability damage affects native checks without destroying the AI", () => {
    const ai = fixture({ system: { abilities: { int: { damage: 14 } } } });
    assert.equal(ai.aiState, "Comatose");
    assert.equal(ai.system.abilities.int.total, 14);
    assert.equal(ai.system.abilities.int.mod, -5);
    assert.equal(ai.system.attributes.init.total, -5);
  });
  await t.test("native Changes can modify an ability modifier directly", () => {
    const ai = fixture({ items: [feat("Custom processor", { target: "intMod", formula: "2", type: "untyped" })] });
    assert.equal(ai.system.abilities.int.mod, 4);
    assert.equal(ai.system.attributes.init.total, 4);
  });
  await t.test("AI conditions use PF1's condition registry mechanics", () => {
    pf1.registry.conditions.set("shaken", { name: "Shaken", mechanics: { changes: [
      { formula: "-2", target: "allSavingThrows", type: "untyped" },
    ], flags: [] } });
    const ai = fixture();
    ai.statuses.add("shaken");
    ai.prepareData();
    assert.equal(ai.system.attributes.savingThrows.will.total, 7);
    ai.statuses.clear();
  });
  await t.test("drain of one mental score incapacitates; drain of all three destroys", () => {
    const ai = fixture({ system: { abilities: { int: { drain: 14 } } } });
    assert.equal(ai.aiState, "Comatose");
    ai._source.system.abilities.wis.drain = 16;
    ai._source.system.abilities.cha.drain = 14;
    ai.prepareData();
    assert.equal(ai.aiState, "Destroyed");
  });
  await t.test("Technologist is excluded from the normal feat allowance, including odd CR", () => {
    const ai = fixture({ cr: 9, items: [feat("Technologist", { target: "init", formula: "0" })] });
    assert.equal(ai.getFeatCount().active, 0);
    assert.equal(ai.getFeatCount().max, 4);
  });
  await t.test("creating an AI adds the native Technologist feat exactly once", async () => {
    const ai = fixture();
    let created;
    ai.prototypeToken = { updateSource() {} };
    ai.updateSource = data => { created = data; };
    globalThis.fromUuid = async () => ({ toObject: () => ({ _id: "original", name: "Technologist", type: "feat", system: { subType: "feat" } }) });
    await ai._preCreate({ items: [] }, {}, game.user);
    assert.equal(created.items.length, 1);
    assert.equal(created.items[0]._id, undefined);
    assert.equal(created.items[0].flags["pf1-ai"].technologist, true);
    created = undefined;
    await ai._preCreate({ items: [{ name: "Technologist", type: "feat" }] }, {}, game.user);
    assert.equal(created, undefined);
  });
  await t.test("reset prepares fresh scores and does not accumulate advancements or save bases", () => {
    const ai = fixture();
    for (let i = 0; i < 5; i++) ai.prepareData();
    assert.equal(ai.system.abilities.wis.total, 16);
    assert.equal(ai.system.attributes.savingThrows.will.total, 9);
    assert.equal(ai._source.system.abilities.wis.value, 16);
    assert.equal(ai._source.system.attributes.savingThrows.will.base, 0);
  });
  await t.test("native saving throw and skill rolls include the displayed modifiers", async () => {
    pf1.dice.d20Roll = async options => options;
    const ai = fixture({ system: { skills: { per: { rank: 8, cs: true } } } });
    // Remaining helpers enrich notes and chat metadata, without changing roll arithmetic.
    ai.getContextNotesParsed = async () => [];
    ai._getContextConditions = () => [];
    globalThis.ChatMessage = { implementation: { getSpeaker: () => ({}) } };
    pf1.config.skills = { per: "Perception" }; pf1.config.skillCompendiumEntries = {};
    pf1.config.savingThrows = { will: "Will" };
    pf1.config.abilitiesShort = {};
    const will = await ai.rollSavingThrow("will");
    assert.equal(will.parts.reduce((sum, part) => sum + Number(part.replace(/\[.*\]/g, "")), 0), 9);
    Array.prototype.filterJoin ??= function(separator) { return this.filter(Boolean).join(separator); };
    const skill = await ai.rollSkill("per");
    assert.equal(skill.parts.reduce((sum, part) => sum + Number(part.replace(/\[.*\]/g, "")), 0), 14);
  });

  await t.test("existing Source Link reads AI data and invalidates after mental-score updates", async () => {
    const source = (await readFile(sourceLinkURL, "utf8")).replace(/^import .*createAggregateSupport.*;\r?\n/m, "");
    const aggregateSource = (await readFile(new URL("../compatibility/pf1-source-link/aggregate.mjs", import.meta.url), "utf8")).replace("export function createAggregateSupport", "function createAggregateSupport");
    const sandbox = vm.createContext({ Actor, Item, FormApplication: class {}, Hooks, game, foundry,
      console, performance, setTimeout, clearTimeout, WeakRef, queueMicrotask, structuredClone,
      pf1, ui, CONST: { DEFAULT_TOKEN: "icons/svg/mystery-man.svg" },
      fromUuidSync: uuid => game.actors.find(actor => actor.uuid === uuid),
    });
    vm.runInContext(aggregateSource + "\n" + source + "\nglobalThis.aiSourceLink = SourceLink; registerCacheInvalidation();", sandbox);
    Hooks.on("pf1GetRollData", sandbox.aiSourceLink.getRollData);
    const ai = fixture();
    const host = fixture(); host.flags = { "pf1-source-link": { sourceActor: { uuid: ai.uuid } } };
    assert.equal(host.getRollData()._source.abilities.int.mod, 2);
    ai._source.system.abilities.int.value = 18;
    ai.prepareData();
    Hooks.callAll("updateActor", ai, { system: { abilities: { int: { value: 18 } } } });
    await Promise.resolve();
    assert.equal(host.getRollData()._source.abilities.int.mod, 4);
    assert.equal(host.getRollData()._source.details.cr.total, 8);
  });

  await t.test("native PF1 sheet sections render with the AI data model and expose Source Link's Settings target", async () => {
    Array.prototype.findSplice ??= function(fn) { const i = this.findIndex(fn); if (i !== -1) return this.splice(i, 1)[0]; };
    Set.prototype.reduce ??= function(fn, value) { for (const item of this) value = fn(value, item); return value; };
    globalThis.ActorSheet = class {
      constructor(actor) { this.actor = this.document = actor; this.isEditable = true; this.options = {}; }
      static get defaultOptions() { return { classes: [] }; }
    };
    config.sheetSections = configValue("sheetSections");
    for (const [category, sections] of Object.entries(config.sheetSections)) {
      for (const [id, section] of Object.entries(sections)) Object.assign(section, { id, category, path: `${category}.${id}` });
    }
    config.arbitrarySkills = ["art", "crf", "lor", "prf", "pro"];
    config.abilityTypes = { na: { short: "—" } };
    config.creatureSubtypes = {};
    config.armorProficiencies = config.weaponProficiencies = {};
    config.alignments = { tn: "Neutral" };
    config.skills ??= {};
    config.abilitiesShort = { int: "Int", wis: "Wis", cha: "Cha", str: "Str", dex: "Dex", con: "Con" };
    pf1.registry.damageTypes = { getLabels: () => ({}) };
    pf1.utils.createTag = value => value;
    pf1.utils.enrichHTMLUnrolled = async value => value;
    let traitSelectorOptions;
    class ActorTraitSelector {
      constructor(options) { traitSelectorOptions = options; }
      render() {}
    }
    const { ActorSheetPF } = await native("module/applications/actor/actor-sheet.mjs", { ActorTraitSelector });
    const { ActorSheetPFNPC } = await native("module/applications/actor/npc-sheet.mjs", { ActorSheetPF });
    pf1.applications = { actor: { ActorSheetPF, ActorSheetPFNPC }, utils: { restoreEditState: () => ({}) } };
    globalThis.loadTemplates = async () => {};
    pf1.utils.CR.fromNumber = cr => String(cr);
    config.backgroundOnlySkills = [];
    const Sheet = createAISheet();
    const technologist = feat("Technologist", { target: "init", formula: "0", type: "untyped" });
    technologist.system.subType = "feat";
    technologist.getScriptCalls = () => [];
    technologist.getLabels = () => ({});
    technologist.img = "icons/svg/eye.svg";
    const ai = fixture({ items: [technologist], system: { skills: { per: { rank: 8, cs: true } }, traits: { languages: ["Aboleth", "Azlanti", "Catfolk", "A language with a very long custom name"] } } });
    technologist.getRollData = () => ai.getRollData();
    const sheet = new Sheet(ai);
    const originalSettingsGet = game.settings.get;
    game.settings.get = (scope, key) => {
      assert.notEqual(key, "disableExperienceTracking", "PF1 11.11 removed the legacy XP setting");
      return key === "experienceConfig" ? { disable: true } : originalSettingsGet(scope, key);
    };
    const context = await sheet.getData();
    game.settings.get = originalSettingsGet;
    assert.equal(context.disableExperience, undefined, "NPC-style XP rewards remain visible when character XP tracking is disabled");
    assert.equal(context.hasHD, false);
    assert.equal(Object.keys(context.system.abilities).length, 3);
    assert.ok(context.features.some(section => section.path === "features.feat"));
    assert.ok(context.buffs.some(section => section.create.type === "buff"));
    const hbContext = vm.createContext({});
    const hbSource = await readFile(new URL("../../pf1-power-systems/.references/handlebars.js", import.meta.url), "utf8");
    vm.runInContext(hbSource, hbContext);
    const hb = hbContext.Handlebars;
    const partials = new Set();
    async function registerPartial(path) {
      if (partials.has(path)) return;
      partials.add(path);
      const text = await readFile(path.startsWith("modules/pf1-ai/") ? new URL(path.replace("modules/pf1-ai/", "../"), import.meta.url) : new URL(path.replace("systems/pf1/", "public/"), reference), "utf8");
      hb.registerPartial(path, text);
      for (const match of text.matchAll(/\{\{~?>\s*"(systems\/pf1\/[^\"]+)"/g)) await registerPartial(match[1]);
    }
    for (const name of ["actor-features", "actor-buffs", "actor-item-nav-filters", "actor-level", "actor-skills-front"]) await registerPartial(`systems/pf1/templates/actors/parts/${name}.hbs`);
    for (const name of ["statistics", "ability-scores", "saving-throws", "quick-actions", "combat", "languages"]) await registerPartial(`modules/pf1-ai/templates/parts/${name}.hbs`);
    hb.registerHelper("localize", key => key);
    hb.registerHelper("numberFormat", (n, options) => (options.hash.sign && n >= 0 ? "+" : "") + n);
    hb.registerHelper("selectOptions", () => "");
    hb.registerHelper("editor", () => "");
    hb.registerHelper("checked", value => value ? "checked" : "");
    hb.registerHelper("disabled", value => value ? "disabled" : "");
    hb.registerHelper("eq", (a, b) => a === b);
    hb.registerHelper("not", value => !value);
    const render = hb.compile(await readFile(new URL("../templates/ai-sheet.hbs", import.meta.url), "utf8"));
    const html = render(context, { allowProtoPropertiesByDefault: true });
    assert.match(html, /class="tab settings flexcol"[^>]+data-tab="settings"/);
    assert.match(html, /system\.abilities\.int\.drain/);
    assert.match(html, /Technologist/);
    assert.match(html, /class="info-box saving-throw fort"/);
    assert.match(html, /class="info-box saving-throw ref"/);
    assert.match(html, /class="info-box saving-throw will"/);
    assert.match(html, /data-skill="per"/);
    assert.match(html, /class="ability-table"/);
    assert.match(html, /class="tab features flexcol"/);
    assert.doesNotMatch(html, /advancements|Host &amp; Core Processor|system\.details\.host/);
    assert.doesNotMatch(html, /name="system\.attributes\.hp/);
    assert.match(html, /data-create="combat\.ability"/);
    assert.equal(config.sheetSections.combat.ability.create.type, "attack");
    const summary = html.slice(html.indexOf('class="tab summary'), html.indexOf('class="tab combat'));
    const header = html.slice(html.indexOf('<header class="sheet-header'), html.indexOf('<nav class="sheet-navigation'));
    assert.doesNotMatch(header, /data-for="system\.traits\.languages"|class="value text-box cr-input"/);
    assert.match(summary, /data-for="system\.traits\.languages" data-options="languages"/);
    assert.match(summary, /class="value text-box cr-input"/);
    assert.match(summary, /class="reward">\d+<\/span>/);
    assert.match(summary, /Linked Actors/);
    assert.match(summary, /class="ai-quickbar"/);
    assert.doesNotMatch(summary, /class="combat-attacks"/);
    assert.doesNotMatch(summary, /name="system\.attributes\.init\.value"/);
    assert.match(html, /class="tab combat flexcol"/);
    assert.ok(summary.indexOf('class="hd-level flexcol"') < summary.indexOf('class="ability-scores"'));
    assert.match(summary, /class="info-box-header ai-languages"/);
    assert.ok(summary.indexOf('ai-linked-actors') < summary.indexOf('ai-languages'));
    for (const name of ["Aboleth", "Azlanti", "Catfolk", "A language with a very long custom name"]) assert.ok(summary.includes(name));
    assert.ok(html.indexOf('<header class="sheet-header') < html.indexOf('<nav class="sheet-navigation'));
    assert.doesNotMatch(html, /data-tab="actions"|data-tab="hosts"/);
    let focusedTab;
    sheet.activateTab = tab => { focusedTab = tab; };
    sheet._focusTabByItem({ type: "attack" });
    assert.equal(focusedTab, "combat");
    ai.apps = {};
    sheet._onTraitSelector({ preventDefault() {}, currentTarget: { dataset: { for: "system.traits.languages", options: "languages" }, parentElement: { querySelector: () => ({ innerText: "Languages" }) } } });
    assert.equal(traitSelectorOptions.document, ai);
    assert.equal(traitSelectorOptions.name, "system.traits.languages");
    assert.equal(traitSelectorOptions.choices, pf1.config.languages);
    ai.limited = true;
    const limited = await sheet.getData();
    assert.equal(limited.system, undefined);
    assert.equal(limited.items, undefined);
  });

  await t.test("linked actors are filtered and deduplicated independently of canvas tokens", () => {
    const ai = fixture(), linked = fixture(), unrelated = fixture();
    linked.flags["pf1-source-link"] = { sourceActor: { uuid: ai.uuid, aggregate: true } };
    linked.name = "Linked robot";
    const itemLink = { getFlag: () => ({ uuid: ai.uuid }) };
    linked.items.set("link-a", itemLink); linked.items.set("link-b", itemLink);
    globalThis.canvas = { tokens: { placeables: [{ actor: linked }, { actor: linked }, { actor: unrelated }] } };
    const rows = linkedActors(ai);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, linked.id);
    assert.equal(rows[0].kind, "Aggregate");
    assert.equal(rows.some(row => row.id === unrelated.id), false);
  });

  await t.test("aggregate uses PF1's native base preparation and Changes to match the Security Mannequin", async t => {
    // The earlier Source Link read test installs another instance in its VM.
    // Keep this native integration to one preparation hook, as in Foundry.
    const preparers = callbacks.get("pf1PrepareBaseActorData");
    callbacks.set("pf1PrepareBaseActorData", []);
    t.after(() => callbacks.set("pf1PrepareBaseActorData", preparers));
    const source = fixture({ system: { skills: { per: { rank: 8, cs: true }, dip: { rank: 8 } } }, items: [
      feat("Improved Initiative", { target: "init", formula: "4", type: "untyped" }),
      feat("Alertness", { target: "skill.per", formula: "2", type: "untyped" }),
    ] });
    for (const [index, item] of [...source.items].entries()) {
      item.id = `source${index}`; item.uuid = `${source.uuid}.Item.${item.id}`;
      item.system = { ...item.system, subType: "feat", changes: [...item.changes].map(c => c.toObject()) };
      item.toObject = () => ({ name: item.name, type: item.type, system: clone(item.system), flags: {} });
    }
    const { ActorNPCPF } = await native("module/documents/actor/actor-npc.mjs", { BaseCharacterPF, RollPF: Roll });
    Math.clamp ??= (n, low, high) => Math.min(high, Math.max(low, n));
    String.prototype.capitalize ??= function() { return this.charAt(0).toUpperCase() + this.slice(1); };
    config.sizeChart = { fine: "", dim: "", tiny: "", sm: "", med: "", lg: "" };
    config.ageCategories = configValue("ageCategories");
    for (const key of ["sizeMods", "sizeStealthMods", "sizeFlyMods", "sizeSpecialMods"]) config[key] = configValue(key);
    config.flyManeuverabilityValues = configValue("flyManeuverabilityValues");
    config.featCount = true;
    class Host extends ActorNPCPF {
      // Keep this integration focused on statistics and real native Changes.
      // Canvas, carrying weight, health dice and armor are outside the adapter.
      _calculateMaxHealth() {}
      refreshDerivedData() { this._rollData = null; }
      prepareDerivedData() {
        this._finalizeTraits(); this.prepareItemLinks(); changes.applyChanges(this);
        this._rollData = null; this._prepareCR();
      }
    }
    const host = Object.create(Host.prototype);
    game.users = { activeGM: { isSelf: true } };
    Object.assign(host, { id: "mannequin", uuid: "Actor.mannequin", documentName: "Actor", type: "npc", name: "Mannequin", flags: {}, isOwner: true,
      statuses: new Set(), items: new Collection() });
    const base = merge(clone(template.Actor.templates.common), clone(template.Actor.templates.notes));
    base.details.cr = { base: 2 };
    base.abilities.str.value = 15; base.abilities.dex.value = 14; base.abilities.con.value = null;
    base.attributes.hp.base = 31; base.attributes.bab = { value: 2 };
    base.skills.per.cs = true;
    base.traits.languages = ["common"]; base.traits.creatureTypes = ["construct"];
    host._source = { system: base };
    host._configure();
    const aggregate = createAggregateSupport({
      readLink: actor => actor.flags["pf1-source-link"]?.sourceActor,
      resolveSource: link => link?.uuid === source.uuid ? source : null,
      actorCollection: () => [host], sameActor: (a, b) => a === b,
      refreshActor: actor => actor.reset(), hasLinkChange: () => false,
    });
    function asItem(data, id) {
      const item = { ...clone(data), id, uuid: `${host.uuid}.Item.${id}`, subType: data.system?.subType, isActive: true,
        getFlag(scope, key) { return this.flags?.[scope]?.[key]; }, _prepareDependentData() {},
        toObject() { return { ...clone(data), _id: id }; },
      };
      item.changes = new Collection((data.system?.changes ?? []).map((c, index) => [String(index), new ItemChange(c, { parent: item })]));
      item.hasChanges = item.changes.size > 0;
      item.getRollData = () => host.getRollData();
      return item;
    }
    let creates = 0, updates = 0, deletes = 0;
    host.createEmbeddedDocuments = async (_, items) => { creates += items.length; for (const data of items) { const id = `managed${host.items.size}`; host.items.set(id, asItem(data, id)); } };
    host.updateEmbeddedDocuments = async (_, items) => { updates += items.length; for (const data of items) host.items.set(data._id, asItem(data, data._id)); };
    host.deleteEmbeddedDocuments = async (_, ids) => { deletes += ids.length; for (const id of ids) host.items.delete(id); };
    host.flags["pf1-source-link"] = { sourceActor: { uuid: source.uuid, aggregate: true } };
    host.prepareData();
    await aggregate.sync(host);
    assert.deepEqual(aggregate.getContributions(host).skills.per, { ownRank: 0, sourceRank: 8, difference: 8 });
    assert.deepEqual([host.system.abilities.int.total, host.system.abilities.wis.total, host.system.abilities.cha.total], [14, 16, 14]);
    assert.equal(host.system.attributes.init.total, 6);
    assert.deepEqual(Object.values(host.system.attributes.savingThrows).map(s => s.total), [0, 2, 3]);
    assert.equal(host.system.skills.per.mod, 16);
    assert.equal(host.system.skills.dip.mod, 10);
    assert.equal(host.system.attributes.hp.max, 31);
    assert.equal(host.system.attributes.bab.total, 2);
    assert.equal(host.getCR(), 3);
    const aggregateTemplate = host.items.find(item => item.name === "Aggregate");
    assert.equal(aggregateTemplate.img, "systems/pf1/icons/skills/violet_07.jpg");
    assert.match(aggregateTemplate.system.description.value, /<strong>Defensive Abilities:<\/strong>/);
    assert.match(aggregateTemplate.system.description.value, /<strong>Languages:<\/strong>/);
    assert.equal(host.system.traits.languages.total.has("common"), true);
    assert.equal(host.system.traits.languages.total.has("Binary"), true);
    const created = creates;
    await aggregate.sync(host);
    assert.equal(creates, created); assert.equal(updates, 0);
    source._source.system.skills.per.rank = 9;
    source.prepareData(); host.prepareData();
    await aggregate.sync(host);
    assert.equal(host.system.skills.per.rank, 9);
    host.flags["pf1-source-link"].sourceActor.aggregateSensors = true;
    host.items.set("legacy-sensors", asItem({ name: "All-Around Vision (Aggregate)", type: "feat", system: { subType: "misc" }, flags: { "pf1-source-link": { aggregateSource: { uuid: "aggregate-sensors" } } } }, "legacy-sensors"));
    await aggregate.sync(host);
    assert.equal(host.items.some(item => item.name === "All-Around Vision (Aggregate)"), false, "retire the old managed sensor feature even with its legacy flag enabled");
    host.flags["pf1-source-link"].sourceActor.aggregate = false;
    await aggregate.sync(host);
    assert.equal(host.items.size, 0);
    assert.equal(host.getCR(), 2);
    assert.equal(host.system.skills.per.rank, 0);
    assert.ok(deletes > 0);
    assert.equal(host._source.system.abilities.wis.value, 10);

    // An already installed campaign template is adopted and restored, with no duplicate.
    const original = { _id: "campaign-template", name: "Aggregate", type: "feat", img: "systems/pf1/icons/skills/violet_07.jpg",
      system: { subType: "template", acquired: true, crOffset: "1", description: { value: "<p>Campaign template formatting</p>" }, changes: [] }, flags: {} };
    host.items.set(original._id, asItem(original, original._id));
    host.flags["pf1-source-link"].sourceActor.aggregate = true;
    await aggregate.sync(host);
    assert.equal(host.items.filter(item => item.name === "Aggregate").length, 1);
    assert.ok(host.items.get(original._id).getFlag("pf1-source-link", "aggregateSource"));
    assert.equal(host.items.get(original._id).system.description.value, original.system.description.value);
    host.flags["pf1-source-link"].sourceActor.aggregate = false;
    await aggregate.sync(host);
    assert.equal(host.items.size, 1);
    assert.equal(host.items.get(original._id).getFlag("pf1-source-link", "aggregateSource"), undefined);
    host.flags["pf1-source-link"].sourceActor.familiar = true;
    host._source.system.skills.per.rank = 3;
    host.prepareData();
    assert.equal(host.system.skills.per.rank, 9, "familiar ranks enter PF1 before skill modifiers are calculated");
    assert.equal(host.system.skills.per.mod, 12, "native ranks and class-skill bonus are applied once");
    assert.equal(host._source.system.skills.per.rank, 3, "the familiar's owned ranks remain persisted separately");
  });
  await t.test("module initialization registers the separate actor type and default sheet", async () => {
    globalThis.CONFIG = { Actor: { documentClasses: {}, dataModels: {} } };
    config.defaultIcons = { actors: {} };
    let registration;
    globalThis.DocumentSheetConfig = { registerSheet(...args) { registration = args; } };
    await import("../scripts/main.mjs");
    Hooks.callAll("init");
    assert.ok(CONFIG.Actor.dataModels[ACTOR_TYPE]);
    assert.ok(CONFIG.Actor.documentClasses[ACTOR_TYPE]);
    assert.deepEqual(registration[3].types, [ACTOR_TYPE]);
    assert.equal(registration[3].makeDefault, true);
  });
});
