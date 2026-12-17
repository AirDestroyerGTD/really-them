# Really Them?

**A message says it's from your bank. Ask your bank.**

**Live:** https://airdestroyergtd.github.io/really-them/ · demo organisations:
[Larkspur Bank](https://rawcdn.githack.com/AirDestroyerGTD/really-them-orgs/v1/larkspur/) and
[Swiftpost Parcels](https://rawcdn.githack.com/AirDestroyerGTD/really-them-orgs/v1/swiftpost/)
(served from [really-them-orgs](https://github.com/AirDestroyerGTD/really-them-orgs) at tag `v1`
through githack, a different origin from the checker; githack shows a one-time "Open the page"
notice before a page you open directly, but not inside the frames the partner calls use).

Really Them? is an open agentic website for the most common scam on the web: a text, email or
chat message that pretends to come from a bank, a parcel company or a government office.

1. You paste the message. The page checks it **in your browser**, with no AI and no key:
   where every link really goes (hidden targets after `@`, look-alike letters, misspelt brand
   names, shorteners, IP addresses, risky endings), what it asks you for (codes, PINs, card
   numbers, "safe account" transfers, gift cards, crypto, remote-access apps…) and how it
   pressures you (urgency, threats, prizes, secrecy). In English and Spanish.
2. If the message claims to be from an organisation that publishes its official channels,
   the assistant asks **that organisation's own agentic website**, after you agree on a
   consent card: *"Are these yours: larkspur-secure.co, +1 555 0199? Do you ask for one-time
   codes by message?"* The organisation's agent answers only from its published list.
3. If you already tapped, typed, paid or replied, it tells you the first steps.

There is no central blocklist, and the organisation never sees your message: only a question
of at most 140 characters about the links, numbers and senders in it.

It never says a message is "safe". Only the organisation can say what is theirs, and you can
always contact them yourself.

## The format: `official-channels/1`

The reusable piece is one JSON file that any organisation can publish next to its agent:

```json
{
  "format": "official-channels/1",
  "organisation": { "name": "Larkspur Bank", "aliases": ["Larkspur"], "kind": "bank", "about": "…" },
  "updated": "2026-12-15",
  "domains": [{ "domain": "larkspurbank.example", "use": "Our website and online banking." }],
  "phone_numbers": [{ "number": "+1 555 0143", "use": "Fraud team.", "contacts_you": true }],
  "sms_senders": [{ "id": "LARKSPUR", "use": "Alerts and one-time codes." }],
  "email_domains": [{ "domain": "alerts.larkspurbank.example", "use": "Account alerts." }],
  "requests": [
    { "kind": "one_time_code", "we_ask": "never", "policy": "We never ask you to read out or forward a code." },
    { "kind": "personal_id", "we_ask": "only_if", "policy": "Only when you call us." }
  ],
  "report": { "how": "Forward it to … or call +1 555 0143." }
}
```

`requests[].kind` is one of twelve kinds the checker recognises (see
[`org-kit/js/channels.js`](org-kit/js/channels.js)). `we_ask` is `never` or `only_if`.

## The org kit

[`org-kit/`](org-kit/) turns that file into a complete open agentic website:

- a page listing the channels, what the organisation asks for and never asks for, and a
  "check a contact" form;
- a one-agent network, `<org>_assistant`, grounded in two read-only actions,
  `get_official_channels` and `check_contact`;
- an action bridge that shares both reads with **every** site (`callerOrigins: ["*"]`),
  because they only return facts the organisation already publishes.

To add an organisation, add `orgs/<id>/official-channels.json` and `orgs/<id>/site.json`, give
it a host in `sites.config.json`, and run the build. The checker's directory, consent labels,
partner tools and instructions are generated from the same files.

## How it fits the Open Agentic Web

| Spec piece | Here |
|---|---|
| Agent network (HOCON) | `checker/network.hocon`: `really_them_assistant` + `safety_guide`; `org-kit/network.hocon` per organisation |
| Site actions | `check_message` (read), `show_check` (write), `get_safety_guide` (read); orgs: `get_official_channels`, `check_contact` |
| Cross-site calls | The checker calls each organisation's network URL, with `allowed_peers`, `link_labels` and a consent card |
| Shared actions | Every site's bridge shares its reads with `"*"`, so a mail or chat client could ask too |
| Inference | Bring your own key, in the visitor's browser (Otari by default) |
| No irreversible actions | Nothing here sends, buys, reports or deletes anything |

## Build and run

Requires Node 20+ and a checkout of
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) next to this
folder (`sites.config.json` → `skill`), for its runtime and build script.

```
node --test "test/*.test.mjs"
node tools/build.mjs local
node ../agentic-web-ref/skills/agentify-website/scripts/serve_site.mjs dist/local/checker --port 8080
node ../agentic-web-ref/skills/agentify-website/scripts/serve_site.mjs dist/local/orgs/larkspur --port 8081 --open-as localhost
node ../agentic-web-ref/skills/agentify-website/scripts/serve_site.mjs dist/local/orgs/swiftpost --port 8083 --host ::1
```

Then open http://127.0.0.1:8080/. Three different origins, like three different websites.

All three sites pass the Stage 1 conformance check (`node conformance/check_site.mjs <url>`,
with `--local-site` for local addresses). The published checker passes it at its public address.
The build warns that `partner_rules` differs from the template on purpose: the template forbids
phone numbers in a partner request, but here the request must carry the numbers from the scam
message (never the visitor's own).

## Privacy

- The message check runs in the browser and sends nothing.
- The assistant sends the conversation to the AI provider the visitor picks, with their key.
- A partner organisation receives only a ≤140-character question that the visitor approves.
- Nothing is stored on any server. There is no server.

## Licence

MIT. Larkspur Bank and Swiftpost Parcels are fictional, on `.example` domains and
`555` numbers.
