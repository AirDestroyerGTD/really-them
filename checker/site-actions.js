// Registers the checker page's actions with the agent runtime. agent-manifest.json loads
// this module through "actions.module". Only names in "actions.agentTools" become model
// tools, called website_<name>.
import { App } from "./js/checker-page.js";
import { CheckerActions } from "./js/action-definitions.js";

/**
 * The checker's actions: analyse a message (read), show it on the page (write) and read
 * the "already replied" guide (read). None can contact anyone: asking an organisation is
 * a partner call, which the runtime puts behind a consent card.
 */
export class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(CheckerActions.checkMessage(SiteActions.checkMessage));
    actions.register(CheckerActions.showCheck(SiteActions.showCheck));
    actions.register(CheckerActions.safetyGuide(SiteActions.safetyGuide));
  }

  /**
   * Analyse a message through the page object, changing nothing.
   *
   * :param args: The validated arguments with message and sender.
   * :return: The analysis, or {ok: false, reason, field}.
   */
  static checkMessage(args) {
    return App.page.checkMessage(args.message, args.sender || "");
  }

  /**
   * Show a message and its report on the page.
   *
   * :param args: The validated arguments with message and sender.
   * :return: The analysis with the page's version, or {ok: false, reason, field}.
   */
  static showCheck(args) {
    return App.page.showCheck(args.message, args.sender || "");
  }

  /**
   * Read the guide for some situations, or all of them.
   *
   * :param args: The validated arguments with situations.
   * :return: The guide.
   */
  static safetyGuide(args) {
    return App.page.safetyGuide(args.situations || []);
  }
}

export const registerActions = SiteActions.registerActions;
