// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { filterLinks, getTotalWeight, resolveNodes } from "../../../lib/components/sankey-chart/chart-nodes";
import { SankeyChartProps } from "../../../lib/components/sankey-chart/interfaces";

const palette = ["red", "green", "blue"];

const series: SankeyChartProps.SeriesOptions = {
  name: "Flow",
  type: "sankey",
  data: [
    { from: "A", to: "B", weight: 1 },
    { from: "B", to: "C", weight: 2 },
  ],
};

describe("SankeyChart: node resolution", () => {
  test("returns no nodes for a null series", () => {
    expect(resolveNodes(null, palette)).toEqual([]);
  });

  test("derives nodes from the links, in the order the links mention them", () => {
    expect(resolveNodes(series, palette)).toEqual([
      { id: "A", name: "A", color: "red", column: undefined },
      { id: "B", name: "B", color: "green", column: undefined },
      { id: "C", name: "C", color: "blue", column: undefined },
    ]);
  });

  test("lists declared nodes first, then the ones only a link mentions", () => {
    const withNodes = { ...series, nodes: [{ id: "C" }, { id: "B" }] };

    expect(resolveNodes(withNodes, palette).map((node) => node.id)).toEqual(["C", "B", "A"]);
  });

  test("keeps the declared name, color, and column of a node", () => {
    const withNodes = { ...series, nodes: [{ id: "B", name: "Middle", color: "black", column: 2 }] };

    expect(resolveNodes(withNodes, palette)).toEqual([
      { id: "B", name: "Middle", color: "black", column: 2 },
      { id: "A", name: "A", color: "green", column: undefined },
      { id: "C", name: "C", color: "blue", column: undefined },
    ]);
  });

  test("cycles the palette when there are more nodes than colors", () => {
    const manyNodes = {
      ...series,
      data: [...series.data, { from: "C", to: "D", weight: 3 }],
    };

    expect(resolveNodes(manyNodes, palette).map((node) => node.color)).toEqual(["red", "green", "blue", "red"]);
  });

  test("keeps only the links that connect two visible nodes", () => {
    expect(filterLinks(series.data, ["A", "B", "C"])).toEqual(series.data);
    expect(filterLinks(series.data, ["A", "B"])).toEqual([series.data[0]]);
    expect(filterLinks(series.data, ["A", "C"])).toEqual([]);
    expect(filterLinks(series.data, [])).toEqual([]);
  });

  test("sums the weights of the given links", () => {
    expect(getTotalWeight(series.data)).toBe(3);
    expect(getTotalWeight([])).toBe(0);
  });
});
