// The checker's page: the message form, the report, the directory of organisations you can
// ask, and the "already replied" guide. The assistant's actions call this same page object.
import { MessageAnalyzer } from "./analyzer.js";
import { SENDERS } from "./senders.js";
import { GUIDE, SafetyGuide } from "./guide.js";

/**
 * Example messages for the page's "Try an example" buttons. Both are made up, and use the
 * fictional demo organisations.
 */
export const EXAMPLES = {
  bank: {
    sender: "+1 555 0199",
    message: "LARKSPUR: Your account has been locked after unusual activity. Verify your identity at https://larkspur-secure.co/login within 24 hours or it will be closed. Then reply with the 6-digit code we send you.",
  },
  parcel: {
    sender: "+1 555 0177",
    message: "Swiftpost: tu paquete está retenido por dirección incompleta. Pagá la tasa de reenvío de $1,99 hoy en swiftpost-redelivery.top/pago para que no sea devuelto al remitente.",
  },
};

/**
 * The page object. There is one, App.page, made when the module loads.
 */
export class App {
  /**
   * The page object the actions use, set when the module loads.
   */
  static page = null;

  /**
   * Render the directory and the guide, and wire the form and the example buttons.
   */
  constructor() {
    this.version = 0;
    this.lastReport = null;
    this.renderDirectory();
    this.renderGuide();
    document.getElementById("check-form").addEventListener("submit", this.onSubmit.bind(this));
    document.getElementById("example-bank").addEventListener("click", this.onExample.bind(this, "bank"));
    document.getElementById("example-parcel").addEventListener("click", this.onExample.bind(this, "parcel"));
  }

  /**
   * The organisations a visitor can ask, without their partner tool names.
   *
   * :return: id, name, page and network URL of each.
   */
  static directory() {
    return SENDERS.map(sender => ({ id: sender.id, name: sender.name, kind: sender.kind, page: sender.page, network: sender.network }));
  }

  /**
   * Analyse a message against the directory. Changes nothing on the page.
   *
   * :param message: The message text.
   * :param sender: Who it came from, as the visitor's app shows it.
   * :return: The analysis, or {ok: false, reason, field} for an empty message.
   */
  checkMessage(message, sender = "") {
    const text = String(message || "");
    if (!text.trim()) {
      return { ok: false, reason: "Paste the message you received first.", field: "message" };
    }
    if (text.length > MessageAnalyzer.MAX_TEXT) {
      return { ok: false, reason: `The message is longer than ${MessageAnalyzer.MAX_TEXT} characters. Paste the part with the links and what it asks for.`, field: "message" };
    }
    return { ok: true, ...MessageAnalyzer.analyze(text, { sender: sender, senders: SENDERS }) };
  }

  /**
   * Check a message and show it, and its report, in the page's form and report panel.
   *
   * :param message: The message text.
   * :param sender: Who it came from.
   * :return: The analysis with the page's new version, or {ok: false, reason, field}.
   */
  showCheck(message, sender = "") {
    const result = this.checkMessage(message, sender);
    if (!result.ok) {
      return result;
    }
    document.getElementById("message").value = String(message);
    document.getElementById("sender").value = String(sender || "");
    this.lastReport = result;
    this.version += 1;
    this.renderReport(result);
    document.getElementById("check-status").textContent = `${result.levelLabel}.`;
    return { ...result, version: this.version };
  }

  /**
   * What the page shows now.
   *
   * :return: The directory, the guide's situations and the last report on the page.
   */
  getState() {
    return {
      directory: App.directory(),
      guideSituations: GUIDE.map(entry => ({ id: entry.id, title: entry.title })),
      version: this.version,
      reportOnPage: this.lastReport ? {
        level: this.lastReport.level,
        levelLabel: this.lastReport.levelLabel,
        claimedSenders: this.lastReport.claimedSenders.map(entry => entry.name),
      } : null,
    };
  }

  /**
   * The guide entries for some situations, or all of them.
   *
   * :param situations: Situation ids, or an empty list.
   * :return: The guide.
   */
  safetyGuide(situations = []) {
    return SafetyGuide.read(situations);
  }

