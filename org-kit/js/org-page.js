// The organisation's page: it lists the official channels from official-channels.json and
// checks one contact at a time. The assistant's actions call the same page object.
import { OfficialChannels } from "./channels.js";
import { CHANNELS } from "./channels-data.js";
import { ActionDefinitions } from "./action-definitions.js";

/**
 * The page object. There is one, App.page, made when the module loads.
 */
export class App {
  /**
   * The organisation's channels, shared by the page, the actions and the bridge.
   */
  static channels = new OfficialChannels(CHANNELS);

  /**
   * The page object the actions use, set when the module loads.
   */
  static page = null;

  /**
   * Render the lists and wire the check form.
   */
  constructor() {
    this.lastCheck = null;
    this.render();
    const form = document.getElementById("check-form");
    form.addEventListener("submit", this.onSubmit.bind(this));
  }

  /**
   * Fill the lists from the channels.
   */
  render() {
    const summary = App.channels.summary();
    document.getElementById("updated").textContent = summary.updated;
    document.getElementById("updated").setAttribute("datetime", summary.updated);
    App.fill("list-websites", summary.websites.map(entry => [entry.domain, entry.use]));
    App.fill("list-phones", summary.phoneNumbers.map(entry => [entry.number, `${entry.use} ${entry.contacts_you ? "We may call you from this number." : "We never call or text from it."}`]));
    App.fill("list-senders", summary.smsSenders.map(entry => [entry.id, entry.use]));
    App.fill("list-emails", summary.emailDomains.map(entry => [`…@${entry.domain}`, entry.use]));
    App.fill("list-requests", summary.requests.map(entry => [`${entry.weAsk === "never" ? "Never" : "Only if"}: ${entry.label}`, entry.policy]), summary.requests.map(entry => entry.weAsk));
    document.getElementById("report-how").textContent = summary.report.how || "";
  }

  /**
   * Replace a list's items with a strong term and a plain description each.
   *
   * :param id: The list's id.
   * :param rows: Pairs of term and description.
   * :param classes: Optional class names, one per row.
   */
  static fill(id, rows, classes = []) {
    const list = document.getElementById(id);
    const items = rows.map(([term, text], index) => {
      const item = document.createElement("li");
      if (classes[index]) {
        item.className = `ask-${classes[index]}`;
      }
      const strong = document.createElement("strong");
      strong.textContent = term;
      const span = document.createElement("span");
      span.textContent = text;
      item.append(strong, span);
      return item;
    });
    list.replaceChildren(...items);
  }

  /**
   * The published channels and the last check made on the page.
   *
   * :return: Plain JSON data.
   */
  getState() {
    return {
      ...App.channels.summary(),
      lastCheckOnPage: this.lastCheck ? { ...this.lastCheck } : null,
    };
  }

  /**
   * Check contacts and requests against the channels. Changes nothing on the page.
   *
   * :param query: links, phones, senders, emails and requests, each a list.
   * :return: The verdicts and policies, or {ok: false, reason} when nothing was given.
   */
  checkContacts(query) {
    return ActionDefinitions.runCheck(App.channels, query);
  }

  /**
   * Check one contact from the page's form and show the verdict.
   *
   * :param kind: "link", "phone", "sender" or "email".
   * :param value: What the visitor pasted.
   * :return: The verdict, or {ok: false, reason, field} when the value is empty.
   */
  checkOne(kind, value) {
    const text = String(value || "").trim();
    if (!text) {
      return { ok: false, reason: "Paste a link, number, sender name or email address first.", field: "value" };
    }
    const key = { link: "links", phone: "phones", sender: "senders", email: "emails" }[kind];
    if (!key) {
      return { ok: false, reason: "Choose what kind of contact it is.", field: "kind" };
    }
    const verdict = App.channels.check({ [key]: [text] }).contacts[0];
    this.lastCheck = verdict;
    this.showVerdict(verdict);
    return { ok: true, verdict: verdict };
  }

  /**
   * Show a verdict in the result panel.
   *
   * :param verdict: One verdict from OfficialChannels.
   */
  showVerdict(verdict) {
    const panel = document.getElementById("check-result");
    const heading = document.createElement("p");
    heading.className = verdict.official ? "verdict-ours" : "verdict-not-ours";
    heading.textContent = verdict.official ? `Yes, ${verdict.value} is ours.` : `No, ${verdict.value} is not one of our official channels.`;
    const note = document.createElement("p");
    note.textContent = verdict.note;
    panel.replaceChildren(heading, note);
  }

  /**
   * Handle the check form.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const kind = document.getElementById("check-kind").value;
    const input = document.getElementById("check-value");
    const result = this.checkOne(kind, input.value);
    input.setCustomValidity(result.ok ? "" : result.reason);
    if (!result.ok) {
      input.reportValidity();
    }
  }
}

App.page = new App();
