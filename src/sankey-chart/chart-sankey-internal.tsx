// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { forwardRef, useImperativeHandle, useState } from "react";
import type Highcharts from "highcharts";

import { useControllableState } from "@cloudscape-design/component-toolkit";

import { InternalCoreChart } from "../core/chart-core";
import { CoreChartProps } from "../core/interfaces";
import { createSankeyMetadata, SankeyLegendNode } from "../core/utils";
import { InternalBaseComponentProps } from "../internal/base-component/use-base-component";
import * as Styles from "../internal/chart-styles";
import { fireNonCancelableEvent } from "../internal/events";
import { asSankeyPoint, isSankeyNodePoint, SankeyPoint } from "../internal/utils/highcharts";
import { escapeHtml, SomeRequired } from "../internal/utils/utils";
import { filterLinks, getTotalWeight, resolveNodes } from "./chart-nodes";
import { SankeyChartProps } from "./interfaces";

import testClasses from "./test-classes/styles.css.js";

interface InternalSankeyChartProps extends InternalBaseComponentProps, Omit<SankeyChartProps, "series"> {
  series: null | SankeyChartProps.SeriesOptions;
  tooltip: SomeRequired<SankeyChartProps.TooltipOptions, "enabled" | "size">;
  legend: SomeRequired<SankeyChartProps.LegendOptions, "enabled">;
}

