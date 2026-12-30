import { browser } from "@wdio/globals";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export interface Vault {
  /** The content of each file, by its name. */
  files: Readonly<Record<string, string>>;
  withTaskNotes?: boolean;
}

/** The content of a note that holds only these properties. */
export const note = (...properties: string[]): string => ["---", ...properties, "---", ""].join("\n");

/** Obsidian runs on a copy, so the vault made here is only its source. */
export async function launchVault({ files, withTaskNotes = false }: Vault): Promise<void> {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), "og-vault-"));
  try {
    for (const [name, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(vault, name), content, "utf8");
    }
    const plugins = withTaskNotes ? ["tasknotes-gantt", "tasknotes"] : ["tasknotes-gantt"];
    await browser.reloadObsidian({ vault, plugins });
  } finally {
    fs.rmSync(vault, { recursive: true, force: true });
  }
  await enableBases();
}

export async function openInNewTab(fileName: string): Promise<void> {
  await browser.executeObsidian(async ({ app }, name) => {
    const file = app.vault.getFileByPath(name);
    if (!file) throw new Error(`the vault has no ${name}`);
    await app.workspace.getLeaf(true).openFile(file);
  }, fileName);
}

async function enableBases(): Promise<void> {
  await browser.executeObsidian(async ({ app }) => {
    const plugins = (app as unknown as {
      internalPlugins?: {
        getPluginById?: (id: string) => { enabled?: boolean } | undefined;
        enablePluginAndSave?: (id: string) => Promise<void>;
      };
    }).internalPlugins;
    const bases = plugins?.getPluginById?.("bases");
    if (bases && !bases.enabled) await plugins?.enablePluginAndSave?.("bases");
  });
}
