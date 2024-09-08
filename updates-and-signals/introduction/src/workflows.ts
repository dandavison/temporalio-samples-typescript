import * as wf from '@temporalio/workflow';

export enum Language {
  CHINESE = 'CHINESE',
  ENGLISH = 'ENGLISH',
  FRENCH = 'FRENCH',
  SPANISH = 'SPANISH',
  PORTUGUESE = 'PORTUGUESE',
  ARABIC = 'ARABIC',
  HINDI = 'HINDI',
}

interface GetLanguagesInput {
  includeUnsupported: boolean;
}

interface ApproveInput {
  name: string;
}

export const getLanguages = wf.defineQuery<string[], [GetLanguagesInput]>('getLanguages');
export const approve = wf.defineSignal<[ApproveInput]>('approve');
export const setLanguage = wf.defineUpdate<string, [string]>('setLanguage');
export const getLanguage = wf.defineQuery<string>('getLanguage');

export async function greetingWorkflow(): Promise<string> {
  const greetings = {
    [Language.ENGLISH]: 'Hello, world',
    [Language.CHINESE]: '你好，世界',
  };

  let approvedForRelease = false;
  let approverName: string | undefined;
  let language = Language.ENGLISH;

  wf.setHandler(getLanguages, (input: GetLanguagesInput): string[] => {
    if (input.includeUnsupported) {
      return Object.values(Language);
    } else {
      return Object.keys(greetings);
    }
  });

  wf.setHandler(approve, (input) => {
    approvedForRelease = true;
    approverName = input.name;
  });

  wf.setHandler(setLanguage, (newLanguage) => {
    if (!(newLanguage in greetings)) {
      throw new Error(`${newLanguage} is not supported`);
    }
    const previousLanguage = language;
    language = newLanguage as Language;
    return previousLanguage;
  });

  wf.setHandler(getLanguage, () => {
    return language;
  });

  await wf.condition(() => approvedForRelease);
  return greetings[language];
}

// New workflow with async handlers
export async function greetingWorkflowWithAsyncHandlers(): Promise<string> {
  const greetings = {
    [Language.ENGLISH]: 'Hello, world',
    [Language.CHINESE]: '你好，世界',
    [Language.FRENCH]: 'Bonjour, monde',
    [Language.SPANISH]: '¡Hola mundo',
    [Language.PORTUGUESE]: 'Olá mundo',
    [Language.ARABIC]: 'مرحبا بالعالم',
    [Language.HINDI]: 'नमस्ते दुनिया',
  };

  let approvedForRelease = false;
  let approverName: string | undefined;
  let language = Language.ENGLISH;

  wf.setHandler(getLanguages, (input: GetLanguagesInput): string[] => {
    if (input.includeUnsupported) {
      return Object.values(Language);
    } else {
      return Object.keys(greetings);
    }
  });

  wf.setHandler(approve, (input) => {
    approvedForRelease = true;
    approverName = input.name;
  });

  wf.setHandler(setLanguage, async (newLanguage) => {
    if (!(newLanguage in greetings)) {
      // Simulate an async call to a greeting service
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (!(newLanguage in greetings)) {
        throw new Error(`${newLanguage} is not supported by the greeting service`);
      }
    }
    const previousLanguage = language;
    language = newLanguage as Language;
    return previousLanguage;
  });

  wf.setHandler(getLanguage, () => {
    return language;
  });

  await wf.condition(() => approvedForRelease);
  return greetings[language];
}
