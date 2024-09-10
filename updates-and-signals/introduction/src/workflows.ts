import * as wf from '@temporalio/workflow';
import { Mutex } from 'async-mutex';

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
export const setLanguageUsingActivity = wf.defineUpdate<Language, [Language]>('setLanguageUsingActivity');
export const getLanguage = wf.defineQuery<Language>('getLanguage');

export async function greetingWorkflow(): Promise<string> {
  // The workflow has built-in support for two languages only (see remote
  // greeting service below for support for more languages).
  const greetings = {
    [Language.ENGLISH]: 'Hello, world',
    [Language.CHINESE]: '你好，世界',
    [Language.FRENCH]: '',
    [Language.SPANISH]: '',
    [Language.PORTUGUESE]: '',
    [Language.ARABIC]: '',
    [Language.HINDI]: '',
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

  /**
   * Async update handler featuring an Activity that calls the remote greeting service
   */

  const lock = new Mutex();
  wf.setHandler(setLanguageUsingActivity, async (newLanguage) => {
    // 👉 An Update handler can mutate the Workflow state and return a value.
    // 👉 Since this update handler is async, it can execute an activity.
    if (!(newLanguage in greetings)) {
      // 👉 Do the following with the lock held to ensure that multiple calls to set_language are processed in order.
      await lock.runExclusive(async () => {
        // Simulate an async call to a greeting service
        await new Promise((resolve) => setTimeout(resolve, 200));
        if (!(newLanguage in greetings)) {
          const greeting = await callGreetingService(newLanguage);
          if (!greeting) {
            // 👉 An update validator cannot be async, so cannot be used to check that the remote
            // call_greeting_service supports the requested language. Raising ApplicationError
            // will fail the Update, but the WorkflowExecutionUpdateAccepted event will still be
            // added to history.
            throw new wf.ApplicationFailure(`${newLanguage} is not supported by the greeting service`);
          }
          greetings[newLanguage] = greeting;
        }
      });
    }
    const previousLanguage = language;
    language = newLanguage;
    return previousLanguage;
  });

  await wf.condition(() => approvedForRelease);
  return greetings[language];
}

export const activities = {
  callGreetingService: async (toLanguage: Language): Promise<string | undefined> => {
    // The remote greeting service supports more languages.
    const greetings = {
      [Language.ENGLISH]: 'Hello, world',
      [Language.CHINESE]: '你好，世界',
      [Language.FRENCH]: 'Bonjour, monde',
      [Language.SPANISH]: 'Hola mundo',
      [Language.PORTUGUESE]: 'Olá mundo',
      [Language.ARABIC]: 'مرحبا بالعالم',
      [Language.HINDI]: 'नमस्ते दुनिया',
    };
    await new Promise((resolve) => setTimeout(resolve, 200)); // Simulate a network call
    return greetings[toLanguage];
  },
};

const { callGreetingService } = wf.proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});
