// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { act } from "react";
import highcharts from "highcharts";
import { vi } from "vitest";

import "highcharts/modules/sankey";
import "@cloudscape-design/components/test-utils/dom";
import createWrapper from "../../../lib/components/test-utils/dom";
import { toggleLegendItem } from "../../core/__tests__/common";
import { ref, renderSankeyChart, renderStatefulSankeyChart, series } from "./common";

const getChart = () => createWrapper().findSankeyHighcharts()!;

function getVisibilityState() {
  const legend = getChart().findLegend();
  return {
    allLegendItems: legend?.findItems().map((w) => w.getElement().textContent) ?? [],
    hiddenLegendItems: legend?.findItems({ active: false }).map((w) => w.getElement().textContent) ?? [],
    links: getChart()
      .findLinks()
      .map((w) => w.getElement().getAttribute("class")?.includes("highcharts-link")),
  };
}

const onVisibleNodesChange = vi.fn();

afterEach(() => {
  onVisibleNodesChange.mockReset();
});

const defaultProps = { highcharts, onVisibleNodesChange };

describe("SankeyChart: visibility", () => {
  test("lists every node in the legend, in declaration order", () => {
    renderSankeyChart({ ...defaultProps, series });

    expect(getVisibilityState().allLegendItems).toEqual(["Visitors", "Signups", "Bounced", "Customers"]);
    expect(getVisibilityState().hiddenLegendItems).toEqual([]);
  });

  test("hides the links of a node that was toggled off, and keeps the node in the legend", () => {
    renderSankeyChart({ ...defaultProps, series });

    expect(getChart().findLinks()).toHaveLength(3);

    // Hides the "Bounced" node, which only takes part in the Visitors to Bounced link.
    toggleLegendItem(2, getChart());

    expect(getVisibilityState().allLegendItems).toEqual(["Visitors", "Signups", "Bounced", "Customers"]);
    expect(getVisibilityState().hiddenLegendItems).toEqual(["Bounced"]);
    expect(getChart().findLinks()).toHaveLength(2);
  });

  test("hides every link of a node that both receives and sends flow", () => {
    renderSankeyChart({ ...defaultProps, series });

    // Hides the "Signups" node, which receives from Visitors and sends to Customers.
    toggleLegendItem(1, getChart());

    expect(getChart().findLinks()).toHaveLength(1);
  });

  test("fires onVisibleNodesChange with the remaining nodes", () => {
    renderSankeyChart({ ...defaultProps, series });

    toggleLegendItem(2, getChart());

    expect(onVisibleNodesChange).toHaveBeenCalledTimes(1);
    expect(onVisibleNodesChange).toHaveBeenCalledWith(
      expect.objectContaining({ detail: { visibleNodes: ["Visitors", "Signups", "Customers"] } }),
    );
  });

  test("respects the controlled visibleNodes property", () => {
    renderSankeyChart({ ...defaultProps, series, visibleNodes: ["Visitors", "Signups", "Customers"] });

    expect(getVisibilityState().hiddenLegendItems).toEqual(["Bounced"]);
    expect(getChart().findLinks()).toHaveLength(2);
  });

  test("shows the no-match state once every node is hidden", () => {
    renderSankeyChart({
      ...defaultProps,
      series,
      visibleNodes: [],
      noData: { empty: "No data", noMatch: "No match" },
    });

    expect(getChart().findNoData()!.findNoMatch()!.getElement()).toHaveTextContent("No match");
  });

  test("setVisibleNodes controls visibility through the component ref", () => {
    renderStatefulSankeyChart({ ...defaultProps, series, visibleNodes: ["Visitors", "Signups", "Bounced"] });

    expect(getChart().findLinks()).toHaveLength(2);

    act(() => ref.current!.setVisibleNodes(["Visitors", "Bounced"]));

    expect(getChart().findLinks()).toHaveLength(1);
  });

  test("showAllNodes brings back every node", () => {
    renderStatefulSankeyChart({ ...defaultProps, series, visibleNodes: ["Visitors"] });

    expect(getChart().findLinks()).toHaveLength(0);

    act(() => ref.current!.showAllNodes());

    expect(getChart().findLinks()).toHaveLength(3);
  });

  test("a node added after the user hid another node starts out visible", () => {
    const { rerender } = renderSankeyChart({ ...defaultProps, series });

    toggleLegendItem(2, getChart());

    expect(getVisibilityState().hiddenLegendItems).toEqual(["Bounced"]);

    rerender({
      ...defaultProps,
      series: { ...series, data: [...series.data, { from: "Customers", to: "Renewed", weight: 5 }] },
    });

    expect(getVisibilityState().allLegendItems).toEqual(["Visitors", "Signups", "Bounced", "Customers", "Renewed"]);
    expect(getVisibilityState().hiddenLegendItems).toEqual(["Bounced"]);
  });

  test("renders the node filter when filter.seriesFilter is set", () => {
    renderSankeyChart({ ...defaultProps, series, filter: { seriesFilter: true } });

    expect(getChart().findFilter()!.findSeriesFilter()).not.toBe(null);
  });
});
