// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import highcharts from "highcharts";

import "highcharts/modules/sankey";
import { renderSankeyChart, series } from "./common";

function getRenderedChart() {
  return highcharts.charts.filter((chart) => !!chart).slice(-1)[0]!;
}

describe("SankeyChart: rendering", () => {
  test("renders chart with highcharts=null", () => {
    const { wrapper } = renderSankeyChart({ highcharts: null, series: null });

    expect(wrapper).not.toBe(null);
    expect(wrapper.findFallback()).not.toBe(null);
  });

  test("renders chart with highcharts=Highcharts", () => {
    const { wrapper } = renderSankeyChart({ highcharts, series });

    expect(wrapper).not.toBe(null);
    expect(wrapper.findFallback()).toBe(null);
    expect(wrapper.findNodes()).toHaveLength(4);
    expect(wrapper.findLinks()).toHaveLength(3);
  });

  test("renders one node per link endpoint", () => {
    renderSankeyChart({ highcharts, series });

    const nodes = getRenderedChart().series[0].nodes as Array<{ id: string }>;

    expect(nodes.map((node) => node.id)).toEqual(["Visitors", "Signups", "Bounced", "Customers"]);
  });

  test("uses declared node names, colors, and columns", () => {
    renderSankeyChart({
      highcharts,
      series: {
        ...series,
        nodes: [
          { id: "Visitors", name: "All visitors", color: "#111111" },
          { id: "Customers", name: "Paying customers", column: 3 },
        ],
      },
    });

    const nodes = getRenderedChart().series[0].nodes as Array<{ id: string; name: string; color: string }>;
    const byId = new Map(nodes.map((node) => [node.id, node]));

    expect(byId.get("Visitors")!.name).toBe("All visitors");
    expect(byId.get("Visitors")!.color).toBe("#111111");
    expect(byId.get("Customers")!.name).toBe("Paying customers");
  });

  test("assigns a palette color to every node that does not declare one", () => {
    renderSankeyChart({ highcharts, series });

    const nodes = getRenderedChart().series[0].nodes as Array<{ color: string }>;
    const colors = nodes.map((node) => node.color);

    expect(colors.every((color) => typeof color === "string" && color.length > 0)).toBe(true);
    expect(new Set(colors).size).toBe(colors.length);
  });

  test("shows node names as data labels, and no labels on links", () => {
    const { wrapper } = renderSankeyChart({ highcharts, series });

    const labels = wrapper.findAllByClassName("highcharts-data-label").map((w) => w.getElement().textContent);

    expect(labels).toEqual(expect.arrayContaining(["Visitors", "Signups", "Bounced", "Customers"]));
    expect(labels).toHaveLength(4);
  });

  test("uses nodeTitle to render data labels", () => {
    const { wrapper } = renderSankeyChart({
      highcharts,
      series,
      nodeTitle: ({ nodeName, nodeValue }) => `${nodeName}: ${nodeValue}`,
    });

    const labels = wrapper.findAllByClassName("highcharts-data-label").map((w) => w.getElement().textContent);

    expect(labels).toEqual(expect.arrayContaining(["Visitors: 100", "Bounced: 60", "Signups: 40", "Customers: 10"]));
  });

  test("renders nodeDescription below the node title", () => {
    const { wrapper } = renderSankeyChart({
      highcharts,
      series,
      nodeDescription: ({ nodeValue, totalValue }) => `${Math.round((nodeValue / totalValue) * 100)}%`,
    });

    const labels = wrapper.findAllByClassName("highcharts-data-label").map((w) => w.getElement().textContent);

    expect(labels).toEqual(
      expect.arrayContaining(["Visitors\u200b91%", "Signups\u200b36%", "Bounced\u200b55%", "Customers\u200b9%"]),
    );
  });

  test("hides a data label when nodeTitle returns an empty string and there is no description", () => {
    const { wrapper } = renderSankeyChart({ highcharts, series, nodeTitle: () => "" });

    expect(wrapper.findAllByClassName("highcharts-data-label")).toHaveLength(0);
  });

  test("keeps the description when nodeTitle returns an empty string", () => {
    const { wrapper } = renderSankeyChart({
      highcharts,
      series,
      nodeTitle: () => "",
      nodeDescription: ({ nodeName }) => `only ${nodeName}`,
    });

    const labels = wrapper.findAllByClassName("highcharts-data-label").map((w) => w.getElement().textContent);

    expect(labels).toEqual(expect.arrayContaining(["only Visitors", "only Signups"]));
  });

  test("draws the flows from left to right by default", () => {
    renderSankeyChart({ highcharts, series });

    expect(getRenderedChart().options.chart!.inverted).toBe(false);
  });

  test("draws the flows from top to bottom when inverted", () => {
    const { wrapper } = renderSankeyChart({ highcharts, series, inverted: true });

    expect(getRenderedChart().inverted).toBe(true);
    expect(wrapper.findNodes()).toHaveLength(4);
    expect(wrapper.findLinks()).toHaveLength(3);
  });

  test("keeps node data labels when inverted", () => {
    const { wrapper } = renderSankeyChart({ highcharts, series, inverted: true });

    const labels = wrapper.findAllByClassName("highcharts-data-label").map((w) => w.getElement().textContent);

    expect(labels).toEqual(expect.arrayContaining(["Visitors", "Signups", "Bounced", "Customers"]));
  });

  test("renders empty state when series is null", () => {
    const { wrapper } = renderSankeyChart({ highcharts, series: null, noData: { empty: "No data" } });

    expect(wrapper.findNoData()!.findEmpty()!.getElement()).toHaveTextContent("No data");
  });

  test("renders empty state when the series has no links", () => {
    const { wrapper } = renderSankeyChart({
      highcharts,
      series: { ...series, data: [] },
      noData: { empty: "No data" },
    });

    expect(wrapper.findNoData()!.findEmpty()!.getElement()).toHaveTextContent("No data");
  });
});
