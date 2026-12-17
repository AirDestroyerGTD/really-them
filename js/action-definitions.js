// The checker's action definitions, shared by the page's actions (site-actions.js) and the
// action bridge (bridge/bridge-actions.js), so both offer the same tools with the same
// words. No page access here: the bridge frame has no page.
import { MessageAnalyzer } from "./analyzer.js";
import { SafetyGuide } from "./guide.js";

/**
 * Builds the checker's action definitions.
 */
export class CheckerActions {
  /**
   * The input both message actions take.
   *
   * :return: The input schema.
   */
  static messageSchema() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["message"],
      properties: {
        message: {
          type: "string",
          minLength: 1,
          maxLength: MessageAnalyzer.MAX_TEXT,
          description: "The message the visitor received, exactly as they gave it. For a single link, number or sender name, give just that.",
        },
        sender: {
          type: "string",
          maxLength: 200,
          description: "Who it came from as their phone or email shows it, such as a number, a name like LARKSPUR or an address, if the visitor said. Otherwise leave it out.",
        },
      },
    };
  }

  /**
   * The analysis of a message.
   *
   * :param execute: The function that runs it.
   * :return: The action definition.
   */
  static checkMessage(execute) {
    return {
      name: "check_message",
      description: "Analyse a message someone received, or a link, number or sender from one. Returns its links (real host, registered domain, warning flags), phone numbers, emails, what it asks for, how it pressures, a warning level (strong, some or none; never safe), advice, and claimedSenders: the listed organisations it claims to be from, each with name, page and the question to ask it. Changes nothing. Call it first whenever the visitor shares a message, link, number or sender.",
      effect: "read",
      inputSchema: CheckerActions.messageSchema(),
      execute: execute,
    };
  }

  /**
   * Showing a message and its report on the page.
   *
   * :param execute: The function that shows it.
   * :return: The action definition.
   */
  static showCheck(execute) {
    return {
      name: "show_check",
      description: "Put a message into this page's check form and show its report there, replacing what the form shows. Call it only when the visitor asks to see the check on the page. Returns the same analysis as check_message.",
      effect: "write",
      inputSchema: CheckerActions.messageSchema(),
      execute: execute,
    };
  }

  /**
   * The "already replied" guide.
   *
   * :param execute: The function that reads it.
   * :return: The action definition.
   */
  static safetyGuide(execute) {
    return {
      name: "get_safety_guide",
      description: "Read the page's first steps for someone who already responded to a suspicious message: clicked (tapped a link), typed_password, shared_code, card_details (gave card details or paid), sent_money (moved money, gift cards or crypto), remote_access (installed a screen-sharing app), replied (replied or called back). Give the situations that apply, or none for all. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          situations: {
            type: "array",
            maxItems: 7,
            items: { type: "string", enum: SafetyGuide.ids() },
            description: "What the visitor already did. Leave it out for the whole guide.",
          },
        },
      },
      execute: execute,
    };
  }
}
