import * as wf from '@temporalio/workflow';
import * as _3rdPartyAsyncMutexLibrary from 'async-mutex';
import { ClusterManager } from './cluster-manager';
import {
  AssignNodesToJobUpdateInput,
  ClusterManagerInput,
  ClusterManagerStateSummary,
  DeleteJobUpdateInput,
} from './types';

export const startClusterSignal = wf.defineSignal('startCluster');
export const shutdownClusterSignal = wf.defineSignal('shutdownCluster');
export const assignNodesToJobUpdate = wf.defineUpdate<string[], [AssignNodesToJobUpdateInput]>('allocateNodesToJob');
export const deleteJobUpdate = wf.defineUpdate<void, [DeleteJobUpdateInput]>('deleteJob');
const getClusterStatusQuery = wf.defineQuery<ClusterManagerStateSummary>('getClusterStatus');

export async function clusterManagerWorkflow(input: ClusterManagerInput): Promise<ClusterManagerStateSummary> {
  const manager = new ClusterManager(input.state);
  //
  // Message-handling API
  //
  wf.setHandler(startClusterSignal, manager.startCluster);
  wf.setHandler(shutdownClusterSignal, manager.shutDownCluster);
  // This is an update as opposed to a signal because the client may want to wait for nodes to be
  // allocated before sending work to those nodes. Returns the array of node names that were
  // allocated to the job.
  wf.setHandler(assignNodesToJobUpdate, manager.assignNodesToJob, {
    validator: async (input: AssignNodesToJobUpdateInput): Promise<void> => {
      if (input.numNodes <= 0) {
        // TODO: Error or ApplicationFailure?
        throw new Error(`numNodes must be positive (got ${input.numNodes})`);
      }
    },
  });
  // Even though it returns nothing, this is an update because the client may want to track it, for
  // example to wait for nodes to be unassigned before reassigning them.
  wf.setHandler(deleteJobUpdate, manager.deleteJob);
  wf.setHandler(getClusterStatusQuery, manager.getStateSummary);

  //
  // Main workflow logic
  //
  // - process messages
  // - perform health check at regular intervals
  // - continue-as-new when suggested
  //
  await wf.condition(() => manager.state.clusterStarted);
  for (;;) {
    await manager.performHealthChecks();
    await wf.condition(() => manager.state.clusterShutdown || wf.workflowInfo().continueAsNewSuggested, 10 * 60 * 1000);
    if (manager.state.clusterShutdown) {
      break;
    }
    if (wf.workflowInfo().continueAsNewSuggested) {
      wf.log.info('Continuing as new');
      await wf.continueAsNew<typeof clusterManagerWorkflow>({ state: manager.getState() });
    }
  }
  return manager.getStateSummary();
}
