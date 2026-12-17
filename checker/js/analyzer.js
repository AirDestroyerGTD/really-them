// Reads a suspicious message the way a careful friend would: which links it really points
// to, what it asks you to do, and how it pressures you. Pure code with no page and no
// network, so the page, the assistant and the tests all get the same answer.
//
// It never says a message is safe. Only the organisation it claims to come from can say
// whether a link, number or sender is theirs, so it also writes the question to ask them.

/**
 * Link hosts that only redirect, so the message hides where the link goes.
 */
const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "cutt.ly", "rb.gy", "is.gd", "ow.ly", "shorturl.at",
  "tiny.cc", "rebrand.ly", "s.id", "t.ly", "v.gd", "buff.ly", "goo.su", "short.gy",
  "bitly.com", "lnkd.in", "qrco.de", "urlz.fr", "acortar.link", "acortaurl.com",
]);

/**
 * Suffixes under which anyone can make a site for free. A brand's site there is rare.
 */
const FREE_HOSTS = [
  "github.io", "vercel.app", "pages.dev", "netlify.app", "web.app", "firebaseapp.com",
  "herokuapp.com", "blogspot.com", "wixsite.com", "weebly.com", "glitch.me", "onrender.com",
  "workers.dev", "ngrok.io", "ngrok-free.app", "azurewebsites.net", "appspot.com",
  "000webhostapp.com", "webflow.io", "framer.website", "replit.app", "surge.sh",
  "square.site", "carrd.co", "godaddysites.com", "my.canva.site", "rf.gd",
];

/**
 * Two-label public suffixes, so "bank.com.ar" counts as one registered domain.
 */
const SECOND_LEVEL = new Set([
  "co.uk", "org.uk", "gov.uk", "ac.uk", "me.uk", "com.ar", "gob.ar", "net.ar", "org.ar",
  "com.br", "net.br", "gov.br", "com.mx", "gob.mx", "com.co", "gov.co", "com.pe", "gob.pe",
  "com.uy", "com.py", "com.bo", "com.ec", "com.ve", "cl.com", "com.au", "net.au", "org.au",
  "co.nz", "co.za", "co.in", "co.jp", "ne.jp", "com.cn", "com.tr", "com.sg", "com.my",
  "co.id", "or.id", "com.ph", "com.es", "co.il", "com.ng", "co.ke",
]);

/**
 * Top-level domains that scam campaigns use far more often than real organisations.
 */
const RISKY_TLDS = new Set([
  "zip", "mov", "top", "xyz", "click", "cfd", "sbs", "icu", "buzz", "rest", "bond", "lat",
  "cam", "quest", "cyou", "monster", "gq", "tk", "ml", "cf", "ga", "work", "live", "shop",
  "online", "site", "vip", "win", "loan", "info",
]);

/**
 * Generic top-level domains a link without "http" or "www" may end in. Two-letter country
 * codes are accepted too.
 */
const GENERIC_TLDS = new Set([
  "com", "net", "org", "info", "biz", "app", "dev", "io", "co", "me", "ly", "cc", "link",
  "page", "help", "support", "services", "delivery", "express", "today", "store", "tech",
  "example", "test", "club", "pro", "mobi", "tv", "ws", "name", "page",
  ...RISKY_TLDS,
]);

/**
 * What a message can ask for that a real organisation never asks for by message, or only
 * in narrow cases. The checker and the organisations' sites use the same kinds.
 * Each pattern covers English and Spanish.
 */
