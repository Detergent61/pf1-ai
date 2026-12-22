const SOURCE_MODULE = "pf1-source-link";
function pointsToAI(link, ai) {
  if (!link) return false;
  const reference = typeof link === "string" ? { uuid: link } : link;
  if (reference.uuid === ai.uuid || (!reference.uuid && reference.id === ai.id)) return true;
  if (!reference.uuid?.startsWith("Scene.")) return false;
  const resolve = foundry.utils.fromUuidSync ?? globalThis.fromUuidSync;
  try { return resolve?.(reference.uuid)?.actor?.uuid === ai.uuid; } catch { return false; }
}
/** World actors only: canvas token instances do not become additional entries. */
export function linkedActors(ai) {
  return [...game.actors].filter(actor => actor.uuid !== ai.uuid && actor.visible !== false).flatMap(actor => {
    const link = actor.getFlag(SOURCE_MODULE, "sourceActor");
    const actorLink = pointsToAI(link, ai);
    const itemLink = actor.items.some(item => pointsToAI(item.getFlag(SOURCE_MODULE, "sourceActor"), ai));
    if (!actorLink && !itemLink) return [];
    return [{ id: actor.id, uuid: actor.uuid, name: actor.name, img: actor.img,
      kind: actorLink && link?.aggregate ? "Aggregate" : actorLink && link?.familiar ? "Familiar" : "Source Link" }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}
export function registerLinkedActorRefresh(actorType) {
  let scheduled = false;
  const refresh = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      for (const actor of game.actors ?? []) if (actor.type === actorType && actor.sheet?.rendered) actor.sheet.render(false);
    });
  };
  const changedLink = changed => changed.flags?.[SOURCE_MODULE] !== undefined || Object.keys(changed).some(key => key.startsWith(`flags.${SOURCE_MODULE}`));
  for (const event of ["createActor", "deleteActor", "createItem", "deleteItem"]) Hooks.on(event, refresh);
  for (const event of ["updateActor", "updateItem"]) Hooks.on(event, (_document, changed) => { if (changedLink(changed)) refresh(); });
}