export const InternalSankeyChart = forwardRef(
  (
    { series: originalSeries, tooltip, nodeTitle, nodeDescription, ...props }: InternalSankeyChartProps,
    ref: React.Ref<SankeyChartProps.Ref>,
  ) => {
    const allNodes = resolveNodes(originalSeries, Styles.colors);
    const allNodeIds = allNodes.map((node) => node.id);

    // When visibleNodes and onVisibleNodesChange are provided - the nodes visibility can be controlled from
    // the outside. Otherwise - the component handles nodes visibility using its internal state.
    useControllableState(props.visibleNodes, props.onVisibleNodesChange, undefined, {
      componentName: "SankeyChart",
      propertyName: "visibleNodes",
      changeHandlerName: "onVisibleNodesChange",
    });
    // The internal state records the nodes the user hid, not the ones left visible, so that a node added to
    // the series later starts out visible.
    const [hiddenNodeIds, setHiddenNodeIds] = useState<readonly string[]>([]);
    const visibleNodeIds = props.visibleNodes ?? allNodeIds.filter((id) => !hiddenNodeIds.includes(id));
    const changeVisibleNodes = (visibleNodes: readonly string[]) => {
      setHiddenNodeIds(allNodeIds.filter((id) => !visibleNodes.includes(id)));
      fireNonCancelableEvent(props.onVisibleNodesChange, { visibleNodes: [...visibleNodes] });
    };

    const originalLinks = originalSeries?.data ?? [];
    const visibleLinks = filterLinks(originalLinks, visibleNodeIds);
    const totalValue = getTotalWeight(visibleLinks);

    // Sankey chart imperative API.
    useImperativeHandle(ref, () => ({
      setVisibleNodes: (visibleNodes) => changeVisibleNodes(visibleNodes),
      showAllNodes: () => changeVisibleNodes(allNodeIds),
    }));

    // The legend lists the nodes, including the hidden ones, so the user can bring a node back. Highcharts drops
    // a node as soon as its last link is filtered out, so the core chart reads the node list from the series
    // metadata instead of from the rendered chart.
    const legendNodes: SankeyLegendNode[] = allNodes.map((node) => ({
      id: node.id,
      name: node.name,
      color: node.color,
      visible: visibleNodeIds.includes(node.id),
    }));

    const onVisibleItemsChange: CoreChartProps["onVisibleItemsChange"] = ({ detail: { items } }) => {
      changeVisibleNodes(items.filter((item) => item.visible).map((item) => item.id));
    };

    const series: Highcharts.SeriesOptionsType[] = originalSeries
      ? [
          {
            type: "sankey",
            id: originalSeries.id,
            name: originalSeries.name,
            color: originalSeries.color,
            data: visibleLinks.map((link) => ({
              id: link.id,
              from: link.from,
              to: link.to,
              weight: link.weight,
              color: link.color,
            })),
            nodes: allNodes.map((node) => ({
              id: node.id,
              name: node.name,
              color: node.color,
              column: node.column,
            })),
            dataLabels: {
              useHTML: false,
              // Highcharts calls the data label formatter with the node point as `this`.
              nodeFormatter() {
                const point = asSankeyPoint(this);
                const nodeProps = {
                  nodeId: point.id ?? "",
                  nodeName: point.name,
                  nodeValue: point.sum ?? 0,
                  totalValue,
                };
                const title = nodeTitle ? nodeTitle(nodeProps) : point.name;
                const description = nodeDescription?.(nodeProps);
                // Each line is its own tspan. A line break is only emitted between two present lines,
                // because Highcharts renders a stray break as a zero-width space in the label text.
                const lines: string[] = [];
                if (title) {
                  lines.push(`<tspan>${escapeHtml(title)}</tspan>`);
                }
                if (description) {
                  lines.push(
                    `<tspan style="${escapeHtml(Styles.segmentDescriptionStyle)}">${escapeHtml(description)}</tspan>`,
                  );
                }
                return lines.length > 0 ? `<text>${lines.join("<br/>")}</text>` : "";
              },
            },
            ...createSankeyMetadata({ nodes: legendNodes, hasData: originalLinks.length > 0 }),
          },
        ]
      : [];

    // We convert sankey tooltip options to the core chart's getTooltipContent callback, ensuring no
    // internal types are exposed to the consumer-defined render functions.
    const getTooltipContent: CoreChartProps["getTooltipContent"] = () => {
      const transformSlotProps = ({ items }: CoreChartProps.TooltipSlotProps) =>
        getPointRenderProps(items[0].point, totalValue);
      const transformDetailsProps = ({ point }: CoreChartProps.TooltipDetailsProps) =>
        getPointRenderProps(point, totalValue);
      return {
        header: tooltip.header ? (props) => tooltip.header!(transformSlotProps(props)) : undefined,
        details: tooltip.details ? (props) => tooltip.details!(transformDetailsProps(props)) : undefined,
        body: tooltip.body ? (props) => tooltip.body!(transformSlotProps(props)) : undefined,
        footer: tooltip.footer ? (props) => tooltip.footer!(transformSlotProps(props)) : undefined,
      };
    };

    // Highcharts lays an inverted sankey out as rows instead of columns, so the flows run top to bottom.
    const highchartsOptions: Highcharts.Options = { chart: { inverted: props.inverted }, series };

    return (
      <InternalCoreChart
        {...props}
        options={highchartsOptions}
        tooltip={tooltip}
        getTooltipContent={getTooltipContent}
        visibleItems={visibleNodeIds}
        onVisibleItemsChange={onVisibleItemsChange}
        className={testClasses.root}
      />
    );
  },
);

// Converts a hovered node or link into the render props the consumer-defined tooltip functions take.
function getPointRenderProps(point: Highcharts.Point, totalValue: number): SankeyChartProps.TooltipSlotRenderProps {
  const sankeyPoint = asSankeyPoint(point);
  if (isSankeyNodePoint(point)) {
    return {
      type: "node",
      nodeId: sankeyPoint.id ?? "",
      nodeName: point.name,
      nodeValue: sankeyPoint.sum ?? 0,
      incomingValue: sumLinkWeights(sankeyPoint.linksTo),
      outgoingValue: sumLinkWeights(sankeyPoint.linksFrom),
      totalValue,
    };
  }
  return {
    type: "link",
    linkId: point.options.id,
    fromId: sankeyPoint.from ?? "",
    fromName: sankeyPoint.fromNode?.name ?? sankeyPoint.from ?? "",
    toId: sankeyPoint.to ?? "",
    toName: sankeyPoint.toNode?.name ?? sankeyPoint.to ?? "",
    linkValue: sankeyPoint.weight ?? 0,
    totalValue,
  };
}

function sumLinkWeights(links: undefined | readonly SankeyPoint[]): number {
  return (links ?? []).reduce((total, link) => total + (link.weight ?? 0), 0);
}