export const REQUEST_KINDS = {
  one_time_code: {
    short: "codes",
    label: "a one-time or verification code",
    pattern: /\b(one[- ]?time (?:pass(?:word|code)|code)|(?:reply|respond|send|forward|share|tell us|give us)(?: us| me)?(?: with)? (?:the|your|this) code|the code (?:we|you) (?:sent|received|got)|verification code|security code|auth(?:entication)? code|\d[- ]digit code|OTP|c[oó]digo(?: de (?:verificaci[oó]n|seguridad|acceso|confirmaci[oó]n))?|token)\b/i,
  },
  pin: {
    short: "PINs",
    label: "your PIN",
    pattern: /\bPIN\b/,
  },
  password: {
    short: "passwords",
    label: "a password",
    pattern: /\b(password|passcode|log-?in details|contrase[ñn]a|clave(?: de (?:acceso|home ?banking|internet))?)\b/i,
  },
  card_number: {
    short: "card details",
    label: "card details",
    pattern: /\b(card (?:number|details|info(?:rmation)?)|CVV|CVC|expiry date|n[uú]mero de (?:tu |la )?tarjeta|datos de (?:tu |la )?tarjeta|vencimiento de (?:tu |la )?tarjeta)\b/i,
  },
  transfer_to_safe_account: {
    short: "transfers",
    label: "moving your money to another account",
    pattern: /\b(safe account|secure account|holding account|protected account|transfer (?:your|the|all) (?:money|funds|balance|savings)|move your (?:money|funds|savings)|cuenta (?:segura|protegida|de resguardo)|transfer[ií]r? (?:tu|el|todo (?:tu|el)) (?:dinero|saldo))\b/i,
  },
  pay_fee_by_link: {
    short: "fees",
    label: "paying a fee",
    pattern: /\b(pay(?:ment of)? (?:a |the |your )?(?:small |outstanding |pending )?(?:fee|charge|customs|duty|duties|toll|fine)|(?:redelivery|delivery|shipping|customs|handling|release) (?:fee|charge)|pag(?:a|á|ar|ue|ues) (?:una |la |el )?(?:tasa|tarifa|aduana|cargo|env[ií]o|multa)|tasa (?:de|por) (?:aduana|env[ií]o|reenv[ií]o))\b/i,
  },
  gift_cards: {
    short: "gift cards",
    label: "gift cards",
    pattern: /\b(gift ?cards?|steam card|google play card|itunes card|apple gift|tarjetas? de regalo)\b/i,
  },
  crypto: {
    short: "crypto",
    label: "cryptocurrency",
    pattern: /\b(bitcoin|btc|crypto(?:currency)?|usdt|tether|wallet address|cripto(?:moneda)?s?)\b/i,
  },
  remote_access_app: {
    short: "remote access",
    label: "installing a remote access app",
    pattern: /\b(anydesk|teamviewer|quick ?support|rustdesk|remote access|screen ?shar(?:e|ing)|acceso remoto|compartir (?:la )?pantalla)\b/i,
  },
  personal_id: {
    short: "ID numbers",
    label: "an ID or social security number",
    pattern: /\b(social security|SSN|passport number|national id|DNI|CUIL|CUIT|n[uú]mero de documento|ID number)\b/i,
  },
  update_details_by_link: {
    short: "detail updates via links",
    label: "updating or confirming your details through a link",
    pattern: /\b((?:update|confirm|verify|validate|unlock|reactivate|restore) (?:your |the )?(?:details|account|information|info|identity|address|delivery address|access)|actualiz(?:a|á|ar) (?:tus |los )?datos|verific(?:a|á|ar) (?:tu |la )?(?:cuenta|identidad)|valid(?:a|á|ar) (?:tu |la )?(?:cuenta|identidad)|desbloque(?:a|á|ar) (?:tu |la )?cuenta|confirm(?:a|á|ar) (?:tu |la )?(?:direcci[oó]n|identidad|cuenta))\b/i,
  },
  call_back_number: {
    short: "call-backs",
    label: "calling a number given in the message",
    pattern: /\b(call (?:us )?(?:now |back |immediately )?(?:on|at)|call this number|contact us on|ll[aá]manos(?: al)?|llam(?:a|á|e) al|comunicate al)\b/i,
  },
};

/**
 * Ways a message pushes you to act before you think. English and Spanish.
 */
