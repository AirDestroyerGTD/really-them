// Builds the three sites for one set of hosts.
//
//   node tools/build.mjs local     # http://127.0.0.1:8080 (checker), localhost:8081, [::1]:8083
//   node tools/build.mjs prod      # the hosts in sites.config.json
//
// For each organisation in orgs/<id>/ it copies org-kit/, fills in the organisation's
// values, writes js/channels-data.js from its official-channels.json, and builds its
// network. For the checker it writes js/senders.js and the partner lines from those
// organisations' hosts. Every site gets the agentify-website skill's runtime, unchanged,
// and is built and checked with the skill's build_network.mjs.
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Builds the sites for one environment.
 */
class SiteBuilder {
  /**
   * :param env: The environment name in sites.config.json.
   * :param config: The parsed sites.config.json.
   */
  constructor(env, config) {
    this.env = env;
    this.config = config;
    this.hosts = config.envs[env];
    if (!this.hosts) {
      throw new Error(`No environment "${env}" in sites.config.json.`);
    }
    this.skill = path.resolve(ROOT, config.skill);
    this.out = path.join(ROOT, "dist", env);
  }

  /**
   * The tool name the runtime gives a partner network URL: its path, made safe.
   * Same rule as runtime/runner.js safeName(parseExternalAgent(url).agentName).
   *
   * :param url: The partner network URL.
   * :return: The tool name.
   */
  static toolName(url) {
    const name = new URL(url).pathname.replace(/^\//, "");
    return name.replace(/[^A-Za-z0-9_]/g, "_").replace(/^_+/, "").slice(0, 60) || "tool";
  }

  /**
   * Replace every {{KEY}} in text.
   *
   * :param text: The text.
   * :param values: The values by key.
   * :return: The filled text.
   * :raises Error: When a {{KEY}} has no value.
   */
  static fill(text, values) {
    return text.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => {
      if (!Object.hasOwn(values, key)) {
        throw new Error(`No value for ${match}.`);
      }
      return values[key];
    });
  }

  /**
   * Copy a folder, then fill {{KEY}} values in its text files.
   *
   * :param from: The source folder.
   * :param to: The output folder.
   * :param values: The values by key.
   */
  static async copyFilled(from, to, values) {
    await cp(from, to, { recursive: true });
    for (const file of await SiteBuilder.files(to)) {
      if (/\.(html|js|json|hocon|css|md)$/.test(file)) {
        const text = await readFile(file, "utf8");
        if (text.includes("{{")) {
          await writeFile(file, SiteBuilder.fill(text, values));
        }
      }
    }
  }

