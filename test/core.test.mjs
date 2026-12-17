// Tests the pure code both kinds of site share: the checker's message analyzer and an
// organisation's official channels. Run: node --test "test/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { MessageAnalyzer, REQUEST_KINDS } from "../checker/js/analyzer.js";
import { OfficialChannels, REQUEST_LABELS } from "../org-kit/js/channels.js";

const SENDERS = [
  { id: "larkspur", name: "Larkspur Bank", aliases: ["Larkspur"], tool: "larkspur_bank", page: "https://larkspur.test/" },
  { id: "swiftpost", name: "Swiftpost Parcels", aliases: ["Swiftpost", "Swift Post"], tool: "swiftpost_parcels", page: "https://swiftpost.test/" },
];

const larkspur = new OfficialChannels(JSON.parse(await readFile(new URL("../orgs/larkspur/official-channels.json", import.meta.url), "utf8")));
const swiftpost = new OfficialChannels(JSON.parse(await readFile(new URL("../orgs/swiftpost/official-channels.json", import.meta.url), "utf8")));

const analyze = (text, sender = "") => MessageAnalyzer.analyze(text, { sender: sender, senders: SENDERS });
const codes = link => link.flags.map(flag => flag.code);
const kinds = list => list.map(entry => entry.kind);

test("a classic bank smish: lookalike link, code request, urgency and threat", () => {
  const result = analyze("LARKSPUR: Your account has been locked. Verify your identity at https://larkspur-secure.co/login within 24 hours or it will be closed. Then reply with the 6-digit code we sent.", "+1 555 0199");
  assert.equal(result.level, "strong");
  assert.equal(result.links.length, 1);
  assert.equal(result.links[0].host, "larkspur-secure.co");
  assert.ok(codes(result.links[0]).includes("uses_brand_name"));
  assert.deepEqual(result.links[0].brands, ["larkspur"]);
  assert.ok(kinds(result.requests).includes("one_time_code"));
  assert.ok(kinds(result.requests).includes("update_details_by_link"));
  assert.ok(kinds(result.pressure).includes("urgency"));
  assert.ok(kinds(result.pressure).includes("threat"));
  assert.deepEqual(result.claimedSenders.map(entry => entry.id), ["larkspur"]);
  assert.equal(result.senderKind, "phone");
  const question = result.claimedSenders[0].question;
  assert.ok(question.length <= MessageAnalyzer.MAX_QUESTION, question);
  assert.match(question, /larkspur-secure\.co/);
  assert.match(question, /\+1 555 0199/);
  assert.match(question, /codes/);
});

test("a parcel fee scam in Spanish with a shortener", () => {
  const result = analyze("Swiftpost: tu paquete está retenido. Pagá la tasa de reenvío de $1,99 hoy en bit.ly/sw1ftp0st para evitar que sea devuelto al remitente.");
  assert.equal(result.level, "strong");
  assert.deepEqual(result.links.map(link => link.host), ["bit.ly"]);
  assert.ok(codes(result.links[0]).includes("shortener"));
  assert.ok(kinds(result.requests).includes("pay_fee_by_link"));
  assert.ok(kinds(result.pressure).includes("delivery_problem"));
  assert.ok(kinds(result.pressure).includes("threat"));
  assert.deepEqual(result.claimedSenders.map(entry => entry.id), ["swiftpost"]);
  assert.deepEqual(result.phones, [], "a price is not a phone number");
});

test("a misspelt domain counts as using the brand name", () => {
  const result = analyze("Your parcel is on hold: swiftp0st-delivery.top/track");
  assert.equal(result.links[0].registeredDomain, "swiftp0st-delivery.top");
  assert.ok(codes(result.links[0]).includes("risky_ending"));
  const near = analyze("Track it at swlftpost.com");
  assert.deepEqual(near.links[0].brands, ["swiftpost"], "one letter away");
  assert.ok(codes(near.links[0]).includes("misspelt_name"));
  assert.equal(near.level, "strong");
  const named = analyze("Statement ready at larkspurbank.example");
  assert.equal(named.level, "some", "a brand in a link is a reason to ask, not a verdict");
  assert.ok(!codes(named.links[0]).includes("misspelt_name"));
});

test("links are found with or without a scheme, and decimals, dates and emails are not links", () => {
  const result = analyze("Pay 1.99 by 12.05.2026, e.g. at www.pay-now.example/x or http://203.0.113.9/pay. Mail help@larkspurbank.example.");
  assert.deepEqual(result.links.map(link => link.host), ["www.pay-now.example", "203.0.113.9"]);
  assert.ok(codes(result.links[1]).includes("ip_address"));
  assert.ok(codes(result.links[1]).includes("not_encrypted"));
  assert.deepEqual(result.emails, ["help@larkspurbank.example"]);
  assert.deepEqual(result.phones, []);
});

test("a link that hides its real address behind @ is caught", () => {
  const result = analyze("Log in: https://larkspurbank.example@evil-login.click/session");
  assert.equal(result.links[0].host, "evil-login.click");
  assert.ok(codes(result.links[0]).includes("hidden_target"));
  assert.equal(result.level, "strong");
});

test("free hosts and look-alike letters are flagged", () => {
  const result = analyze("See larkspur-help.vercel.app and xn--lrkspur-cxa.com now");
  assert.equal(result.links[0].registeredDomain, "larkspur-help.vercel.app");
  assert.ok(codes(result.links[0]).includes("free_hosting"));
  assert.ok(codes(result.links[1]).includes("lookalike_letters"));
});

test("a plain message gets no warning level but is never called safe", () => {
  const result = analyze("Hi, it's Ana from book club. See you on Thursday at 7!");
  assert.equal(result.level, "none");
  assert.doesNotMatch(JSON.stringify(result), /\bsafe\b(?! account)/i);
  assert.equal(result.claimedSenders.length, 0);
  assert.match(result.reasons[0], /does not make it genuine/);
});