const PRESSURE_KINDS = {
  urgency: {
    label: "rushes you",
    pattern: /\b(urgent(?:ly)?|immediately|right away|as soon as possible|within \d+ ?(?:hours?|hrs?|minutes?|mins?|days?)|today only|final (?:notice|warning|reminder)|last (?:chance|notice|warning)|expires? (?:today|soon|in)|urgente|inmediatamente|de inmediato|dentro de (?:las )?\d+ ?(?:horas|minutos|d[ií]as)|[uú]ltimo aviso|vence hoy|(?:by|before|until) (?:the end of )?today|(?:pay|verify|confirm|update|act) (?:\w+ ){0,6}today|hoy mismo|antes de (?:las \d+ de )?hoy|(?:pag|verific|confirm|actualiz)(?:a|á|ar)\s.{0,60}\bhoy)\b/i,
  },
  threat: {
    label: "threatens a loss or penalty",
    pattern: /\b(suspend(?:ed)?|block(?:ed)?|lock(?:ed)?|clos(?:e|ed|ure)|deactivat(?:e|ed)|terminat(?:e|ed)|legal action|arrest|warrant|penalt(?:y|ies)|returned to sender|destroyed|suspendid[ao]|bloquead[ao]|cerrad[ao]|desactivad[ao]|cancelad[ao]|multa|acci[oó]n legal|devuelto al remitente)\b/i,
  },
  reward: {
    label: "promises money or a prize",
    pattern: /\b(you(?:'ve| have)? won|winner|prize|reward|refund|cash ?back|claim (?:your|now)|bonus|ganaste|ganador|premio|reembolso|reclam(?:a|á|ar)|bonificaci[oó]n)\b/i,
  },
  delivery_problem: {
    label: "says a parcel is stuck",
    pattern: /\b((?:parcel|package|shipment|delivery)\b.{0,50}\b(?:held|on hold|pending|could not be delivered|failed|unpaid|awaiting payment|undeliverable)|(?:paquete|env[ií]o|encomienda)\b.{0,50}\b(?:retenid[oa]|pendiente|no (?:pudo|se pudo) (?:ser )?entregar|en espera))/i,
  },
  secrecy: {
    label: "asks you to keep it secret",
    pattern: /\b(do not (?:tell|share this with) (?:anyone|anybody|staff|the bank)|keep (?:this|it) (?:secret|confidential|between us)|no (?:se lo )?(?:digas|cuentes) a nadie|mantenelo en secreto|confidencial)\b/i,
  },
};

/**
 * Reads messages and reports what they point to, ask for and pressure you with.
 */
export class MessageAnalyzer {
  /**
   * The most characters of a message that are read. Longer text is cut.
   */
  static MAX_TEXT = 4000;

  /**
   * The most characters of the question for the organisation, so it fits on the consent
   * card the visitor sees before anything is sent.
   */
  static MAX_QUESTION = 140;

  /**
   * Analyse a message.
   *
   * :param text: The message as the visitor received it.
   * :param options: sender, the number, name or address it came from as the visitor's
   *   phone or mail app shows it; senders, the organisations that publish their official
   *   channels, each with id, name, aliases, tool and page.
   * :return: Links, phone numbers, emails, requests, pressure, the organisations it
   *   claims to be from, a warning level and the question to ask each organisation.
   */
  static analyze(text, options = {}) {
    const message = String(text || "").slice(0, MessageAnalyzer.MAX_TEXT);
    const sender = String(options.sender || "").trim().slice(0, 200);
    const senders = options.senders || [];
    const emails = MessageAnalyzer.emails(message);
    const withoutEmails = emails.reduce((rest, email) => rest.split(email).join(" "), message);
    const links = MessageAnalyzer.links(withoutEmails, senders);
    const phones = MessageAnalyzer.phones(withoutEmails, links);
    const requests = MessageAnalyzer.matchKinds(message, REQUEST_KINDS);
    const pressure = MessageAnalyzer.matchKinds(message, PRESSURE_KINDS);
    const claimed = MessageAnalyzer.claimedSenders(message, sender, links, senders);
    const level = MessageAnalyzer.level(links, requests, pressure);
    return {
      empty: message.trim().length === 0,
      sender: sender || null,
      senderKind: MessageAnalyzer.senderKind(sender),
      links: links,
      phones: phones,
      emails: emails,
      requests: requests,
      pressure: pressure,
      claimedSenders: claimed.map(entry => ({
        ...entry,
        question: MessageAnalyzer.question(entry, links, phones, emails, sender, requests),
      })),
      level: level.level,
      levelLabel: level.label,
      reasons: level.reasons,
      advice: MessageAnalyzer.advice(level.level, claimed),
    };
  }

  /**
   * Find email addresses.
   *
   * :param text: The message.
   * :return: The addresses, lower case, each once.
   */
  static emails(text) {
    const found = [...text.matchAll(/(?<![\w.%+-]|:\/\/)([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24})/gi)]
      .filter(match => !/:\/\/[^\s]*$/.test(text.slice(0, match.index)))
      .map(match => match[1]);
    return [...new Set(found.map(email => email.toLowerCase()))];
  }

  /**
   * Find links, with or without "https://", and say what is unusual about each.
   *
   * :param text: The message, with email addresses taken out.
   * :param senders: The organisations, whose names count as brand words in a link.
   * :return: One entry per link: text, host, registered domain, flags.
   */
  static links(text, senders) {
    const pattern = /(?<![\w@.-])((?:https?:\/\/(?:[^\s@/]+@)?)?(?:\d{1,3}(?:\.\d{1,3}){3}|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{1,59}))(?::\d{2,5})?(?:[/?#][^\s<>"')\]]*)?)/gi;
    const results = [];
    const seen = new Set();
    for (const match of text.matchAll(pattern)) {
      const raw = match[1].replace(/[.,;:!?]+$/, "");
      const entry = MessageAnalyzer.describeLink(raw, senders);
      if (entry && !seen.has(entry.text.toLowerCase())) {
        seen.add(entry.text.toLowerCase());
        results.push(entry);
      }
    }
    return results.slice(0, 20);
  }

  /**
   * Describe one link candidate, or null when it is not a link, such as "e.g." or a
   * number such as "1.99".
   *
   * :param raw: The text that looked like a link.
   * :param senders: The organisations.
   * :return: The link entry, or null.
   */
  static describeLink(raw, senders) {
    const hasScheme = /^https?:\/\//i.test(raw);
    const url = MessageAnalyzer.parseUrl(hasScheme ? raw : `http://${raw}`);
    if (!url) {
      return null;
    }
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    const labels = host.split(".");
    const tld = labels[labels.length - 1];
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    const looksLikeLink = hasScheme || (isIp && /[/:]/.test(raw)) || host.startsWith("www.") || tld.length === 2 || GENERIC_TLDS.has(tld) || tld.startsWith("xn--");
    if (!looksLikeLink || labels.length < 2) {
      return null;
    }
    const registered = MessageAnalyzer.registeredDomain(host);
    const flags = [];
    const hiddenTarget = /@/.test(raw.replace(/^https?:\/\//i, "").split("/")[0]);
    if (hiddenTarget) {
      flags.push(MessageAnalyzer.flag("hidden_target", "The part before \"@\" is decoration: the link really goes to " + host + "."));
    }
    if (SHORTENERS.has(registered) || SHORTENERS.has(host)) {
      flags.push(MessageAnalyzer.flag("shortener", "A link shortener hides where the link really goes."));
    }
    if (isIp) {
      flags.push(MessageAnalyzer.flag("ip_address", "The link is a bare number (an IP address), not a named website."));
    }
    if (host.includes("xn--")) {
      flags.push(MessageAnalyzer.flag("lookalike_letters", "The address uses look-alike letters from other alphabets."));
    }
    const freeHost = FREE_HOSTS.find(suffix => host === suffix || host.endsWith(`.${suffix}`));
    if (freeHost) {
      flags.push(MessageAnalyzer.flag("free_hosting", `It is on ${freeHost}, where anyone can make a website for free.`));
    }
    if (RISKY_TLDS.has(tld)) {
      flags.push(MessageAnalyzer.flag("risky_ending", `Addresses ending in .${tld} are often used by scams.`));
    }
    if (/^http:\/\//i.test(raw)) {
      flags.push(MessageAnalyzer.flag("not_encrypted", "It starts with http://, not https://."));
    }
    if (!isIp && labels.length >= 5) {
      flags.push(MessageAnalyzer.flag("long_address", "The address has many parts, which can bury the real domain at the end."));
    }
    const brands = [];
    for (const sender of senders) {
      const word = MessageAnalyzer.brandWords(sender).find(token => MessageAnalyzer.squash(host).includes(token) || MessageAnalyzer.nearMiss(registered, token));
      if (word) {
        brands.push(sender.id);
      }
    }
    if (brands.length) {
      flags.push(MessageAnalyzer.flag("uses_brand_name", "It uses an organisation's name. Only that organisation can say whether the address is theirs."));
    }
    const misspelt = senders.filter(sender => MessageAnalyzer.brandWords(sender).some(token => MessageAnalyzer.nearMiss(registered, token)));
    if (misspelt.length) {
      flags.push(MessageAnalyzer.flag("misspelt_name", `It looks like ${misspelt.map(sender => sender.name).join(" or ")} with letters changed.`));
    }
    return {
      text: raw,
      host: host,
      registeredDomain: registered,
      brands: brands,
      flags: flags,
    };
  }

  /**
   * Parse a URL without throwing.
   *
   * :param text: The URL text.
   * :return: The URL, or null.
   */
  static parseUrl(text) {
    try {
      return new URL(text);
    } catch {
      return null;
    }
  }

  /**
   * The registered domain of a host: the part a person buys, such as "bank.com.ar" for
   * "login.bank.com.ar", or "name.github.io" on a free host.
   *
   * :param host: The host name.
   * :return: The registered domain.
   */
  static registeredDomain(host) {
    const labels = host.split(".");
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      return host;
    }
    const lastTwo = labels.slice(-2).join(".");
    const free = FREE_HOSTS.find(suffix => host.endsWith(`.${suffix}`));
    if (free) {
      return labels.slice(-(free.split(".").length + 1)).join(".");
    }
    if (SECOND_LEVEL.has(lastTwo) && labels.length >= 3) {
      return labels.slice(-3).join(".");
    }
    return lastTwo;
  }

  /**
   * Make one flag entry.
   *
   * :param code: A short stable code.
   * :param note: What it means, for the visitor.
   * :return: The flag.
   */
  static flag(code, note) {
    return { code: code, note: note };
  }

  /**
   * The words that identify an organisation inside a link, lower case with no spaces or
   * dashes, such as "larkspur" and "larkspurbank".
   *
   * :param sender: The organisation.
   * :return: The words, each at least 5 letters.
   */
  static brandWords(sender) {
    const words = [sender.name, ...(sender.aliases || [])].map(MessageAnalyzer.squash);
    return [...new Set(words)].filter(word => word.length >= 5);
  }

  /**
   * Lower case with only letters and digits, so "Larkspur-Bank" becomes "larkspurbank".
   *
   * :param text: Any text.
   * :return: The squashed text.
   */
  static squash(text) {
    return String(text || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
  }

  /**
   * Whether a registered domain's name is one or two letters away from a brand word, such
   * as "larkspvr.com" for "larkspur".
   *
   * :param registered: The registered domain.
   * :param word: A brand word.
   * :return: True for a near miss that is not the word itself.
   */
  static nearMiss(registered, word) {
    const name = MessageAnalyzer.squash(registered.split(".")[0]);
    if (name === word || name.length < 5) {
      return false;
    }
    return MessageAnalyzer.distance(name, word) <= (word.length >= 8 ? 2 : 1);
  }

  /**
   * Edit distance between two short strings.
   *
   * :param a: One string.
   * :param b: The other.
   * :return: The number of single-letter changes between them.
   */
  static distance(a, b) {
    if (Math.abs(a.length - b.length) > 2) {
      return 3;
    }
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      previous = current;
    }
    return previous[b.length];
  }

  /**
   * Find phone numbers: 7 to 15 digits, with spaces, dots, dashes or brackets between.
   *
   * :param text: The message, with email addresses taken out.
   * :param links: The links found, whose digits are not phone numbers.
   * :return: The numbers as written, each once.
   */
  static phones(text, links) {
    let rest = text;
    for (const link of links) {
      rest = rest.split(link.text).join(" ");
    }
    const found = [];
    for (const match of rest.matchAll(/(?<![\w.])(\+?\(?\d[\d\s().-]{5,18}\d)(?![\w])/g)) {
      const digits = match[1].replace(/\D/g, "");
      const looksLikeMoney = /[.,]\d{2}$/.test(match[1]) && digits.length < 9;
      const looksLikeDate = /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(match[1].trim());
      if (digits.length >= 7 && digits.length <= 15 && !looksLikeMoney && !looksLikeDate) {
        found.push(match[1].trim());
      }
    }
    return [...new Set(found)].slice(0, 10);
  }

  /**
   * Find which kinds of a table a message matches, with the words that matched.
   *
   * :param text: The message.
   * :param kinds: REQUEST_KINDS or PRESSURE_KINDS.
   * :return: One entry per matched kind: kind, label, evidence.
   */
  static matchKinds(text, kinds) {
    const results = [];
    for (const [kind, definition] of Object.entries(kinds)) {
      const match = text.match(definition.pattern);
      if (match) {
        results.push({ kind: kind, label: definition.label, evidence: match[0].trim().slice(0, 80) });
      }
    }
    return results;
  }

  /**
   * Work out which organisations the message claims to come from: by name in the text or
   * the sender, or by their name in a link.
   *
   * :param text: The message.
   * :param sender: Who it came from, as the visitor's app shows it.
   * :param links: The links found.
   * :param senders: The organisations.
   * :return: One entry per organisation: id, name, tool, page and how it matched.
   */
  static claimedSenders(text, sender, links, senders) {
    const haystack = MessageAnalyzer.squash(`${text} ${sender}`);
    const results = [];
    for (const entry of senders) {
      const matchedBy = [];
      if (MessageAnalyzer.brandWords(entry).some(word => haystack.includes(word))) {
        matchedBy.push("name");
      }
      if (links.some(link => link.brands.includes(entry.id))) {
        matchedBy.push("link");
      }
      if (matchedBy.length) {
        results.push({
          id: entry.id,
          name: entry.name,
          tool: entry.tool,
          page: entry.page,
          matchedBy: matchedBy,
        });
      }
    }
    return results;
  }

  /**
   * Say what kind of sender the visitor's app shows: a phone number, an email address or
   * a name such as "LARKSPUR".
   *
   * :param sender: The sender text.
   * :return: "phone", "email", "name" or null.
   */
  static senderKind(sender) {
    if (!sender) {
      return null;
    }
    if (/@/.test(sender)) {
      return "email";
    }
    return sender.replace(/\D/g, "").length >= 5 && !/[a-z]{3,}/i.test(sender) ? "phone" : "name";
  }

  /**
   * Decide the warning level from what was found. It is never "safe": a message with no
   * common signs can still be a scam.
   *
   * :param links: The links.
   * :param requests: The requests found.
   * :param pressure: The pressure found.
   * :return: level ("strong", "some" or "none"), label and the reasons.
   */
  static level(links, requests, pressure) {
    const reasons = [];
    const serious = ["one_time_code", "pin", "password", "card_number", "transfer_to_safe_account", "remote_access_app", "gift_cards", "crypto"];
    for (const request of requests.filter(entry => serious.includes(entry.kind))) {
      reasons.push(`It asks for ${request.label}.`);
    }
    const brandLink = links.find(link => link.flags.some(flag => flag.code === "uses_brand_name") && link.flags.length > 1);
    if (brandLink) {
      reasons.push(`The link ${brandLink.host} uses an organisation's name together with other warning signs.`);
    }
    if (links.some(link => link.flags.some(flag => ["hidden_target", "lookalike_letters", "misspelt_name"].includes(flag.code)))) {
      reasons.push("A link disguises where it goes.");
    }
    const paysByLink = requests.some(entry => entry.kind === "pay_fee_by_link") && links.length > 0;
    if (paysByLink) {
      reasons.push("It asks you to pay through a link.");
    }
    const strong = reasons.length > 0;
    for (const link of links) {
      for (const flag of link.flags) {
        reasons.push(`${link.host}: ${flag.note}`);
      }
    }
    for (const request of requests.filter(entry => !strong || !serious.includes(entry.kind))) {
      if (!(paysByLink && request.kind === "pay_fee_by_link")) {
        reasons.push(`It asks for ${request.label}.`);
      }
    }
    for (const entry of pressure) {
      reasons.push(`It ${entry.label}.`);
    }
    if (strong) {
      return { level: "strong", label: "Strong warning signs", reasons: reasons };
    }
    if (reasons.length) {
      return { level: "some", label: "Some warning signs", reasons: reasons };
    }
    return {
      level: "none",
      label: "No common warning signs found",
      reasons: ["None of the common signs were found. That does not make it genuine."],
    };
  }

  /**
   * What to do now, in plain words.
   *
   * :param level: The warning level.
   * :param claimed: The organisations it claims to be from.
   * :return: The advice lines.
   */
  static advice(level, claimed) {
    const lines = [];
    if (level !== "none") {
      lines.push("Do not tap the links, reply, or call numbers from the message.");
    }
    if (claimed.length) {
      const names = claimed.map(entry => entry.name).join(" and ");
      lines.push(`${names} publishes its official channels: ask it whether this is really from them.`);
      lines.push(`To contact ${names}, use the website, app or number you already know, not the ones in the message.`);
    } else {
      lines.push("Contact the organisation through the website, app or number you already know, not the ones in the message.");
    }
    lines.push("Never share one-time codes, PINs or passwords, whoever asks.");
    return lines;
  }

  /**
   * Write the question for one organisation: whether each link, number and sender in the
   * message is theirs, and whether they ever ask for what the message asks. It holds no
   * personal details, and is cut to fit the consent card.
   *
   * :param claimed: The organisation.
   * :param links: The links.
   * :param phones: The phone numbers.
   * :param emails: The email addresses.
   * :param sender: The sender as the visitor's app shows it.
   * :param requests: The requests found.
   * :return: The question.
   */
  static question(claimed, links, phones, emails, sender, requests) {
    const items = [];
    for (const link of links) {
      items.push(link.host);
    }
    for (const email of emails) {
      items.push(email.split("@")[1]);
    }
    if (sender && MessageAnalyzer.senderKind(sender) !== "email") {
      items.push(sender);
    }
    for (const phone of phones) {
      items.push(phone);
    }
    const unique = [...new Set(items)];
    const asks = requests.map(entry => REQUEST_KINDS[entry.kind]?.short || entry.label);
    const write = (contacts, wanted) => {
      const parts = [];
      if (contacts.length) {
        parts.push(`Are these yours: ${contacts.join(", ")}?`);
      }
      if (wanted.length) {
        parts.push(`Do you ask for ${wanted.join(", ")} by message?`);
      }
      return parts.join(" ") || "How do you contact customers, and what do you never ask for?";
    };
    let contacts = unique.slice(0, 4);
    let wanted = asks.slice(0, 4);
    let question = write(contacts, wanted);
    while (question.length > MessageAnalyzer.MAX_QUESTION && contacts.length > 1) {
      contacts = contacts.slice(0, -1);
      question = write(contacts, wanted);
    }
    while (question.length > MessageAnalyzer.MAX_QUESTION && wanted.length > 1) {
      wanted = wanted.slice(0, -1);
      question = write(contacts, wanted);
    }
    if (question.length > MessageAnalyzer.MAX_QUESTION) {
      question = `${question.slice(0, MessageAnalyzer.MAX_QUESTION - 1)}…`;
    }
    return question;
  }
}
