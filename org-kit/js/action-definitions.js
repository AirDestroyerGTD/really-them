// The organisation's two reads, as one definition each, so the page's actions and the
// action bridge offer the same tool with the same words. No page access here: the bridge
// frame has no page.
import { REQUEST_LABELS } from "./channels.js";

/**
 * Builds the action definitions shared by site-actions.js and bridge/bridge-actions.js.
 */
export class ActionDefinitions {
  /**
   * The read of the published channels.
   *
   * :param execute: The function that returns the channels.
   * :return: The action definition.
   */
  static channels(execute) {
    return {
      name: "get_official_channels",
      description: "Read the organisation's published official channels: websites, phone numbers (and whether it calls from them), text sender names, email domains, what it asks for and never asks for, and how to report a message. Call it before answering how to recognise or reach the organisation.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: execute,
    };
  }

  /**
   * The check of contacts and requests from a message.
   *
   * :param execute: The function that runs the check.
   * :return: The action definition.
   */
  static check(execute) {
    const list = (description, maxLength) => ({
      type: "array",
      maxItems: 10,
      items: { type: "string", minLength: 1, maxLength: maxLength },
      description: description,
    });
    return {
      name: "check_contact",
      description: "Check whether links, phone numbers, text sender names or email addresses from a message are the organisation's official channels, and its policy on what the message asks for. Call it whenever anyone asks if something is really from the organisation, with every contact in the request in the matching list. Returns a verdict per contact (official true or false, with a note), a policy per request (weAsk never, only_if or not_stated), and how to reach the organisation safely. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          links: list("Links or bare domains, as written, such as larkspur-secure.co/login.", 300),
          phones: list("Phone numbers, as written.", 40),
          senders: list("Text message sender names or short codes, such as LARKSPUR or 52775.", 40),
          emails: list("Email addresses, or the domain after @.", 200),
          requests: {
            type: "array",
            maxItems: 12,
            items: { type: "string", enum: Object.keys(REQUEST_LABELS) },
            description: "What the message asks for: one_time_code (a code), pin, password, card_number (card details), transfer_to_safe_account, pay_fee_by_link, gift_cards, crypto, remote_access_app, personal_id, update_details_by_link, call_back_number (call a number in the message).",
          },
        },
      },
      execute: execute,
    };
  }

  /**
   * Run a check, refusing an empty one.
   *
   * :param channels: An OfficialChannels.
   * :param args: The validated arguments.
   * :return: {ok: true, ...verdicts}, or {ok: false, reason} when nothing was given.
   */
  static runCheck(channels, args) {
    const total = ["links", "phones", "senders", "emails", "requests"].reduce((sum, key) => sum + (args[key] || []).length, 0);
    if (!total) {
      return { ok: false, reason: "Give at least one link, phone number, sender, email address or request to check." };
    }
    return { ok: true, ...channels.check(args) };
  }
}
