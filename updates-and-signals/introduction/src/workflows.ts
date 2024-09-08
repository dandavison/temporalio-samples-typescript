// @@@SNIPSTART typescript-message-passing-introduction
import * as wf from '@temporalio/workflow';

// class Language(IntEnum):
//     Chinese = 1
//     English = 2
//     French = 3

// @dataclass
// class GetLanguagesInput:
//     include_unsupported: bool

// @workflow.defn
// class GreetingWorkflow:
//     def __init__(self) -> None:
//         self.greetings = {
//             Language.CHINESE: "你好，世界",
//             Language.ENGLISH: "Hello, world",
//         }

//     @workflow.query
//     def get_languages(self, input: GetLanguagesInput) -> list[Language]:
//         # 👉 A Query handler returns a value: it can inspect but must not mutate the Workflow state.
//         if input.include_unsupported:
//             return list(Language)
//         else:
//             return list(self.greetings)

export enum Language {
  CREATED = 'CREATED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  TIMED_OUT = 'TIMED_OUT',
  COMPLETED = 'COMPLETED',
}

// Define an update that takes a number as input and returns a number.
export const fetchAndAdd = wf.defineUpdate<number, [number]>('fetchAndAdd');
// Define a second update that we will use to complete the workflow.
export const done = wf.defineUpdate('done');

export async function counter(): Promise<number> {
  let count = 0;
  let shouldComplete = false;

  // Define an update validator that rejects negative inputs to the update.
  const validator = (arg: number) => {
    if (arg < 0) {
      throw new Error('Argument must not be negative');
    }
  };

  // Define the update handler implenting the fetchAndAdd operation. Note that
  // an update can mutate workflow state, and return a value.
  const handler = (arg: number) => {
    const prevCount = count;
    count += arg;
    return prevCount;
  };

  // Register the handler and validator for the 'fetchAndAdd' update.
  wf.setHandler(fetchAndAdd, handler, { validator });

  // Register the handler for the 'done' update.
  wf.setHandler(done, () => {
    shouldComplete = true;
  });

  // The shouldComplete flag is initially false. Here, the workflow waits
  // indefinitely until it becomes true. When a client sends the 'done' update,
  // the workflow will advance beyond this line and return.
  await wf.condition(() => shouldComplete);

  return count;
}
// @@@SNIPEND
