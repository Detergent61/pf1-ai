import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const sourceLink = process.env.PF1_SOURCE_LINK_V12 ?? fileURLToPath(new URL("../../../pf1-source-link/pf1-v12/", import.meta.url));
const { aggregateAvailable, applyAggregate } = await import(pathToFileURL(path.join(sourceLink, "aggregate.mjs")));
const { prepareHost, prepareSkills, contribution } = await import(pathToFileURL(path.join(sourceLink, "inheritance.mjs")));

function trait() { return { standard: new Set(), custom: new Set() }; }
function ability(total, damage = 0) { return { total, value: total, damage, drain: 0, penalty: 0 }; }

test("v12 Source Link consumes AI mental scores and higher embedded skill ranks", () => {
  const perception = rank => ({ system: { rank, fullIdentifier: "perception", grouping: "", subskills: false } });
  const ai = { documentName: "Actor", type: "pf1-ai.ai", uuid: "Actor.ai", items: [],
    skills: new Map([["perception", perception(8)]]), system: {
      abilities: { int: ability(20), wis: ability(16), cha: ability(14) },
      details: { alignment: "ng" }, traits: { languages: { standard: new Set(["androffan"]), custom: new Set(["Binary"]) } },
    } };
  const own = perception(3);
  const host = { documentName: "Actor", type: "npc", uuid: "Actor.robot", items: [],
    flags: { "pf1-source-link": { sourceActor: { uuid: ai.uuid, aggregate: true } } },
    itemTypes: { skill: [own] }, skills: new Map([["perception", own]]), system: {
      abilities: { int: ability(10), wis: ability(10), cha: ability(10) },
      details: { alignment: "tn" }, attributes: { init: {}, savingThrows: { will: {} } },
      traits: { languages: trait(), di: trait(), ci: trait() },
    } };
  globalThis.game = { modules: new Map([["pf1-ai", { active: true }]]) };
  globalThis.foundry = { utils: { fromUuidSync: () => ai } };
  assert.equal(aggregateAvailable(host, ai), true);
  prepareHost(host);
  assert.equal(host.system.abilities.int.value, 20);
  assert.equal(host.system.attributes.init.ability, "int");
  assert.equal(host.system.details.alignment, "ng");
  assert.ok(host.system.traits.languages.custom.has("Binary"));
  prepareSkills.call({ parent: host }, () => {});
  assert.equal(own.system.rank, 8);
  assert.equal(contribution(host).skills.get("perception").difference, 5);
  const state = {};
  applyAggregate(host, ai, state);
  assert.equal(host.system.abilities.wis.value, 16);
});
