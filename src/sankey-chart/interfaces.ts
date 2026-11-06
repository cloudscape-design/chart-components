// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import * as CoreTypes from "../core/interfaces";
import { NonCancelableEventHandler } from "../types/events";

// SankeyChartProps is the type for SankeyChart React component properties. Unlike in Highcharts API,
// we pass options directly to the component, instead of grouping them all into a single "options" property.
// We do still organize related options in groups, e.g.: "SeriesOptions", "TooltipOptions".
export interface SankeyChartProps extends CoreTypes.BaseChartOptions, CoreTypes.WithSankeyI18nStrings {
  /**
   * Defines series options of the chart.
   * This property corresponds to [series.sankey](https://api.highcharts.com/highcharts/series.sankey).
   *
   * The series takes the flows between nodes as `data`, where each entry declares `from`, `to`, and `weight`.
   * The nodes are derived from the flows. Use the optional `nodes` property to give a node a visible name,
   * a color, or a fixed column.
   *
   * The sankey series requires the Highcharts [sankey module](https://www.highcharts.com/docs/chart-and-series-types/sankey-diagram),
   * which you load with `import "highcharts/modules/sankey"`.
   */
  series: null | SankeyChartProps.SeriesOptions;

  /**
   * Draws the flows from top to bottom instead of from left to right. Use it when the chart has more
   * columns than fit the available width, or when the surrounding layout is taller than it is wide.
   * This property corresponds to [chart.inverted](https://api.highcharts.com/highcharts/chart.inverted).
   */
  inverted?: boolean;

  /**
   * Defines tooltip options of the chart, including:
   * * `enabled` - (optional, boolean) - Hides the tooltip when set to false.
   * * `size` - (optional, "small" | "medium" | "large") - Specifies max tooltip size.
   * * `details` - (optional, function) - Provides a list of key-value pairs as tooltip's body.
   * * `header` - (optional, function) - Renders a custom tooltip header.
   * * `body` - (optional, function) - Renders a custom tooltip body.
   * * `footer` - (optional, function) - Renders a custom tooltip footer.
   *
   * Every tooltip function takes the hovered node or link, discriminated by its `type` property.
   */
  tooltip?: SankeyChartProps.TooltipOptions;

  /**
   * Specifies which nodes to show using their IDs. By default, all nodes are visible and managed by the component.
   * Hiding a node also hides every flow that starts or ends at it. When using this property, manage state updates
   * with `onVisibleNodesChange`.
   */
  visibleNodes?: readonly string[];

  /**
   * A callback function, triggered when nodes visibility changes as a result of user interaction with the legend or filter.
   */
  onVisibleNodesChange?: NonCancelableEventHandler<{ visibleNodes: string[] }>;

  /**
   * A function that determines the title of a node displayed on the chart. The title appears above the node
   * description defined by `nodeDescription`. By default, it displays the node name. You can hide the title
   * by returning an empty string from the function.
   */
  nodeTitle?: (props: SankeyChartProps.NodeTitleRenderProps) => string;

  /**
   * A function determining the node description displayed on the chart below the node title.
   */
  nodeDescription?: (props: SankeyChartProps.NodeDescriptionRenderProps) => string;
}

export namespace SankeyChartProps {
  export interface Ref {
    /**
     * Controls nodes visibility and works with both controlled and uncontrolled visibility modes.
     */
    setVisibleNodes(visibleNodes: readonly string[]): void;
    /**
     * Functions similarly to `setVisibleNodes`, but applies to all nodes and doesn't require node IDs as input.
     * Use this when implementing clear-filter actions in no-match states.
     */
    showAllNodes(): void;
  }

  export type SeriesOptions = CoreTypes.SankeySeriesOptions;

  export type LinkOptions = CoreTypes.SankeyLinkOptions;

  export type NodeOptions = CoreTypes.SankeyNodeOptions;

  export interface TooltipOptions {
    enabled?: boolean;
    size?: "small" | "medium" | "large";
    details?: (props: TooltipDetailsRenderProps) => readonly TooltipDetail[];
    header?: (props: TooltipHeaderRenderProps) => React.ReactNode;
    body?: (props: TooltipBodyRenderProps) => React.ReactNode;
    footer?: (props: TooltipFooterRenderProps) => React.ReactNode;
  }

  export type TooltipDetailsRenderProps = TooltipSlotRenderProps;
  export type TooltipHeaderRenderProps = TooltipSlotRenderProps;
  export type TooltipBodyRenderProps = TooltipSlotRenderProps;
  export type TooltipFooterRenderProps = TooltipSlotRenderProps;

  /**
   * The hovered element of a sankey chart is either a node or a link. Use the `type` property to tell
   * the two apart before reading the remaining properties.
   */
  export type TooltipSlotRenderProps = NodeRenderProps | LinkRenderProps;

  export interface NodeRenderProps {
    type: "node";
    nodeId: string;
    nodeName: string;
    /**
     * The larger of the incoming and outgoing weights, which is the weight the node is drawn with.
     */
    nodeValue: number;
    incomingValue: number;
    outgoingValue: number;
    /**
     * The sum of the weights of all visible links in the chart.
     */
    totalValue: number;
  }

  export interface LinkRenderProps {
    type: "link";
    linkId?: string;
    fromId: string;
    fromName: string;
    toId: string;
    toName: string;
    linkValue: number;
    /**
     * The sum of the weights of all visible links in the chart.
     */
    totalValue: number;
  }

  export type NodeTitleRenderProps = NodeDescriptionRenderProps;
  export interface NodeDescriptionRenderProps {
    nodeId: string;
    nodeName: string;
    nodeValue: number;
    totalValue: number;
  }

  export type TooltipDetail = CoreTypes.BaseTooltipDetail;

  export type LegendOptions = CoreTypes.BaseLegendOptions;

  export type FilterOptions = CoreTypes.BaseFilterOptions;

  export type NoDataOptions = CoreTypes.BaseNoDataOptions;
}
