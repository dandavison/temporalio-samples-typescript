import * as wf from '@temporalio/workflow';
import type * as activities from './activities';
import * as _3rdPartyAsyncMutexLibrary from 'async-mutex';

interface ClusterManagerState {
  clusterStarted: boolean;
  clusterShutdown: boolean;
  nodes: Map<string, string | null>;
  maxAssignedNodes: number;
}

function getUnassignedNodes(state: ClusterManagerState): Set<string> {
  return new Set(Array.from(state.nodes.keys()).filter((key) => state.nodes.get(key) === null));
}

function getBadNodes(state: ClusterManagerState): Set<string> {
  return new Set(Array.from(state.nodes.keys()).filter((key) => state.nodes.get(key) === 'BAD!'));
}

function getAssignedNodes(state: ClusterManagerState, jobName?: string): Set<string> {
  return new Set(
    Array.from(state.nodes.keys()).filter((key) => {
      const value = state.nodes.get(key);
      return jobName ? value === jobName : value !== null && value !== 'BAD!';
    })
  );
}

interface ClusterManagerInput {
  state?: ClusterManagerState;
  testContinueAsNew: boolean;
}

interface ClusterManagerResult {
  maxAssignedNodes: number;
  numCurrentlyAssignedNodes: number;
  numBadNodes: number;
}

export interface AssignNodesToJobUpdateInput {
  numNodes: number;
  jobName: string;
}

interface DeleteJobUpdateInput {
  jobName: string;
}

export interface ClusterManagerWorkflowResult {
  maxAssignedNodes: number;
  numCurrentlyAssignedNodes: number;
  numBadNodes: number;
}

export const startClusterSignal = wf.defineSignal('startCluster');
export const shutdownClusterSignal = wf.defineSignal('shutdownCluster');
export const assignNodesToJobUpdate = wf.defineUpdate<string[], [AssignNodesToJobUpdateInput]>('allocateNodesToJob');
export const deleteJobUpdate = wf.defineUpdate<void, [DeleteJobUpdateInput]>('deleteJob');
const getClusterStatusQuery = wf.defineQuery<{}>('getClusterStatus');
const { assignNodesToJob, unassignNodesForJob, findBadNodes } = wf.proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export async function clusterManagerWorkflow(input: ClusterManagerInput): Promise<ClusterManagerResult> {
  // Initialize
  let state = input.state ?? {
    clusterStarted: false,
    clusterShutdown: false,
    nodes: new Map<string, string | null>(),
    jobsWithNodesAssigned: new Set<string>(),
    maxAssignedNodes: 0,
  };
  let sleepIntervalSeconds = input.testContinueAsNew ? 1 : 600;
  let nodesMutex = new _3rdPartyAsyncMutexLibrary.Mutex();

  //
  // Message-handling API
  //
  wf.setHandler(startClusterSignal, () => {
    state.clusterStarted = true;
    for (let i = 0; i < 25; i++) {
      state.nodes[i.toString()] = null;
    }
    wf.log.info('Cluster started');
  });

  wf.setHandler(shutdownClusterSignal, async (): Promise<void> => {
    await wf.condition(() => state.clusterStarted);
    state.clusterShutdown = true;
    wf.log.info('Cluster shutdown');
  });

  // This is an update as opposed to a signal because the client may want to wait for nodes to be
  // allocated before sending work to those nodes. Returns the array of node names that were
  // allocated to the job.
  wf.setHandler(
    assignNodesToJobUpdate,
    async (input: AssignNodesToJobUpdateInput): Promise<string[]> => {
      await wf.condition(() => state.clusterStarted);
      if (state.clusterShutdown) {
        throw new wf.ApplicationFailure('Cannot assign nodes to a job: Cluster is already shut down');
      }
      return await nodesMutex.runExclusive(async (): Promise<string[]> => {
        if (state.nodes.has(input.jobName)) {
          return state.nodes[input.jobName];
        }
        const unassignedNodes = getUnassignedNodes(state);
        if (input.numNodes > unassignedNodes.size) {
          throw new wf.ApplicationFailure(
            `Cannot assign ${input.numNodes} nodes; have only ${unassignedNodes.size} available`
          );
        }
        const nodesToAssign = Array.from(unassignedNodes).slice(0, input.numNodes);
        await assignNodesToJob({ nodes: nodesToAssign, jobName: input.jobName });
        for (const node of nodesToAssign) {
          state.nodes[node] = input.jobName;
        }
        state.maxAssignedNodes = Math.max(state.maxAssignedNodes, getAssignedNodes(state).size);
        return Array.from(getAssignedNodes(state, input.jobName)).sort();
      });
    },
    {
      validator: async (input: AssignNodesToJobUpdateInput): Promise<void> => {
        if (input.numNodes <= 0) {
          // TODO: Error or ApplicationFailure?
          throw new Error(`numNodes must be positive (got ${input.numNodes})`);
        }
      },
    }
  );

  // Even though it returns nothing, this is an update because the client may want to track it, for
  // example to wait for nodes to be unassigned before reassigning them.
  wf.setHandler(deleteJobUpdate, async (input: DeleteJobUpdateInput) => {
    await wf.condition(() => state.clusterStarted);
    if (state.clusterShutdown) {
      throw new wf.ApplicationFailure('Cannot delete job: Cluster is already shut down');
    }
    await nodesMutex.runExclusive(async () => {
      const nodesToUnassign = Array.from(state.nodes.entries())
        .filter(([_, v]) => v === input.jobName)
        .map(([k, _]) => k);
      await unassignNodesForJob({ nodes: nodesToUnassign, jobName: input.jobName });
      for (const node of nodesToUnassign) {
        state.nodes[node] = input.jobName;
      }
    });
  });

  wf.setHandler(getClusterStatusQuery, () => {
    return {
      clusterStarted: state.clusterStarted,
      clusterShutdown: state.clusterShutdown,
      numNodes: Object.keys(state.nodes).length,
      numAssignedNodes: Object.values(state.nodes).filter((n) => n !== null).length,
    };
  });

  //
  // Main workflow logic
  //
  await wf.condition(() => state.clusterStarted, 'Waiting for cluster to start');
  // Perform operations while cluster is active
  while (!state.clusterShutdown) {
    // Example: perform periodic health checks
    await wf.sleep(60000); // Sleep for 60 seconds
  }

  // Return workflow result
  return {
    maxAssignedNodes: state.maxAssignedNodes,
    numCurrentlyAssignedNodes: Object.values(state.nodes).filter((n) => n !== null).length,
    numBadNodes: Object.values(state.nodes).filter((n) => n === 'BAD').length,
  };
}
