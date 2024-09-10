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

export const getLanguages = wf.defineQuery<Language[], [GetLanguagesInput]>('getLanguages');
export const approve = wf.defineSignal<[ApproveInput]>('approve');
export const setLanguage = wf.defineUpdate<Language, [Language]>('setLanguage');
export const getLanguage = wf.defineQuery<Language>('getLanguage');

export async function greetingWorkflow(): Promise<string> {
  const greetings = {
    [Language.ENGLISH]: 'Hello, world',
    [Language.CHINESE]: '你好，世界',
  };

  let approvedForRelease = false;
  let approverName: string | undefined;
  let language = Language.ENGLISH;

  wf.setHandler(getLanguages, (input: GetLanguagesInput): Language[] => {
    // 👉 A Query handler returns a value: it can inspect but must not mutate the Workflow state.
    if (input.includeUnsupported) {
      return Object.values(Language);
    } else {
      return Object.keys(greetings) as Language[];
    }
  });

  wf.setHandler(approve, (input) => {
    // 👉 A Signal handler mutates the Workflow state but cannot return a value.
    approvedForRelease = true;
    approverName = input.name;
  });

  wf.setHandler(setLanguage, (newLanguage) => {
    // 👉 An Update handler can mutate the Workflow state and return a value.
    if (!(newLanguage in greetings)) {
      throw new Error(`${newLanguage} is not supported`);
    }
    const previousLanguage = language;
    language = newLanguage;
    return previousLanguage;
  });

  wf.setHandler(getLanguage, () => {
    return language;
  });

  await wf.condition(() => approvedForRelease);
  return greetings[language];
}
