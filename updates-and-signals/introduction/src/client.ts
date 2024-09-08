// @@@SNIPSTART typescript-message-passing-introduction
import * as cl from '@temporalio/client';
import {
  greetingWorkflow,
  getLanguages,
  approve,
  setLanguage,
  getLanguage,
  Language,
} from './workflowWithAsyncHandlers';

async function run() {
  const connection = await cl.Connection.connect({ address: 'localhost:7233' });
  const client = new cl.Client({ connection });

  const handle = await client.workflow.start(greetingWorkflow, {
    taskQueue: 'my-task-queue',
    args: [],
    workflowId: 'greeting-workflow-1234',
  });

  const supportedLanguages = await handle.query(getLanguages, { includeUnsupported: false });
  console.log(`supported languages: ${supportedLanguages}`);

  let previousLanguage = await handle.executeUpdate(setLanguage, { args: [Language.CHINESE] });
  let currentLanguage = await handle.query(getLanguage);
  console.log(`language changed: ${previousLanguage} -> ${currentLanguage}`);

  const updateHandle = await handle.startUpdate(setLanguage, {
    args: [Language.ENGLISH],
    waitForStage: cl.WorkflowUpdateStage.ACCEPTED,
  });
  previousLanguage = await updateHandle.result();
  currentLanguage = await handle.query(getLanguage);
  console.log(`language changed: ${previousLanguage} -> ${currentLanguage}`);

  await handle.signal(approve, { name: '' });
  console.log(await handle.result());
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
// @@@SNIPEND
