import { Connection, Client } from '@temporalio/client';
import { transactionWorkflow } from './workflows';
import { getTransactionConfirmation } from './shared';

const transactionID = process.argv[2];
if (!transactionID) {
  throw new Error('Must set transactionID');
}
const mode = process.argv[3];
if (!['uws', 'update'].includes(mode)) {
  throw new Error('Must set mode to "uws" or "update"');
}

async function run() {
  const connection = await Connection.connect();

  const client = new Client({ connection });

  const workflowId = 'transaction-' + transactionID;

  console.log('Starting transaction workflow with id', workflowId);

  switch (mode) {
    case 'uws': {
      const startTransaction = client.workflow.start(transactionWorkflow, {
        workflowId,
        args: [transactionID],
        taskQueue: 'early-return',
        lazy: true,
      });

      const confirmation = await startTransaction.then((wfHandle) =>
        wfHandle.executeUpdate(getTransactionConfirmation)
      );
      console.log(`transaction confirmation: ${JSON.stringify(confirmation)}`);
      const report = await (await startTransaction).result();
      console.log(`transaction report: ${JSON.stringify(report)}`);
      break;
    }
    case 'update': {
      const wfHandle = await client.workflow.start(transactionWorkflow, {
        workflowId,
        args: [transactionID],
        taskQueue: 'early-return',
      });
      const confirmation = await wfHandle.executeUpdate(getTransactionConfirmation);
      console.log(`transaction confirmation: ${JSON.stringify(confirmation)}`);
      const report = await wfHandle.result();
      console.log(`transaction report: ${JSON.stringify(report)}`);
      break;
    }
    default:
      throw new Error('Invalid mode');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
