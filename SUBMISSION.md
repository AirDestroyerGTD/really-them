# Open Agentic Web Challenge: submission draft

Deadline: **11 January 2027, 8:00 am PST** (13:00 GMT-3). https://cognizant-agenticweb.devpost.com/

## Fields

- **Project name:** Really Them?
- **Tagline (≤200 chars):** A message says it's from your bank. Ask your bank. An agentic site that checks suspicious messages in your browser and asks the claimed sender's own site whether it's really them.
- **Site URL:** https://airdestroyergtd.github.io/really-them/
- **Network JSON:** https://airdestroyergtd.github.io/really-them/really_them.network.json
- **Manifest:** https://airdestroyergtd.github.io/really-them/agent-manifest.json
- **Partner sites:** Larkspur Bank https://rawcdn.githack.com/AirDestroyerGTD/really-them-orgs/v1/larkspur/ and Swiftpost Parcels https://rawcdn.githack.com/AirDestroyerGTD/really-them-orgs/v1/swiftpost/ (fictional)
- **Stage 1 check:** the published checker passes `conformance/check_site.mjs` (run 2026-12-17)
- **Code:** https://github.com/AirDestroyerGTD/really-them
- **Built with:** JavaScript, HTML, CSS, Neuro SAN HOCON, nsdeploy browser runtime, Otari, GitHub Pages

## Description

### Inspiration
Phishing texts and emails ("your account is locked", "your parcel is held, pay 1.99") are the
most common way people lose money online. Checking them means knowing what the real
organisation uses and what it never asks for, and that knowledge lives on the organisation's
own website, where nobody reads it. The open agentic web lets one site's agent ask another
site's agent. So a checker can ask the bank itself.

### What it does
Paste a message. The page shows, in your browser and with no AI, where each link really goes,
what the message asks for and how it pressures you, in English or Spanish. If the message
claims to be from an organisation that publishes its official channels, the assistant asks
that organisation's own agent, after you approve a consent card, whether the links, numbers
and sender are theirs and whether they ever ask for what the message asks. The organisation
answers only from its published `official-channels.json`. If you already tapped, typed or paid,
it gives the first steps.

### How we built it
- A deterministic analyzer (`checker/js/analyzer.js`): link parsing with userinfo, IPs,
  look-alike letters, edit-distance brand misspellings, shorteners and risky endings; twelve
  request kinds and five pressure kinds in two languages; a ≤140-character question per
  organisation.
- The `official-channels/1` format and an org kit that turns one JSON file into a full agentic
  site: page, one-agent network, two grounded read actions and a bridge shared with every
  origin.
- The checker's network: a front agent with page actions and partner tools, and a
  `safety_guide` sub-agent grounded in the page's guide.
- One build script generates all three sites for local or production hosts and builds each
  network with the official `build_network.mjs`.

### Challenges
Partner tool names come from the network URL's path; organisations on different origins need
labelled consent; the partner must never see the message itself. We generate the directory,
labels and instructions from the organisations' own files so they cannot drift.

### Accomplishments
Three separate origins that pass the conformance checker. No central database: each
organisation stays the authority on itself. The checker never calls a message "safe".

### What we learned
Grounding is easiest when the fact owner publishes the facts. The agent becomes a messenger,
not an oracle.

### What's next
Real organisations publishing `official-channels.json`; a browser or mail-client agent
calling the shared `check_message` before a link opens; more languages.

## Video script (under 2 minutes, in your own voice: the rules forbid AI-generated voice)

1. (0:00–0:15) "This text says it's from my bank. Is it? Really Them? lets you ask the bank."
2. (0:15–0:40) Click "Try a bank example". Show the report: the hidden link, the code request,
   the 24-hour threat.
3. (0:40–1:15) In the assistant, paste the message. The consent card appears: "Ask Larkspur
   Bank". Approve. Larkspur's agent replies: that link is not ours, we never ask for codes,
   call +1 555 0143.
4. (1:15–1:35) Open Larkspur's own site: the same list, the `official-channels.json` file.
5. (1:35–1:55) "Any organisation can publish one file and join. No central registry, and they
   never see your message."

## Screenshots to take
1. The report for the bank example.
2. The consent card.
3. The assistant's answer with Larkspur's reply.
4. Larkspur's page.
5. The Spanish parcel example.
