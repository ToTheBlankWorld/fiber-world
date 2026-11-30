import type { Graph, GraphEdge, GraphNode } from '../types/atlas';

export interface AdjacencyList {
  nodesById: Map<number, GraphNode>;
  adj: Map<number, GraphEdge[]>;
  stationAdjacentCables: Map<number, Set<string>>;
}

export function buildAdjacency(graph: Graph): AdjacencyList {
  const nodesById = new Map<number, GraphNode>();
  const adj = new Map<number, GraphEdge[]>();
  const stationAdjacentCables = new Map<number, Set<string>>();

  for (const node of graph.nodes) {
    nodesById.set(node.id, node);
    adj.set(node.id, []);
    if (node.kind === 'station') {
      stationAdjacentCables.set(node.id, new Set());
    }
  }

  for (const edge of graph.edges) {
    const list = adj.get(edge.u);
    if (list) list.push(edge);
    if (edge.kind !== 'metro') {
      const uSet = stationAdjacentCables.get(edge.u);
      if (uSet) uSet.add(edge.cableId);
      const vSet = stationAdjacentCables.get(edge.v);
      if (vSet) vSet.add(edge.cableId);
    }
  }

  return { nodesById, adj, stationAdjacentCables };
}