  /**
   * Every file under a folder.
   *
   * :param dir: The folder.
   * :return: The file paths.
   */
  static async files(dir) {
    const result = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        result.push(...await SiteBuilder.files(full));
      } else {
        result.push(full);
      }
    }
    return result;
  }

  /**
   * Read the organisations: their site settings and official channels.
   *
   * :return: One entry per organisation, in folder order.
   */
  async organisations() {
    const ids = (await readdir(path.join(ROOT, "orgs"), { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
    const result = [];
    for (const id of ids) {
      const site = JSON.parse(await readFile(path.join(ROOT, "orgs", id, "site.json"), "utf8"));
      const channels = JSON.parse(await readFile(path.join(ROOT, "orgs", id, "official-channels.json"), "utf8"));
      const base = this.hosts.orgs[id];
      if (!base) {
        throw new Error(`sites.config.json has no host for ${id} in ${this.env}.`);
      }
      const network = new URL(site.network, base).href;
      result.push({ id, site, channels, base, network, tool: SiteBuilder.toolName(network) });
    }
    return result;
  }

  /**
   * Copy the shared files and the skill's runtime into a site.
   *
   * :param dir: The site's output folder.
   */
  async addShared(dir) {
    await cp(path.join(ROOT, "shared"), dir, { recursive: true });
    await cp(path.join(this.skill, "runtime"), path.join(dir, "runtime"), { recursive: true });
    // GitHub Pages runs Jekyll unless told not to, and Jekyll drops .well-known/.
    await writeFile(path.join(dir, ".nojekyll"), "");
  }

  /**
   * Run the skill's build on a site's network.
   *
   * :param dir: The site's output folder.
   * :param network: The network name.
   */
  build(dir, network) {
    const script = path.join(this.skill, "scripts", "build_network.mjs");
    const output = execFileSync(process.execPath, [script, path.join(dir, `${network}.hocon`), "--manifest", path.join(dir, "agent-manifest.json")], { encoding: "utf8" });
    const notes = output.split("\n").filter(line => /warn|error/i.test(line));
    console.log(`  built ${network}${notes.length ? `\n    ${notes.join("\n    ")}` : ""}`);
  }

  /**
   * Copy the sample queries from the network into the manifest, which must match.
   *
   * :param dir: The site's output folder.
   * :param hocon: The filled network text.
   */
  static async syncSampleQueries(dir, hocon) {
    const block = hocon.match(/"sample_queries":\s*\[([\s\S]*?)\]/);
    const queries = JSON.parse(`[${block[1]}]`);
    const file = path.join(dir, "agent-manifest.json");
    const manifest = JSON.parse(await readFile(file, "utf8"));
    manifest.networks[0].sample_queries = queries;
    await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
  }

  /**
   * Build one organisation's site.
   *
   * :param org: The organisation from organisations().
   */
  async buildOrganisation(org) {
    const dir = path.join(this.out, "orgs", org.id);
    const name = org.channels.organisation.name;
    const values = {
      ORG_NAME: name,
      ORG_KIND: org.site.kind[0].toUpperCase() + org.site.kind.slice(1),
      ORG_ABOUT: org.channels.organisation.about,
      NETWORK: org.site.network,
      FRONT: org.site.front,
      THEME: org.site.theme,
      CHECKER_URL: this.hosts.checker,
      SOURCE_URL: this.config.source,
      SAMPLE_FAKE_LINK: org.site.sample.fakeLink,
      SAMPLE_SENDER: org.site.sample.sender,
      SAMPLE_ASK: org.site.sample.ask,
    };
    await this.addShared(dir);
    await SiteBuilder.copyFilled(path.join(ROOT, "org-kit"), dir, values);
    // The ORG_KIND value starts a sentence on the page but not in the instructions.
    const hoconSource = await readFile(path.join(dir, "network.hocon"), "utf8");
    const hocon = hoconSource.replace(`a ${values.ORG_KIND}.`, `a ${org.site.kind}.`);
    await writeFile(path.join(dir, `${org.site.network}.hocon`), hocon);
    await rm(path.join(dir, "network.hocon"));
    await cp(path.join(ROOT, "orgs", org.id, "official-channels.json"), path.join(dir, "official-channels.json"));
    await writeFile(path.join(dir, "js", "channels-data.js"), `// Written by tools/build.mjs from official-channels.json. Do not edit.\nexport const CHANNELS = ${JSON.stringify(org.channels, null, 2)};\n`);
    await SiteBuilder.syncSampleQueries(dir, hocon);
    await SiteBuilder.themeStyles(dir, org.site.theme);
    this.build(dir, org.site.network);
  }

  /**
   * Set the site's brand colour in its stylesheet.
   *
   * :param dir: The site's output folder.
   * :param theme: The colour.
   */
  static async themeStyles(dir, theme) {
    const css = await readFile(path.join(dir, "styles.css"), "utf8");
    const assistant = await readFile(path.join(dir, "assistant.css"), "utf8");
    await writeFile(path.join(dir, "styles.css"), `${css.replace("--brand: #1d4e6f;", `--brand: ${theme};`)}\n/* The assistant's styles, from the agentify-website skill's templates/assistant.css. */\n${assistant}`);
    await rm(path.join(dir, "assistant.css"));
    const icon = await readFile(path.join(dir, "favicon.svg"), "utf8");
    await writeFile(path.join(dir, "favicon.svg"), icon.replaceAll("#1d4e6f", theme));
  }

  /**
   * Build the checker, which asks the organisations.
   *
   * :param orgs: The organisations.
   */
  async buildChecker(orgs) {
    const dir = path.join(this.out, "checker");
    await this.addShared(dir);
    const values = {
      SOURCE_URL: this.config.source,
      LINK_LABELS: orgs.map(org => `        ${JSON.stringify(org.network)}: ${JSON.stringify(org.channels.organisation.name)}`).join(",\n"),
      PARTNER_TOOLS: orgs.map(org => `                ${JSON.stringify(org.network)}`).join(",\n"),
      HOW_TO_ASK: orgs.map(org => `- If the check says the message claims to be from ${org.channels.organisation.name}, ask ${org.tool} its question from the check.`).join("\n"),
    };
    await SiteBuilder.copyFilled(path.join(ROOT, "checker"), dir, values);
    await cp(path.join(ROOT, "org-kit", "assistant.css"), path.join(dir, "assistant.css"));
    const hocon = await readFile(path.join(dir, "network.hocon"), "utf8");
    await writeFile(path.join(dir, "really_them.hocon"), hocon);
    await rm(path.join(dir, "network.hocon"));
    const senders = orgs.map(org => ({
      id: org.id,
      name: org.channels.organisation.name,
      aliases: org.channels.organisation.aliases || [],
      kind: org.site.kind,
      page: org.base,
      network: org.network,
      tool: org.tool,
    }));
    await writeFile(path.join(dir, "js", "senders.js"), `// Written by tools/build.mjs: the organisations that publish their official channels,\n// with the network URL and partner tool name the assistant uses to ask each one.\nexport const SENDERS = ${JSON.stringify(senders, null, 2)};\n`);
    const manifestFile = path.join(dir, "agent-manifest.json");
    const manifest = JSON.parse(await readFile(manifestFile, "utf8"));
    manifest.allowed_peers = [...new Set(orgs.map(org => new URL(org.network).origin))];
    await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    await SiteBuilder.syncSampleQueries(dir, hocon);
    await SiteBuilder.themeStyles(dir, "#1d4e6f");
    this.build(dir, "really_them");
  }

  /**
   * Build every site.
   */
  async run() {
    await rm(this.out, { recursive: true, force: true });
    const orgs = await this.organisations();
    console.log(`Building ${this.env} into ${path.relative(ROOT, this.out)}`);
    for (const org of orgs) {
      await this.buildOrganisation(org);
    }
    await this.buildChecker(orgs);
    for (const org of orgs) {
      console.log(`  ${org.channels.organisation.name}: ${org.network} (tool ${org.tool})`);
    }
    console.log(`  Really Them?: ${new URL("really_them", this.hosts.checker).href}`);
  }
}

const env = process.argv[2] || "local";
const config = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8"));
await new SiteBuilder(env, config).run();
