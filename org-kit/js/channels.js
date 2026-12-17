// Answers "is this really you?" from an organisation's own published list of official
// channels (official-channels.json). Pure code: the page, the action bridge that other
// sites call, and the tests all use it.

/**
 * The kinds of request an organisation states a policy on. The checker site uses the same
 * names, so a question and its answer line up.
 */
export const REQUEST_LABELS = {
  one_time_code: "a one-time or verification code",
  pin: "your PIN",
  password: "a password",
  card_number: "card details",
  transfer_to_safe_account: "moving your money to another account",
  pay_fee_by_link: "paying a fee",
  gift_cards: "gift cards",
  crypto: "cryptocurrency",
  remote_access_app: "installing a remote access app",
  personal_id: "an ID or social security number",
  update_details_by_link: "updating or confirming your details through a link",
  call_back_number: "calling a number given in the message",
};

/**
 * One organisation's official channels, and the checks against them.
 */
export class OfficialChannels {
  /**
   * The format name and version that official-channels.json declares.
   */
  static FORMAT = "official-channels/1";

  /**
   * :param data: The parsed official-channels.json.
   * :raises Error: When the data is not in the official-channels/1 format.
   */
  constructor(data) {
    OfficialChannels.validate(data);
    this.data = data;
  }

  /**
   * Check that data follows the format, so a publisher's mistake shows up at once.
   *
   * :param data: The parsed file.
   * :raises Error: Naming the first problem.
   */
  static validate(data) {
    const fail = message => {
      throw new Error(`official-channels.json: ${message}`);
    };
    if (!data || data.format !== OfficialChannels.FORMAT) {
      fail(`"format" must be "${OfficialChannels.FORMAT}".`);
    }
    if (!data.organisation?.name) {
      fail("\"organisation.name\" is required.");
    }
    for (const key of ["domains", "phone_numbers", "sms_senders", "email_domains", "requests"]) {
      if (!Array.isArray(data[key])) {
        fail(`"${key}" must be a list.`);
      }
    }
    if (!data.domains.length) {
      fail("\"domains\" must list at least one domain.");
    }
    for (const entry of data.requests) {
      if (!Object.hasOwn(REQUEST_LABELS, entry.kind)) {
        fail(`unknown request kind "${entry.kind}".`);
      }
      if (!["never", "only_if"].includes(entry.we_ask)) {
        fail(`"we_ask" for ${entry.kind} must be "never" or "only_if".`);
      }
    }
  }

  /**
   * The published channels, as the page lists them.
   *
   * :return: A copy of the organisation, its channels, what it never asks for, how to
   *   report a message and the date of the list.
   */
  summary() {
    const data = this.data;
    return {
      organisation: { ...data.organisation },
      updated: data.updated,
      websites: data.domains.map(entry => ({ ...entry })),
      phoneNumbers: data.phone_numbers.map(entry => ({ ...entry })),
      smsSenders: data.sms_senders.map(entry => ({ ...entry })),
      emailDomains: data.email_domains.map(entry => ({ ...entry })),
      requests: data.requests.map(entry => ({ kind: entry.kind, label: REQUEST_LABELS[entry.kind], weAsk: entry.we_ask, policy: entry.policy })),
      report: { ...(data.report || {}) },
    };
  }

  /**
   * Check contacts and requests from a message against the published channels.
   *
   * :param query: links, phones, senders and emails as lists of strings, and requests as
   *   a list of request kinds. Any may be missing.
   * :return: One verdict per contact, the policy for each request, and how to reach the
   *   organisation safely. A contact is "official" only when it is on the list.
   */
  check(query) {
    const verdicts = [];
    for (const link of query.links || []) {
      verdicts.push(this.checkLink(link));
    }
    for (const phone of query.phones || []) {
      verdicts.push(this.checkPhone(phone));
    }
    for (const sender of query.senders || []) {
      verdicts.push(this.checkSender(sender));
    }
    for (const email of query.emails || []) {
      verdicts.push(this.checkEmail(email));
    }
    const requests = [];
    for (const kind of query.requests || []) {
      requests.push(this.policyFor(kind));
    }
    return {
      organisation: this.data.organisation.name,
      updated: this.data.updated,
      contacts: verdicts,
      requests: requests,
      howToReachUs: this.howToReachUs(),
      report: this.data.report?.how || null,
      note: "Only contacts on this list are ours. Anything else is not one of our official channels.",
    };
  }

  /**
   * Check a link or a bare domain.
   *
   * :param value: The link as written, such as "https://x.example/login" or "x.example".
   * :return: The verdict.
   */
  checkLink(value) {
    const text = String(value).trim();
    const host = OfficialChannels.hostOf(text);
    if (!host) {
      return OfficialChannels.verdict("link", text, false, null, "This is not a web address.");
    }
    const match = this.data.domains.find(entry => host === entry.domain || host.endsWith(`.${entry.domain}`));
    if (match) {
      return OfficialChannels.verdict("link", text, true, match.domain, match.use);
    }
    const usesName = this.nameWords().some(word => host.replace(/[^a-z0-9]/g, "").includes(word));
    return OfficialChannels.verdict("link", text, false, null, usesName
      ? `${host} uses our name, but it is not one of our websites.`
      : `${host} is not one of our websites.`);
  }

