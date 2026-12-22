import { createAIModel } from "./model.mjs";
import { createAISheet } from "./sheet.mjs";
import { registerLinkedActorRefresh } from "./links.mjs";

const TYPE = "pf1-ai.ai";
Hooks.once("init", () => {
  CONFIG.Actor.dataModels[TYPE] = createAIModel();
  pf1.config.defaultIcons.actors[TYPE] = "icons/svg/eye.svg";
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "pf1-ai", createAISheet(), {
    types: [TYPE], makeDefault: true, label: "PF1AI.Sheet",
  });

  const prototype = pf1.documents.ActorPF.prototype;
  const getFeatCount = prototype.getFeatCount;
  prototype.getFeatCount = function(...args) {
    const count = getFeatCount.apply(this, args);
    if (this.type !== TYPE) return count;
    const bonus = this.itemTypes.feat.filter(item => item.subType === "feat" &&
      (item.getFlag("pf1-ai", "technologist") === true || item.name?.trim().toLowerCase() === "technologist"));
    count.active -= bonus.filter(item => item.isActive).length;
    count.owned -= bonus.length;
    count.disabled = count.owned - count.active;
    const original = count.levels;
    count.levels = Math.max(1, Math.floor(this.system.getCR() / 2));
    count.max += count.levels - original;
    return count;
  };
});
Hooks.once("ready", () => registerLinkedActorRefresh(TYPE));
