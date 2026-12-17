// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

"use client";
import { forwardRef } from "react";

import { getDataAttributes } from "../internal/base-component/get-data-attributes";
import useBaseComponent from "../internal/base-component/use-base-component";
import { applyDisplayName } from "../internal/utils/apply-display-name";
import { SomeRequired } from "../internal/utils/utils";
import { InternalSankeyChart } from "./chart-sankey-internal";
import { SankeyChartProps } from "./interfaces";

export type { SankeyChartProps };

const SankeyChart = forwardRef(
  ({ fitHeight = false, inverted = false, ...props }: SankeyChartProps, ref: React.Ref<SankeyChartProps.Ref>) => {
    // We transform options before propagating them to the internal chart to ensure only those
    // defined in the component's contract can be propagated down to the underlying Highcharts.
    // Additionally, we assign all default options, including the nested ones.
    const series = transformSeries(props.series);
    const tooltip = transformTooltip(props.tooltip);
    const legend = transformLegend(props.legend);

    const baseComponentProps = useBaseComponent("SankeyHighcharts", { props: { fitHeight, inverted } });

    return (
      <InternalSankeyChart
        ref={ref}
        {...props}
        fitHeight={fitHeight}
        inverted={inverted}
        series={series}
        tooltip={tooltip}
        legend={legend}
        {...getDataAttributes(props)}
        {...baseComponentProps}
      />
    );
  },
);

applyDisplayName(SankeyChart, "SankeyChart");

export default SankeyChart;

function transformSeries(series: null | SankeyChartProps.SeriesOptions): null | SankeyChartProps.SeriesOptions {
  if (!series) {
    return null;
  }
  return {
    type: series.type,
    id: series.id,
    name: series.name,
    color: series.color,
    data: series.data.map((link) => ({
      id: link.id,
      from: link.from,
      to: link.to,
      weight: link.weight,
      color: link.color,
    })),
    nodes: series.nodes?.map((node) => ({
      id: node.id,
      name: node.name,
      color: node.color,
      column: node.column,
    })),
  };
}

function transformTooltip(
  tooltip?: SankeyChartProps.TooltipOptions,
): SomeRequired<SankeyChartProps.TooltipOptions, "enabled" | "size"> {
  return {
    ...tooltip,
    enabled: tooltip?.enabled ?? true,
    size: tooltip?.size ?? "medium",
  };
}

function transformLegend(
  legend?: SankeyChartProps.LegendOptions,
): SomeRequired<SankeyChartProps.LegendOptions, "enabled"> {
  return { ...legend, enabled: legend?.enabled ?? true };
}
