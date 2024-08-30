import * as wf from '@temporalio/workflow';
import * as cl from '@temporalio/client';
import * as co from '@temporalio/common';
import * as wo from '@temporalio/worker';

const myUpdate = wf.defineUpdate<number, [number]>('my-update');
const mySignal = wf.defineSignal<[number]>('my-signal');
const myQuery = wf.defineQuery<number>('my-query');

const taskQueue = 'tq';
const workflowId = 'wid';

async function starter(client: cl.Client): Promise<void> {
  const wfHandle = await client.workflow.start(workflow, {
    taskQueue,
    workflowId,
  });
  // Compare:
  await wfHandle.executeUpdate(myUpdate, { args: [1] });
  // vs
  await wfHandle.signal(mySignal, 1);
  await wfHandle.query(myQuery);
}
