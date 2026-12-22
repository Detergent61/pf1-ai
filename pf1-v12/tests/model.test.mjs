import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createAIModel } from "../scripts/model.mjs";

class SchemaField {
  constructor(fields) { this.fields = fields; }
  extendFields(fields) { Object.assign(this.fields, fields); }
}
class Field { constructor(options) { this.options = options; } }
class NPCModel {
  static defineSchema() { return { details: new SchemaField({}) }; }
  static migrateData(source, ...args) { source.nativeMigrationCalled = args[0]; return source; }
  prepareBaseData() {
    for (const ability of Object.values(this.abilities)) {
      ability.base = ability.value;
      ability.damage ??= 0;
      ability.drain ??= 0;
    }
    this.attributes = { init: {}, savingThrows: { fort: {}, ref: {}, will: {} } };
  }
  _prepareChanges(changes) { this._prepareHealth([], changes); changes.push({ native: true }); }
  _setClassSkills() { this.classSkills = new Set(["from-feature"]); }
  getCR() { return this.cr; }
}
class MetaChange { constructor(data) { Object.assign(this, data); } }
globalThis.pf1 = { models: { actor: { NPCModel }, components: { MetaChange } },
  utils: { compat: { getSkillId: id => id === "acr" ? "acrobatics" : id } } };
globalThis.foundry = { data: { fields: { SchemaField, BooleanField: Field, HTMLField: Field, ArrayField: Field, StringField: Field } } };
const AIModel = createAIModel();

test("extends the native schema and preserves AI fields", () => {
  const schema = AIModel.defineSchema();
  assert.ok(schema.ai.fields.hostDestroyed);
  assert.ok(schema.details.fields.host);
});

test("migrates legacy advancements once and delegates to PF1", () => {
  const source = { abilities: { int: { value: 14 }, wis: { value: 12 }, cha: { value: 10 } },
    ai: { advancements: { int: 2, wis: 1 }, hostDestroyed: true }, skills: { acr: { rank: 3 } } };
  AIModel.migrateData(source, "called");
  assert.equal(source.abilities.int.value, 18);
  assert.equal(source.abilities.wis.value, 14);
  assert.equal(source.ai.hostDestroyed, true);
  assert.deepEqual(source.skills, { acr: { rank: 3 } });
  assert.equal(source.nativeMigrationCalled, "called");
  AIModel.migrateData(source);
  assert.equal(source.abilities.int.value, 18);
});

test("preserves chosen class skills and combines them with feature grants", () => {
  const source = { ai: { classSkills: ["prior"] }, skills: {
    acr: { rank: 3, cs: true }, craft: { cs: false, subSkills: { glass: { cs: true, rank: 2 } } },
    perform: { cs: true, subSkills: { dance: { cs: true } } },
  } };
  AIModel.migrateData(source);
  assert.deepEqual(source.ai.classSkills, ["prior", "acrobatics", "craft.glass", "perform"]);
  AIModel.migrateData(source);
  assert.equal(source.ai.classSkills.length, 4);
  const model = new AIModel();
  model.ai = source.ai;
  model._setClassSkills();
  assert.deepEqual([...model.classSkills], ["from-feature", "prior", "acrobatics", "craft.glass", "perform"]);
});

test("prepares mental initiative and CR-based saves through native Changes", () => {
  const model = new AIModel();
  model.abilities = Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map(k => [k, { value: 10 }]));
  model.cr = 9;
  model.prepareBaseData();
  assert.equal(model.abilities.str.value, null);
  assert.equal(model.attributes.init.ability, "int");
  assert.equal(model.attributes.savingThrows.will.ability, "wis");
  const changes = [];
  model._prepareChanges(changes);
  assert.deepEqual(changes.slice(1).map(({ target, formula }) => [target, formula]), [["fort", "3"], ["ref", "3"], ["will", "6"]]);
  assert.deepEqual(changes[0], { native: true });
});

test("legacy AI with only mental ability keys receives native physical placeholders before base preparation", () => {
  const model = new AIModel();
  model.abilities = { int: { value: 18 }, wis: { value: 14 }, cha: { value: 12 } };
  model.prepareBaseData();
  assert.equal(model.abilities.int.value, 18);
  for (const key of ["str", "dex", "con"]) {
    assert.equal(model.abilities[key].value, null);
    assert.equal(model.abilities[key].base, null);
    assert.equal(model.abilities[key].damage, 0);
  }
});

test("PF1 12.1 health calculation is skipped for AI actors without hit dice", () => {
  const root = process.env.PF1_V12_SOURCE ?? path.resolve("../pf1-power-systems/.references/pf1-v12");
  const source = readFileSync(path.join(root, "module/models/actor/abstract/base-character-model.mjs"), "utf8");
  const start = source.indexOf("  _prepareHealth(allClasses, changes) {");
  const end = source.indexOf("\n  /**\n   * Calculate overland speeds.", start);
  assert.ok(start >= 0 && end > start, "native PF1 _prepareHealth method must exist");
  const native = Function(`return class { ${source.slice(start, end)} }`)().prototype._prepareHealth;
  globalThis.Actor = { implementation: { _getCategorizedClasses: () => [[], [], []] } };
  globalThis.game = { settings: { get: () => ({
    rounding: "down", maximized: 1,
    getActorConfig: () => ({ rules: { useWoundsAndVigor: false }, continuous: true }),
  }) } };
  const model = new AIModel();
  model.parent = { type: "pf1-ai.ai" };
  assert.throws(() => native.call(model, [], []), /racial/);
  const changes = [];
  model._prepareHealth([], changes);
  assert.deepEqual(changes, []);

  // Exercise the actual PF1 embedded preparation order. The earlier failure
  // prevented this method from ever reaching _setAlignment().
  const actorSource = readFileSync(path.join(root, "module/documents/actor.mjs"), "utf8");
  const actorStart = actorSource.indexOf("  prepareEmbeddedDocuments() {");
  const actorEnd = actorSource.indexOf("\n  /**", actorStart);
  assert.ok(actorStart >= 0 && actorEnd > actorStart);
  const NativeActor = Function("return class extends (class { prepareEmbeddedDocuments() {} }) {" +
    actorSource.slice(actorStart, actorEnd) + " }")();
  pf1.utils.changes = { applyChanges() {} };
  const actor = new NativeActor();
  actor.skills = new Map();
  actor.itemTypes = { skill: [] };
  actor.items = [];
  actor.system = model;
  actor._prepareChanges = () => model._prepareChanges([]);
  actor._setAlignment = () => { actor.alignment = { label: "Neutral" }; };
  actor._prepareLinks = () => {};
  model.cr = 9;
  actor.prepareEmbeddedDocuments();
  assert.equal(actor.alignment.label, "Neutral");
});