test("an empty message is reported as empty", () => {
  assert.equal(analyze("   ").empty, true);
});

test("phone numbers in several formats are found once each", () => {
  const result = analyze("Call +1 (555) 0199 or 555-0199 or llamá al 011 4321-5678.");
  assert.ok(result.phones.includes("+1 (555) 0199"));
  assert.ok(result.phones.includes("011 4321-5678"));
  assert.ok(kinds(result.requests).includes("call_back_number"));
});

test("the question never exceeds the consent card and keeps the requests", () => {
  const many = "Larkspur alert: visit a.example b.example c.example d.example e.example f.example, call +1 555 0101 or +1 555 0102, and send your PIN, password, card number and the one-time code.";
  const question = analyze(many, "+1 555 0199").claimedSenders[0].question;
  assert.ok(question.length <= MessageAnalyzer.MAX_QUESTION, question);
  assert.match(question, /PIN|password|card/);
});

test("the request kinds are the same on both sides", () => {
  assert.deepEqual(Object.keys(REQUEST_KINDS).sort(), Object.keys(REQUEST_LABELS).sort());
  for (const kind of Object.keys(REQUEST_KINDS)) {
    assert.equal(REQUEST_KINDS[kind].label, REQUEST_LABELS[kind], kind);
  }
});

test("an organisation recognises its own links, numbers, senders and emails", () => {
  const result = larkspur.check({
    links: ["https://larkspurbank.example/login", "online.larkspurbank.example", "lspr.example/abc"],
    phones: ["+1 555 0143", "(555) 0142", "15550142"],
    senders: ["Larkspur", "52775"],
    emails: ["statements@larkspurbank.example", "x@alerts.larkspurbank.example"],
  });
  assert.ok(result.contacts.every(entry => entry.official), JSON.stringify(result.contacts.filter(entry => !entry.official)));
  assert.match(result.contacts.find(entry => entry.value === "+1 555 0143").note, /may contact you/);
  assert.match(result.contacts.find(entry => entry.value === "(555) 0142").note, /do not call or text/);
});

test("an organisation rejects lookalikes and says when they use its name", () => {
  const result = larkspur.check({
    links: ["https://larkspur-secure.co/login", "larkspurbank.example.evil.co", "https://larkspurbank.example@evil.co/x", "notlarkspurbank.example"],
    phones: ["+1 555 0199"],
    senders: ["LARKSP0R", "+1 555 0199"],
    emails: ["support@larkspur-bank.co"],
  });
  assert.ok(result.contacts.every(entry => !entry.official), JSON.stringify(result.contacts.filter(entry => entry.official)));
  assert.match(result.contacts[0].note, /uses our name, but it is not one of our websites/);
  assert.match(result.contacts[2].note, /evil\.co/);
});

test("policies answer what the message asks for, including narrow exceptions", () => {
  const bank = larkspur.check({ requests: ["one_time_code", "personal_id"] });
  assert.equal(bank.requests[0].weAsk, "never");
  assert.equal(bank.requests[1].weAsk, "only_if");
  const parcels = swiftpost.check({ requests: ["pay_fee_by_link", "one_time_code"] });
  assert.equal(parcels.requests[0].weAsk, "only_if");
  assert.match(parcels.requests[0].policy, /never charge a redelivery/);
  assert.match(parcels.requests[1].policy, /only to the driver at your door/);
  assert.match(bank.howToReachUs[0], /^Website: https:\/\/larkspurbank\.example/);
});

test("the official-channels format is checked when it loads", () => {
  assert.throws(() => new OfficialChannels({ format: "x" }), /format/);
  assert.throws(() => new OfficialChannels({ format: OfficialChannels.FORMAT, organisation: { name: "A" }, domains: [], phone_numbers: [], sms_senders: [], email_domains: [], requests: [] }), /at least one domain/);
  assert.throws(() => new OfficialChannels({ format: OfficialChannels.FORMAT, organisation: { name: "A" }, domains: [{ domain: "a.example" }], phone_numbers: [], sms_senders: [], email_domains: [], requests: [{ kind: "teleport", we_ask: "never" }] }), /unknown request kind/);
});

test("the checker's analysis and the organisation's check agree on the bank smish", () => {
  const result = analyze("LARKSPUR: verify at https://larkspur-secure.co/login and reply with the code.", "LARKSPUR");
  const answer = larkspur.check({
    links: result.links.map(link => link.text),
    senders: [result.sender],
    requests: result.requests.map(entry => entry.kind),
  });
  assert.equal(answer.contacts.find(entry => entry.kind === "link").official, false);
  assert.equal(answer.contacts.find(entry => entry.kind === "sender").official, true, "a sender name can be faked, which the note says");
  assert.match(answer.contacts.find(entry => entry.kind === "sender").note, /can fake a sender name/);
  assert.equal(answer.requests.find(entry => entry.kind === "one_time_code").weAsk, "never");
});

test("a deadline of today counts as rushing, in English and Spanish", () => {
  const spanish = MessageAnalyzer.analyze("Pagá la tasa de reenvío de $1,99 hoy en swiftpost-redelivery.top/pago", { senders: [] });
  assert.ok(spanish.pressure.some(entry => entry.kind === "urgency"));
  const english = MessageAnalyzer.analyze("Please verify your account today at example.top", { senders: [] });
  assert.ok(english.pressure.some(entry => entry.kind === "urgency"));
  const calm = MessageAnalyzer.analyze("Your statement for today is ready in the app.", { senders: [] });
  assert.ok(!calm.pressure.some(entry => entry.kind === "urgency"));
});
