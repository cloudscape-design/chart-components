// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { SankeyChartProps } from "./interfaces";

export interface ResolvedNode {
  id: string;
  name: string;
  color: string;
  column?: number;
}

/**
 * Returns every node of the chart, in the order the legend and the series filter list them.
 * The nodes the consumer declared come first, followed by the nodes that only appear in a flow.
 * A node without a declared color takes the next color of the palette.
 */
export function resolveNodes(
  series: null | SankeyChartProps.SeriesOptions,
  palette: readonly string[],
): ResolvedNode[] {
  if (!series) {
    return [];
  }
  const declaredById = new Map((series.nodes ?? []).map((node) => [node.id, node]));
  const orderedIds: string[] = [];
  const seenIds = new Set<string>();
  const addId = (id: string) => {
    if (!seenIds.has(id)) {
      seenIds.add(id);
      orderedIds.push(id);
    }
  };
  for (const node of series.nodes ?? []) {
    addId(node.id);
  }
  for (const link of series.data) {
    addId(link.from);
    addId(link.to);
  }
  return orderedIds.map((id, index) => {
    const declared = declaredById.get(id);
    return {
      id,
      name: declared?.name ?? id,
      color: declared?.color ?? palette[index % palette.length],
      column: declared?.column,
    };
  });
}

/**
 * Returns the flows that connect two visible nodes. Hiding a node also hides every flow it takes part in,
 * because Highcharts derives the nodes from the flows and cannot hide a node on its own.
 */
export function filterLinks(
  links: readonly SankeyChartProps.LinkOptions[],
  visibleNodeIds: readonly string[],
): SankeyChartProps.LinkOptions[] {
  const visibleIds = new Set(visibleNodeIds);
  return links.filter((link) => visibleIds.has(link.from) && visibleIds.has(link.to));
}

export function getTotalWeight(links: readonly SankeyChartProps.LinkOptions[]): number {
  return links.reduce((total, link) => total + link.weight, 0);
}
