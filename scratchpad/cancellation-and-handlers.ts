import * as wf from '@temporalio/workflow';
import * as cl from '@temporalio/client';
import * as co from '@temporalio/common';
import * as wo from '@temporalio/worker';

const workflowId = __filename;
const taskQueue = __filename;

const updateThatShouldResultInFailedDueToWfCancellationError = wf.defineUpdate('utsrifdtwce');

// A workflow that is canceled while handlers are running.
export async function workflowThatWillBeCanceledWithUpdateInProgress(): Promise<void> {
  wf.setHandler(updateThatShouldResultInFailedDueToWfCancellationError, async () => {
    await wf.condition(() => false);
  });
  await wf.condition(() => false);
}

async function starter(client: cl.Client): Promise<void> {
  const w = await client.workflow.start(workflowThatWillBeCanceledWithUpdateInProgress, {
    taskQueue,
    workflowId,
    workflowIdReusePolicy: co.WorkflowIdReusePolicy.WORKFLOW_ID_REUSE_POLICY_TERMINATE_IF_RUNNING,
  });
  const u = await w.startUpdate(updateThatShouldResultInFailedDueToWfCancellationError, {
    waitForStage: cl.WorkflowUpdateStage.ACCEPTED,
  });
  await w.cancel();
  await u.result();
}

async function main(): Promise<void> {
  const worker = await wo.Worker.create({
    workflowsPath: __filename,
    taskQueue,
    bundlerOptions: {
      ignoreModules: ['@temporalio/client', '@temporalio/worker'],
    },
  });
  const connection = await cl.Connection.connect();
  const client = new cl.Client({ connection });
  await worker.runUntil(starter(client));
}

if (!wf.inWorkflowContext()) {
  wo.Runtime.install({ logger: new wo.DefaultLogger('WARN') });
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
