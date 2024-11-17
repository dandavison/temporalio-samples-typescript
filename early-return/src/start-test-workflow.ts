import { Connection, Client } from '@temporalio/client';
import { transactionWorkflow } from './workflows';
import { getTransactionConfirmation } from './shared';

const transactionID = process.argv[2];
if (!transactionID) {
  throw new Error('Must set transactionID');
}

async function run() {
  const connection = await Connection.connect();
  const client = new Client({ connection });
  const workflowId = 'transaction-' + transactionID;

  const startWorkflowOperation = {
    workflowTypeOrFunc: transactionWorkflow,
    options: {
      workflowId,
      args: [transactionID] as [string],
      taskQueue: 'early-return',
    },
  };

  const [wfHandle, earlyReturn] = await client.workflow.executeUpdateWithStart(
    getTransactionConfirmation,
    { args: [] },
    startWorkflowOperation
  );

  const earlyReturnResult = await earlyReturn;
  const finalReport = await wfHandle.result();

  console.log(`transaction confirmation: ${JSON.stringify(earlyReturnResult)}`);
  console.log(`transaction report: ${JSON.stringify(finalReport)}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
