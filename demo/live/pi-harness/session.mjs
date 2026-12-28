import path from 'node:path';
import {pathToFileURL} from 'node:url';

export const sdk = process.env.WA_PI_INSTALL
  ? await import(pathToFileURL(path.resolve(process.env.WA_PI_INSTALL, 'node_modules/@earendil-works/pi-coding-agent/dist/index.js')).href)
  : await import('@earendil-works/pi-coding-agent');

export async function personalSession(system, runtime, model) {
  // Pi reports its working directory to the model. Evidence sessions have no project workspace.
  const settings = sdk.SettingsManager.inMemory({compaction: {enabled: false}, retry: {enabled: false}});
  const cwd = path.parse(process.cwd()).root;
  const resourceLoader = new sdk.DefaultResourceLoader({
    cwd, agentDir: sdk.getAgentDir(), settingsManager: settings, noExtensions: true, noSkills: true, noPromptTemplates: true,
    noContextFiles: true, noThemes: true, systemPromptOverride: () => system, appendSystemPromptOverride: () => []
  });
  await resourceLoader.reload();
  return sdk.createAgentSession({
    cwd, model, thinkingLevel: 'off', modelRuntime: runtime, resourceLoader, settingsManager: settings,
    noTools: 'all', sessionManager: sdk.SessionManager.inMemory(cwd)
  });
}

