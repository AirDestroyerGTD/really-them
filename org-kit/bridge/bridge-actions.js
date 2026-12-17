// The actions this organisation shares with other agent sites, through its action bridge.
// When another site's assistant calls this site, the bridge loads this module in a hidden
// frame on this site's origin, which has no page. So it uses the published channels
// directly, not the page.
import { OfficialChannels } from "../js/channels.js";
import { CHANNELS } from "../js/channels-data.js";
import { ActionDefinitions } from "../js/action-definitions.js";

/**
 * Shares both reads with every site. They return only what this public page and
 * official-channels.json already publish, and nothing about a visitor, so "*" is right:
 * anyone may ask "is this really you?".
 */
class BridgeActions {
  /**
   * Every site on the web.
   */
  static EVERY_SITE = ["*"];

  /**
   * The channels, from the published data.
   */
  static channels = new OfficialChannels(CHANNELS);

  /**
   * Register the shared reads, with the same names and words as the page's actions.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.shared(ActionDefinitions.channels(BridgeActions.readChannels)));
    actions.register(BridgeActions.shared(ActionDefinitions.check(BridgeActions.check)));
  }

  /**
   * Make a page action a bridge action that every site may call.
   *
   * :param definition: The action definition.
   * :return: The same definition, shared through the bridge.
   */
  static shared(definition) {
    return { ...definition, availability: "bridge", callerOrigins: BridgeActions.EVERY_SITE };
  }

  /**
   * Return the published channels.
   *
   * :return: The channels as plain JSON.
   */
  static readChannels() {
    return BridgeActions.channels.summary();
  }

  /**
   * Run the check on the published channels.
   *
   * :param args: The validated arguments.
   * :return: The verdicts, or {ok: false, reason} when nothing was given.
   */
  static check(args) {
    return ActionDefinitions.runCheck(BridgeActions.channels, args);
  }
}

export const registerActions = BridgeActions.registerActions;