  /**
   * Fill the directory list.
   */
  renderDirectory() {
    const items = SENDERS.map(sender => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = sender.page;
      link.textContent = sender.name;
      const kind = document.createElement("span");
      kind.textContent = ` · ${sender.kind} · `;
      const network = document.createElement("code");
      network.textContent = sender.network;
      item.append(link, kind, network);
      return item;
    });
    document.getElementById("directory-list").replaceChildren(...items);
  }

  /**
   * Fill the guide, one block per situation.
   */
  renderGuide() {
    const blocks = GUIDE.map(entry => {
      const block = document.createElement("details");
      block.id = `guide-${entry.id}`;
      const summary = document.createElement("summary");
      summary.textContent = entry.title;
      const list = document.createElement("ol");
      list.append(...entry.steps.map(step => {
        const item = document.createElement("li");
        item.textContent = step;
        return item;
      }));
      block.append(summary, list);
      return block;
    });
    document.getElementById("guide-list").replaceChildren(...blocks);
  }

  /**
   * Show a report in the report panel.
   *
   * :param result: The analysis.
   */
  renderReport(result) {
    const level = document.getElementById("report-level");
    level.textContent = result.levelLabel;
    level.className = `level level-${result.level}`;
    App.fillList("report-reasons", result.reasons);
    App.fillList("report-advice", result.advice);
    const links = result.links.map(link => {
      const item = document.createElement("li");
      const host = document.createElement("strong");
      host.textContent = link.host;
      const real = document.createElement("span");
      real.textContent = link.registeredDomain === link.host ? "" : ` (registered domain: ${link.registeredDomain})`;
      const flags = document.createElement("ul");
      flags.append(...link.flags.map(flag => {
        const entry = document.createElement("li");
        entry.textContent = flag.note;
        return entry;
      }));
      item.append(host, real, flags);
      return item;
    });
    document.getElementById("report-links").replaceChildren(...(links.length ? links : [App.item("No links found.")]));
    const contacts = [
      ...result.phones.map(phone => `Phone number: ${phone}`),
      ...result.emails.map(email => `Email address: ${email}`),
      ...(result.sender ? [`Sent from: ${result.sender}`] : []),
    ];
    App.fillList("report-contacts", contacts.length ? contacts : ["None found."]);
    const claimed = document.getElementById("report-claimed");
    if (result.claimedSenders.length) {
      const blocks = result.claimedSenders.map(entry => {
        const block = document.createElement("p");
        block.className = "claimed-note";
        const name = document.createElement("strong");
        name.textContent = `It claims to be from ${entry.name}. `;
        const text = document.createElement("span");
        text.textContent = `${entry.name} publishes its official channels. Ask the assistant below to check with them, or compare with `;
        const link = document.createElement("a");
        link.href = entry.page;
        link.textContent = `${entry.name}${entry.name.endsWith("s") ? "'" : "'s"} own page`;
        block.append(name, text, link, ".");
        return block;
      });
      claimed.replaceChildren(...blocks);
    } else {
      claimed.replaceChildren();
    }
    const report = document.getElementById("report");
    report.hidden = false;
  }

  /**
   * Replace a list's items with plain text items.
   *
   * :param id: The list's id.
   * :param lines: The lines.
   */
  static fillList(id, lines) {
    document.getElementById(id).replaceChildren(...lines.map(App.item));
  }

  /**
   * Make a plain list item.
   *
   * :param text: Its text.
   * :return: The item.
   */
  static item(text) {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  }

  /**
   * Handle the form: check the message and show the report.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const input = document.getElementById("message");
    const result = this.showCheck(input.value, document.getElementById("sender").value);
    input.setCustomValidity(result.ok ? "" : result.reason);
    if (!result.ok) {
      input.reportValidity();
      return;
    }
    document.getElementById("report").focus();
  }

  /**
   * Fill the form with an example and check it.
   *
   * :param name: "bank" or "parcel".
   */
  onExample(name) {
    const example = EXAMPLES[name];
    this.showCheck(example.message, example.sender);
    document.getElementById("report").focus();
  }
}

App.page = new App();
