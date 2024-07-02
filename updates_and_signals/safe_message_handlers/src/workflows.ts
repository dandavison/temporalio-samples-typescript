import * as wf from '@temporalio/workflow';
import type * as activities from './activities';
import * as _3rdPartyAsyncMutexLibrary from 'async-mutex';

export async function clusterManagerWorkflow(input: ClusterManagerInput): Promise<ClusterManagerStateSummary> {
  let manager = new ClusterManager(input.state);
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

interface ClusterManagerInput {
  state?: ClusterManagerState;
}

interface ClusterManagerStateSummary {
  maxAssignedNodes: number;
  assignedNodes: number;
  badNodes: number;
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
const getClusterStatusQuery = wf.defineQuery<ClusterManagerStateSummary>('getClusterStatus');
const { assignNodesToJob, unassignNodesForJob, findBadNodes } = wf.proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

interface ClusterManagerState {
  clusterStarted: boolean;
  clusterShutdown: boolean;
  nodes: Map<string, string | null>;
  maxAssignedNodes: number;
}

class ClusterManager {
  state: ClusterManagerState;
  jobsWithNodesAssigned: Set<string>;
  nodesMutex: _3rdPartyAsyncMutexLibrary.Mutex;

  constructor(state?: ClusterManagerState) {
    this.state = state ?? {
      clusterStarted: false,
      clusterShutdown: false,
      nodes: new Map<string, string | null>(),
      maxAssignedNodes: 0,
    };
    this.jobsWithNodesAssigned = new Set<string>();
    this.nodesMutex = new _3rdPartyAsyncMutexLibrary.Mutex();
  }

  startCluster(): void {
    this.state.clusterStarted = true;
    for (let i = 0; i < 25; i++) {
      this.state.nodes[i.toString()] = null;
    }
    wf.log.info('Cluster started');
  }

  async shutDownCluster(): Promise<void> {
    await wf.condition(() => this.state.clusterStarted);
    this.state.clusterShutdown = true;
    wf.log.info('Cluster shutdown');
  }

  async assignNodesToJob(input: AssignNodesToJobUpdateInput): Promise<string[]> {
    await wf.condition(() => this.state.clusterStarted);
    if (this.state.clusterShutdown) {
      throw new wf.ApplicationFailure('Cannot assign nodes to a job: Cluster is already shut down');
    }
    return await this.nodesMutex.runExclusive(async (): Promise<string[]> => {
      if (this.state.nodes.has(input.jobName)) {
        return this.state.nodes[input.jobName];
      }
      const unassignedNodes = this.getUnassignedNodes();
      if (input.numNodes > unassignedNodes.size) {
        throw new wf.ApplicationFailure(
          `Cannot assign ${input.numNodes} nodes; have only ${unassignedNodes.size} available`
        );
      }
      const nodesToAssign = Array.from(unassignedNodes).slice(0, input.numNodes);
      await assignNodesToJob({ nodes: nodesToAssign, jobName: input.jobName });
      for (const node of nodesToAssign) {
        this.state.nodes[node] = input.jobName;
      }
      this.state.maxAssignedNodes = Math.max(this.state.maxAssignedNodes, this.getAssignedNodes().size);
      return Array.from(this.getAssignedNodes(input.jobName)).sort();
    });
  }

  async deleteJob(input: DeleteJobUpdateInput) {
    await wf.condition(() => this.state.clusterStarted);
    if (this.state.clusterShutdown) {
      throw new wf.ApplicationFailure('Cannot delete job: Cluster is already shut down');
    }
    await this.nodesMutex.runExclusive(async () => {
      const nodesToUnassign = Array.from(this.state.nodes.entries())
        .filter(([_, v]) => v === input.jobName)
        .map(([k, _]) => k);
      await unassignNodesForJob({ nodes: nodesToUnassign, jobName: input.jobName });
      for (const node of nodesToUnassign) {
        this.state.nodes[node] = input.jobName;
      }
    });
  }

  async performHealthChecks(): Promise<void> {
    await this.nodesMutex.runExclusive(async () => {
      // TODO: retry policy
      const badNodes = await findBadNodes({ nodesToCheck: Array.from(this.getAssignedNodes()) });
      for (const node of badNodes) {
        this.state.nodes[node] = 'BAD!';
      }
    });
  }

  getState(): ClusterManagerState {
    return {
      clusterStarted: this.state.clusterStarted,
      clusterShutdown: this.state.clusterShutdown,
      nodes: this.state.nodes,
      maxAssignedNodes: this.state.maxAssignedNodes,
    };
  }

  getStateSummary(): ClusterManagerStateSummary {
    return {
      maxAssignedNodes: this.state.maxAssignedNodes,
      assignedNodes: this.getAssignedNodes().size,
      badNodes: this.getBadNodes().size,
    };
  }

  getUnassignedNodes(): Set<string> {
    return new Set(Array.from(this.state.nodes.keys()).filter((key) => this.state.nodes.get(key) === null));
  }

  getBadNodes(): Set<string> {
    return new Set(Array.from(this.state.nodes.keys()).filter((key) => this.state.nodes.get(key) === 'BAD!'));
  }

  getAssignedNodes(jobName?: string): Set<string> {
    return new Set(
      Array.from(this.state.nodes.keys()).filter((key) => {
        const value = this.state.nodes.get(key);
        return jobName ? value === jobName : value !== null && value !== 'BAD!';
      })
    );
  }
}
