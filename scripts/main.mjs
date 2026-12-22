import { ACTOR_TYPE } from "./rules.mjs";
import { createAIModel } from "./model.mjs";
import { createAIActor } from "./actor.mjs";
import { createAISheet } from "./sheet.mjs";
import { registerLinkedActorRefresh } from "./links.mjs";

Hooks.once("init", () => {
  CONFIG.Actor.dataModels[ACTOR_TYPE] = createAIModel();
  CONFIG.Actor.documentClasses[ACTOR_TYPE] = createAIActor();
  pf1.config.defaultIcons.actors[ACTOR_TYPE] = "icons/svg/eye.svg";
  DocumentSheetConfig.registerSheet(Actor, "pf1-ai", createAISheet(), {
    types: [ACTOR_TYPE], makeDefault: true, label: "PF1AI.Sheet",
  });
});

Hooks.once("ready", () => registerLinkedActorRefresh(ACTOR_TYPE));
