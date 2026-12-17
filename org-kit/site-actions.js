// Registers the organisation page's two reads with the agent runtime. agent-manifest.json
// loads this module through "actions.module". Only names in "actions.agentTools" become
// model tools, called website_<name>.
import { App } from "./js/org-page.js";
import { ActionDefinitions } from "./js/action-definitions.js";

/**
 * The organisation's actions: read the official channels, and check contacts and
 * requests from a message against them. Both only read.
 */
export class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(ActionDefinitions.channels(SiteActions.readChannels));
    actions.register(ActionDefinitions.check(SiteActions.checkContacts));
  }

  /**
   * Return the published channels, and the last check made on the page.
   *
   * :return: The channels as plain JSON.
   */
  static readChannels() {
    return App.page.getState();
  }

  /**
   * Run the check through the page object. It changes nothing on the page.
   *
   * :param args: The validated arguments.
   * :return: The verdicts, or {ok: false, reason} when nothing was given.
   */
  static checkContacts(args) {
    return App.page.checkContacts(args);
  }
}

export const registerActions = SiteActions.registerActions;
