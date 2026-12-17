// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { act } from "react";
import { waitFor } from "@testing-library/react";
import highcharts from "highcharts";

import "highcharts/modules/sankey";
import createWrapper from "../../../lib/components/test-utils/dom";
import { HighchartsTestHelper } from "../../core/__tests__/highcharts-utils";
import { renderSankeyChart, series } from "./common";

const hc = new HighchartsTestHelper(highcharts);

const getChart = () => createWrapper().findSankeyHighcharts()!;
const getTooltip = () => getChart().findTooltip()!;
const getTooltipHeader = () => getChart().findTooltip()!.findHeader()!;
const getTooltipBody = () => getChart().findTooltip()!.findBody()!;
const getTooltipFooter = () => getChart().findTooltip()!.findFooter()!;

// Highcharts keeps the generated nodes outside series.data, so a node is hovered through series.nodes.
function highlightNode(nodeId: string) {
  const nodes = hc.getChart().series[0].nodes as Array<{ id: string; onMouseOver(): void }>;
  nodes.find((node) => node.id === nodeId)!.onMouseOver();
}

describe("SankeyChart: tooltip", () => {
  test("renders the default tooltip for a link", async () => {
    renderSankeyChart({ highcharts, series });

    act(() => hc.highlightChartPoint(0, 0));

    await waitFor(() => {
      expect(getTooltip()).not.toBe(null);
      expect(getTooltipHeader().getElement().textContent).toBe("Visitors - Signups");
      expect(getTooltipBody().getElement().textContent).toBe("Flow40");
      expect(getTooltipFooter()).toBe(null);
    });

    act(() => hc.leaveChartPoint(0, 0));

    await waitFor(() => {
      expect(getTooltip()).toBe(null);
    });
  });

  test("renders the default tooltip for a node", async () => {
    renderSankeyChart({ highcharts, series });

    act(() => highlightNode("Signups"));

    await waitFor(() => {
      expect(getTooltip()).not.toBe(null);
      expect(getTooltipHeader().getElement().textContent).toBe("Signups");
      expect(getTooltipBody().getElement().textContent).toBe("Flow40");
    });
  });

  test("renders details for a link", async () => {
    renderSankeyChart({
      highcharts,
      series,
      tooltip: {
        details(props) {
          return props.type === "link"
            ? [
                { key: "From", value: props.fromName },
                { key: "To", value: props.toName },
                { key: "Weight", value: props.linkValue },
                { key: "Share", value: `${Math.round((props.linkValue / props.totalValue) * 100)}%` },
              ]
            : [];
        },
      },
    });

    act(() => hc.highlightChartPoint(0, 1));

    await waitFor(() => expect(getTooltip()).not.toBe(null));

    expect(getTooltipBody().getElement().textContent).toBe("FromVisitorsToBouncedWeight60Share55%");
  });

  test("renders details for a node", async () => {
    renderSankeyChart({
      highcharts,
      series,
      tooltip: {
        details(props) {
          return props.type === "node"
            ? [
                { key: "Total", value: props.nodeValue },
                { key: "Incoming", value: props.incomingValue },
                { key: "Outgoing", value: props.outgoingValue },
              ]
            : [];
        },
      },
    });

    act(() => highlightNode("Signups"));

    await waitFor(() => expect(getTooltip()).not.toBe(null));

    expect(getTooltipBody().getElement().textContent).toBe("Total40Incoming40Outgoing10");
  });

  test("customizes tooltip slots", async () => {
    const renderSlot = (name: string) => (props: { type: string }) => <span>{`${name} ${props.type}`}</span>;
    renderSankeyChart({
      highcharts,
      series,
      tooltip: {
        header: renderSlot("header"),
        body: renderSlot("body"),
        footer: renderSlot("footer"),
      },
    });

    act(() => hc.highlightChartPoint(0, 0));

    await waitFor(() => expect(getTooltip()).not.toBe(null));

    expect(getTooltipHeader().getElement().textContent).toBe("header link");
    expect(getTooltipBody().getElement().textContent).toBe("body link");
    expect(getTooltipFooter().getElement().textContent).toBe("footer link");
  });

  test("exposes the link id when one is defined", async () => {
    renderSankeyChart({
      highcharts,
      series: { ...series, data: [{ id: "first", from: "A", to: "B", weight: 1 }] },
      tooltip: {
        header: (props) => <span>{props.type === "link" ? props.linkId : ""}</span>,
      },
    });

    act(() => hc.highlightChartPoint(0, 0));

    await waitFor(() => expect(getTooltip()).not.toBe(null));

    expect(getTooltipHeader().getElement().textContent).toBe("first");
  });

  test("renders no tooltip when it is disabled", async () => {
    renderSankeyChart({ highcharts, series, tooltip: { enabled: false } });

    act(() => hc.highlightChartPoint(0, 0));

    await waitFor(() => expect(getTooltip()).toBe(null));
  });
});
