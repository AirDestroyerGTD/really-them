// The actions Really Them? shares with other agent sites, through its action bridge. When
// another site's assistant calls this network, the bridge loads this module in a hidden
// frame on this site's origin, which has no page. So it runs the analyzer directly.
import { MessageAnalyzer } from "../js/analyzer.js";
import { SENDERS } from "../js/senders.js";
import { SafetyGuide } from "../js/guide.js";
import { CheckerActions } from "../js/action-definitions.js";

/**
 * Shares the message analysis and the guide with every site. Both run only on what the
 * caller sends and on this site's public data, and store nothing, so "*" lets any open
 * agentic site, such as a mail or chat client, ask before its visitor taps a link.
 */
class BridgeActions {
  /**
   * Every site on the web.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads, with the same names and words as the page's actions.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.shared(CheckerActions.checkMessage(BridgeActions.checkMessage)));
    actions.register(BridgeActions.shared(CheckerActions.safetyGuide(BridgeActions.safetyGuide)));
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
   * Analyse a message.
   *
   * :param args: The validated arguments with message and sender.
   * :return: The analysis, or {ok: false, reason, field} for an empty message.
   */
  static checkMessage(args) {
    if (!String(args.message || "").trim()) {
      return { ok: false, reason: "Give the message to check.", field: "message" };
    }
    return { ok: true, ...MessageAnalyzer.analyze(args.message, { sender: args.sender || "", senders: SENDERS }) };
  }

  /**
   * Read the guide.
   *
   * :param args: The validated arguments with situations.
   * :return: The guide.
   */
  static safetyGuide(args) {
    return SafetyGuide.read(args.situations || []);
  }
}

export const registerActions = BridgeActions.registerActions;
