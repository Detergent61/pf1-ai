const MODULE = "pf1-source-link";
function pointsTo(link, ai) {
  if (typeof link === "string") link = { uuid: link };
  if (!link) return false;
  if (link.uuid === ai.uuid || (!link.uuid && link.id === ai.id)) return true;
  if (!link.uuid?.startsWith("Scene.")) return false;
  try { return foundry.utils.fromUuidSync(link.uuid)?.actor?.uuid === ai.uuid; } catch { return false; }
}
export function linkedActors(ai) {
  return [...game.actors].filter(actor => actor.uuid !== ai.uuid && actor.visible !== false).flatMap(actor => {
    const link = actor.getFlag(MODULE, "sourceActor");
    const direct = pointsTo(link, ai);
    if (!direct && !actor.items.some(item => pointsTo(item.getFlag(MODULE, "sourceActor"), ai))) return [];
    return [{ id: actor.id, name: actor.name, img: actor.img,
      kind: direct && link?.aggregate ? "Aggregate" : direct && link?.familiar ? "Familiar" : "Source Link" }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}
export function registerLinkedActorRefresh(type) {
  let scheduled = false;
  const refresh = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      for (const actor of game.actors ?? []) if (actor.type === type) {
        for (const app of Object.values(actor.apps ?? {})) if (app.rendered) app.render({ force: false });
      }
    });
  };
  const changed = data => data.flags?.[MODULE] !== undefined || Object.keys(data).some(key => key.startsWith(`flags.${MODULE}`));
  const hasLink = doc => !!doc?.getFlag?.(MODULE, "sourceActor");
  const hasLinkedItem = actor => actor.items?.some(item => hasLink(item));
  for (const hook of ["createActor", "deleteActor"]) Hooks.on(hook, (actor, options = {}) => {
    if (!options.pf1SourceLinkSync && (hasLink(actor) || hasLinkedItem(actor))) refresh();
  });
  for (const hook of ["createItem", "deleteItem"]) Hooks.on(hook, (item, options = {}) => {
    if (!options.pf1SourceLinkSync && hasLink(item)) refresh();
  });
  Hooks.on("updateActor", (actor, data, options = {}) => {
    if (!options.pf1SourceLinkSync && (changed(data) || (("name" in data || "img" in data) && (hasLink(actor) || hasLinkedItem(actor))))) refresh();
  });
  Hooks.on("updateItem", (_item, data, options = {}) => {
    if (!options.pf1SourceLinkSync && changed(data)) refresh();
  });
}
