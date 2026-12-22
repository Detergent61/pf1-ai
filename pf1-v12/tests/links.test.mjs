import test from "node:test";
import assert from "node:assert/strict";
import { registerLinkedActorRefresh } from "../scripts/links.mjs";

test("linked-actor list only rerenders for relevant link or host changes", async () => {
  const hooks = new Map();
  globalThis.Hooks = { on(name, fn) { hooks.set(name, fn); } };
  let renders = 0;
  const ai = { type: "pf1-ai.ai", apps: { sheet: { rendered: true, render() { renders++; } } } };
  globalThis.game = { actors: [ai] };
  registerLinkedActorRefresh("pf1-ai.ai");
  const plain = { getFlag: () => undefined };
  const linked = { getFlag: () => ({ uuid: "Actor.ai" }) };
  hooks.get("createItem")(plain, {});
  hooks.get("deleteItem")(linked, { pf1SourceLinkSync: true });
  await Promise.resolve();
  assert.equal(renders, 0, "unrelated and managed item changes do not rerender AI sheets");
  hooks.get("createItem")(linked, {});
  hooks.get("updateItem")(linked, { flags: { "pf1-source-link": {} } }, {});
  await Promise.resolve();
  assert.equal(renders, 1, "multiple link changes coalesce");
  hooks.get("updateActor")({ getFlag: () => undefined, items: [linked] }, { name: "Robot" }, {});
  await Promise.resolve();
  assert.equal(renders, 2, "renaming a linked host refreshes its displayed name");
});