  /**
   * Check a phone number, comparing digits only. Numbers match on their last 10 digits,
   * so "+1 555 0142" and "(555) 0142" with or without the country code agree.
   *
   * :param value: The number as written.
   * :return: The verdict.
   */
  checkPhone(value) {
    const text = String(value).trim();
    const digits = text.replace(/\D/g, "");
    if (digits.length < 5) {
      return OfficialChannels.verdict("phone", text, false, null, "This is not a phone number.");
    }
    const key = digits.slice(-10);
    const match = this.data.phone_numbers.find(entry => {
      const own = entry.number.replace(/\D/g, "");
      return own.slice(-10) === key || (own.length > key.length && own.endsWith(key) && key.length >= 7) || (key.length > own.length && key.endsWith(own) && own.length >= 7);
    });
    if (match) {
      const calls = match.contacts_you ? "We may contact you from this number." : "We do not call or text from this number; it is for you to call us.";
      return OfficialChannels.verdict("phone", text, true, match.number, `${match.use} ${calls}`);
    }
    return OfficialChannels.verdict("phone", text, false, null, "This is not one of our phone numbers.");
  }

  /**
   * Check a text message sender name or short code, such as "LARKSPUR" or "52775".
   *
   * :param value: The sender as the phone shows it.
   * :return: The verdict.
   */
  checkSender(value) {
    const text = String(value).trim();
    const key = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const match = this.data.sms_senders.find(entry => entry.id.toUpperCase().replace(/[^A-Z0-9]/g, "") === key);
    if (match) {
      return OfficialChannels.verdict("sender", text, true, match.id, `${match.use} Scammers can fake a sender name, so the content still matters.`);
    }
    if (/^\+?[\d\s().-]{7,}$/.test(text)) {
      return this.checkPhone(text);
    }
    return OfficialChannels.verdict("sender", text, false, null, "We never send texts under this name.");
  }

  /**
   * Check an email address or the domain after "@".
   *
   * :param value: The address or domain.
   * :return: The verdict.
   */
  checkEmail(value) {
    const text = String(value).trim().toLowerCase();
    const domain = text.includes("@") ? text.split("@").pop() : text;
    const match = this.data.email_domains.find(entry => domain === entry.domain || domain.endsWith(`.${entry.domain}`));
    if (match) {
      return OfficialChannels.verdict("email", text, true, match.domain, `${match.use} A sender address can be faked, so the content still matters.`);
    }
    return OfficialChannels.verdict("email", text, false, null, `${domain} is not one of our email domains.`);
  }

  /**
   * The organisation's published policy on one kind of request.
   *
   * :param kind: A request kind from REQUEST_LABELS.
   * :return: kind, label, weAsk ("never", "only_if" or "not_stated") and the policy.
   */
  policyFor(kind) {
    const entry = this.data.requests.find(item => item.kind === kind);
    if (!entry) {
      return { kind: kind, label: REQUEST_LABELS[kind] || kind, weAsk: "not_stated", policy: "Our list says nothing about this. Ask us through a channel on this list." };
    }
    return { kind: kind, label: REQUEST_LABELS[kind], weAsk: entry.we_ask, policy: entry.policy };
  }

  /**
   * The safe ways to reach the organisation: its main website and the numbers you call.
   *
   * :return: Short lines.
   */
  howToReachUs() {
    const lines = [];
    const main = this.data.domains[0];
    lines.push(`Website: https://${main.domain} (${main.use})`);
    for (const phone of this.data.phone_numbers) {
      lines.push(`Phone: ${phone.number} (${phone.use})`);
    }
    return lines;
  }

  /**
   * The organisation's name as words that may appear in a fake address, such as
   * "larkspur" and "larkspurbank".
   *
   * :return: The words, at least 5 letters each.
   */
  nameWords() {
    const names = [this.data.organisation.name, ...(this.data.organisation.aliases || [])];
    return [...new Set(names.map(name => name.toLowerCase().replace(/[^a-z0-9]/g, "")))].filter(word => word.length >= 5);
  }

  /**
   * The host name in a link or bare domain, or null.
   *
   * :param text: The link.
   * :return: The lower-case host.
   */
  static hostOf(text) {
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`);
      return url.hostname.toLowerCase().replace(/\.$/, "") || null;
    } catch {
      return null;
    }
  }

  /**
   * Make one verdict.
   *
   * :param kind: "link", "phone", "sender" or "email".
   * :param value: What was checked.
   * :param official: Whether it is on the list.
   * :param matched: The list entry it matched, or null.
   * :param note: What it is used for, or why it is not ours.
   * :return: The verdict.
   */
  static verdict(kind, value, official, matched, note) {
    return { kind: kind, value: value, official: official, matched: matched, note: note };
  }
}
