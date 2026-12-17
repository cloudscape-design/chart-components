// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import type Highcharts from "highcharts";

import { ChartSeriesMarkerType } from "../internal/components/series-marker";
import { ChartSeriesMarkerStatus } from "../internal/components/series-marker/interfaces";
import {
  asSankeyPoint,
  getChartSeries,
  getPointZone,
  getSeriesData,
  isSankeyNodePoint,
  SafeChart,
  SafePoint,
  SafeSeries,
} from "../internal/utils/highcharts";
import { castArray } from "../internal/utils/utils";
import { getFormatter } from "./formatters";
import { ChartLabels } from "./i18n-utils";
import { CoreChartProps, Rect } from "./interfaces";

export interface LegendItemSpec {
  id: string;
  name: string;
  markerType: ChartSeriesMarkerType;
  color: string;
  visible: boolean;
  isSecondary: boolean;
  status?: ChartSeriesMarkerStatus;
  markerAriaLabel?: string;
}

// The below functions extract unique identifier from series, point, or options. The identifier can be item's ID or name.
// We expect that items requiring referencing (e.g. in order to control their visibility) have the unique identifier defined.
// Otherwise, we return a randomized id that is to ensure no accidental matches.
export function getSeriesId(series: SafeSeries): string {
  return getOptionsId(series.options);
}
export function getPointId(point: SafePoint): string {
  return getOptionsId(point.options);
}
export function getOptionsId(options: { id?: string; name?: string }): string {
  return options.id ?? options.name ?? noIdPlaceholder();
}
function noIdPlaceholder(): string {
  const rand = (Math.random() * 1_000_000).toFixed(0).padStart(6, "0");
  return "awsui-no-id-placeholder-" + rand;
}

// There are more possible values that series.stacking can take, but we only explicitly support "normal".
export function isSeriesStacked(series: SafeSeries) {
  return (series.options as any).stacking === "normal";
}

// The threshold series are custom series, implemented as a combination of line series, and plot lines.
// As Highcharts does not support custom series declaration, we annotate threshold series by using the
// series.custom property. This is then used in our utilities to recognize threshold series, and retrieve
// the associated threshold value.
interface ThresholdOptions<T extends "x-threshold" | "y-threshold"> {
  custom: {
    awsui: {
      type: T;
      threshold: number;
    };
  };
}
export function createThresholdMetadata<T extends "x-threshold" | "y-threshold">(
  type: T,
  value: number,
): ThresholdOptions<T> {
  return { custom: { awsui: { type, threshold: value } } };
}
export function isXThreshold(s: SafeSeries): s is SafeSeries & { options: ThresholdOptions<"x-threshold"> } {
  return typeof s.options.custom === "object" && s.options.custom.awsui?.type === "x-threshold";
}
export function isYThreshold(s: SafeSeries): s is SafeSeries & { options: ThresholdOptions<"y-threshold"> } {
  return typeof s.options.custom === "object" && s.options.custom.awsui?.type === "y-threshold";
}

// We extend bubble series by introducing sizeAxis - which is used to define title and formatter for bubble series size values.
// In case there are multiple such axes - the bubble series can target a specific one by setting sizeAxis to the respective size
// axis id. As there is no such prop in Highcharts series type - we pass it using the custom options object.
export interface BubbleOptions {
  custom: {
    awsui: {
      sizeAxis?: string;
    };
  };
}
export function createBubbleMetadata(options: { sizeAxis?: string }): BubbleOptions {
  return { custom: { awsui: options } };
}
export function getBubbleSeriesSizeAxis(series: SafeSeries): undefined | string {
  const { custom } = series.options as Highcharts.SeriesOptionsType & BubbleOptions;
  return custom?.awsui?.sizeAxis;
}

// The sankey chart shows its nodes in the legend and in the series filter, and lets the user hide them.
// Highcharts only creates a node once a link refers to it, so a hidden node disappears from the chart
// together with its links. We keep the full node list and the unfiltered data flag in the series custom
// options, so that the legend keeps listing hidden nodes, and the no-data state can tell an empty chart
// apart from a fully filtered one.
export interface SankeyOptions {
  custom: {
    awsui: {
      type: "sankey";
      nodes: readonly SankeyLegendNode[];
      hasData: boolean;
    };
  };
}
export interface SankeyLegendNode {
  id: string;
  name: string;
  color: string;
  visible: boolean;
}
export function createSankeyMetadata(options: { nodes: readonly SankeyLegendNode[]; hasData: boolean }): SankeyOptions {
  return { custom: { awsui: { type: "sankey", ...options } } };
}
export function getSankeyMetadata(series: SafeSeries): null | SankeyOptions["custom"]["awsui"] {
  return getSankeyOptionsMetadata(series.options);
}
export function getSankeyOptionsMetadata(options: { custom?: unknown }): null | SankeyOptions["custom"]["awsui"] {
  const { custom } = options as Partial<SankeyOptions>;
  return typeof custom === "object" && custom.awsui?.type === "sankey" ? custom.awsui : null;
}

// Pie and sankey series have no x axis, so the chart hovers, highlights, and navigates their points
// one at a time instead of grouping points that share an x value.
export function isUngroupedSeriesType(type?: string): boolean {
  return type === "pie" || type === "sankey";
}

export function getPointMarkerType(point?: SafePoint): ChartSeriesMarkerType {
  const pointZone = point && getPointZone(point);
  return getSeriesMarkerType(point?.series, pointZone?.dashStyle);
}

export function getSeriesMarkerType(series?: SafeSeries, dashStyle?: Highcharts.DashStyleValue): ChartSeriesMarkerType {
  if (!series) {
    return "large-square";
  }
  const seriesSymbol = "symbol" in series && typeof series.symbol === "string" ? series.symbol : "circle";
  // In Highcharts, dashStyle supports different types of dashes: https://jsfiddle.net/gh/get/library/pure/highcharts/highcharts/tree/master/samples/highcharts/plotoptions/series-dashstyle-all/
  // Return a dashed legend symbol for all of these dashes, excluding the default "Solid" option
  if (
    (dashStyle && dashStyle !== "Solid") ||
    ("dashStyle" in series.options && series.options.dashStyle && series.options.dashStyle !== "Solid")
  ) {
    return "dashed";
  }
  switch (series.type) {
    case "area":
    case "areaspline":
      return "hollow-square";
    case "line":
    case "spline":
      return "line";
    case "scatter":
      switch (seriesSymbol) {
        case "square":
          return "square";
        case "diamond":
          return "diamond";
        case "triangle":
          return "triangle";
        case "triangle-down":
          return "triangle-down";
        case "circle":
        default:
          return "circle";
      }
    case "column":
    case "pie":
      return "large-square";
    case "bubble":
      return "circle";
    case "errorbar":
    default:
      return "large-square";
  }
}

// Highcharts supports color objects to represent gradients and more, but we only support string
// colors in our markers. In case a non-string color is defined, we use black color as as fallback.
export function getSeriesColor(series?: SafeSeries): string {
  return typeof series?.color === "string" ? series.color : "black";
}
export function getPointColor(point?: SafePoint): string {
  const pointZone = point && getPointZone(point);
  const zoneColor = typeof pointZone?.color === "string" ? pointZone.color : undefined;
  const pointColor = typeof point?.color === "string" ? point.color : undefined;
  return zoneColor ?? pointColor ?? "black";
}

// The custom legend implementation does not rely on the Highcharts legend. When Highcharts legend is disabled,
// the chart object does not include information on legend items. Instead, we collect series and pie segments
// using this custom function, respecting Highcharts' showInLegend flag (defined for series only).

// There exists a Highcharts APIs to access legend items, but it is unfortunately not available, when
// Highcharts legend is disabled. Instead, we use this custom method to collect legend items from the chart.
export function getChartLegendItems({
  chart,
  getItemOptions = () => ({}),
  itemMarkerStatusAriaLabel,
}: {
  chart: SafeChart;
  getItemOptions?: CoreChartProps.GetItemOptions;
  itemMarkerStatusAriaLabel?: ChartLabels["itemMarkerLabel"];
}): readonly LegendItemSpec[] {
  const legendItems: LegendItemSpec[] = [];
  const isInverted = chart.inverted ?? false;
  const addSeriesItem = (series: SafeSeries, isSecondary: boolean) => {
    // The pie series is not shown in the legend. Instead, we show pie segments.
    if (series.type === "pie") {
      return;
    }
    // The sankey series is not shown in the legend. Instead, we show its nodes, which we read from the
    // series custom options so that the hidden ones keep their place in the legend.
    const sankey = getSankeyMetadata(series);
    if (sankey) {
      for (const node of sankey.nodes) {
        const status = getItemOptions(node.id).status;
        legendItems.push({
          id: node.id,
          name: node.name,
          markerType: "large-square",
          color: node.color,
          visible: node.visible,
          isSecondary,
          status,
          markerAriaLabel: itemMarkerStatusAriaLabel?.(status),
        });
      }
      return;
    }
    // We only support errorbar series that are linked to other series. Those are not represented separately
    // in the legend, but can be controlled from the outside, using controllable items visibility API.
    if (series.type === "errorbar") {
      return;
    }
    // We respect Highcharts showInLegend option to allow hiding certain series from the legend.
    // The same is not supported for pie chart segments.
    if (series.options.showInLegend !== false) {
      const seriesId = getSeriesId(series);
      const itemProps = getItemOptions(seriesId);
      const status = itemProps.status;
      legendItems.push({
        id: seriesId,
        name: series.name,
        markerType: getSeriesMarkerType(series),
        color: getSeriesColor(series),
        visible: series.visible,
        isSecondary,
        status: status,
        markerAriaLabel: itemMarkerStatusAriaLabel?.(status),
      });
    }
  };
  const addPointItem = (point: SafePoint, isSecondary: boolean) => {
    if (point?.series?.type === "pie") {
      const pointId = getPointId(point);
      legendItems.push({
        id: pointId,
        name: point.name,
        markerType: getSeriesMarkerType(point.series),
        color: getPointColor(point),
        visible: point.visible,
        status: getItemOptions(pointId).status,
        isSecondary,
      });
    }
  };
  for (const s of getChartSeries(chart)) {
    const valueAxis = isInverted ? s.xAxis : s.yAxis;
    const isSecondary = valueAxis?.options?.opposite ?? false;
    addSeriesItem(s, isSecondary);
    getSeriesData(s, { includeHiddenPoints: true }).forEach((p) => addPointItem(p, isSecondary));
  }
  return legendItems;
}

export type LegendItemOptions = Highcharts.SeriesOptionsType | Highcharts.PointOptionsType;

export function getVisibleLegendItems(options: Highcharts.Options) {
  // Highcharts implicitly inverts the chart when its type or any series type is "bar", even if chart.inverted is unset.
  const isInverted =
    options.chart?.inverted === true ||
    options.chart?.type === "bar" ||
    options.series?.some((series) => "type" in series && series.type === "bar") === true;

  const valueAxes = (isInverted ? castArray(options.xAxis) : castArray(options.yAxis)) ?? [];
  const defaultOpposite = valueAxes.length > 0 ? (valueAxes[0].opposite ?? false) : false;

  const primaryAxis = valueAxes.find((a) => !(a.opposite ?? false));
  const secondaryAxis = valueAxes.find((a) => a.opposite === true);

  const primaryItems: LegendItemOptions[] = [];
  const secondaryItems: LegendItemOptions[] = [];
  const addLegendItem = (item: LegendItemOptions) => {
    if (isSecondaryLegendItem(item, isInverted, defaultOpposite, valueAxes)) {
      secondaryItems.push(item);
    } else {
      primaryItems.push(item);
    }
  };

  options.series?.forEach((series) => {
    if (!("type" in series)) {
      return;
    }

    // The pie series is not shown in the legend. Instead, we show pie segments (points).
    if (series.type === "pie") {
      if (Array.isArray(series.data)) {
        series.data.forEach((point) => addLegendItem(point));
      }
      return;
    }
    // The sankey series is not shown in the legend. Instead, we show its nodes.
    const sankey = getSankeyOptionsMetadata(series);
    if (sankey) {
      sankey.nodes.forEach((node) => addLegendItem({ id: node.id, name: node.name }));
      return;
    }
    // We only support errorbar series that are linked to other series. Those are not represented separately
    // in the legend, but can be controlled from the outside, using controllable items visibility API.
    if (series.type === "errorbar") {
      return;
    }
    if (series.showInLegend !== false) {
      addLegendItem(series);
    }
  });

  return { primaryItems, secondaryItems, primaryAxisId: primaryAxis?.id, secondaryAxisId: secondaryAxis?.id };
}

function isSecondaryLegendItem(
  item: LegendItemOptions,
  isInverted: boolean,
  defaultOpposite: boolean,
  valueAxes: Array<{ id?: string; opposite?: boolean }>,
): boolean {
  // Only items that have an associated axis can be considered secondary
  if (item && typeof item === "object" && ("xAxis" in item || "yAxis" in item)) {
    const axisRef = isInverted ? (item.xAxis ?? 0) : (item.yAxis ?? 0);
    // An axis reference can be an index into the axes array or an explicitly passed id
    const valueAxis = typeof axisRef === "number" ? valueAxes[axisRef] : valueAxes.find((a) => a.id === axisRef);
    return valueAxis?.opposite ?? false;
  }
  return defaultOpposite;
}

export function getLegendsProps(
  options: CoreChartProps.ChartOptions,
  legendOptions: CoreChartProps.LegendOptions | undefined,
) {
  // While Highcharts supports more than two axes, this
  // implementation supports at most two, in which case one
  // of them must be set as opposite (secondary).
  const { primaryItems, secondaryItems, primaryAxisId, secondaryAxisId } = getVisibleLegendItems(options);
  return {
    primary:
      primaryItems.length === 0
        ? undefined
        : ({
            isSecondary: false,
            axisId: primaryAxisId,
            title: legendOptions?.title,
            actions: legendOptions?.actions,
            alignment: legendOptions?.position === "side" ? "vertical" : "horizontal",
            horizontalAlignment: secondaryItems.length === 0 ? legendOptions?.horizontalAlignment : "start",
            enableHorizontalScroll: legendOptions?.enableHorizontalScroll,
          } as const),
    secondary:
      secondaryItems.length === 0
        ? undefined
        : ({
            isSecondary: true,
            axisId: secondaryAxisId,
            title: legendOptions?.secondaryLegendTitle,
            actions: legendOptions?.secondaryLegendActions,
            alignment: legendOptions?.position === "side" ? "vertical" : "horizontal",
            horizontalAlignment: "end",
            enableHorizontalScroll: legendOptions?.enableHorizontalScroll,
          } as const),
  };
}

// This function returns coordinates of a rectangle, including the target point.
// There are differences in how the rectangle is computed, but in all cases it is supposed to
// enclose the point's visual representation in the chart, with no extra offsets.
export function getPointRect(point: SafePoint): Rect {
  if (!point.series) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  switch (point.series.type) {
    case "column":
      return getColumnPointRect(point);
    case "errorbar":
      return getErrorBarPointRect(point);
    default:
      return getDefaultPointRect(point);
  }
}

// The group rect is only used for cartesian charts. It returns coordinates of a rectangle,
// which includes all given points, but also stretched vertically or horizontally (in inverted charts)
// to the entire chart's height or width.
export function getGroupRect(points: readonly SafePoint[]): Rect {
  if (points.length === 0 || !points[0].series) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const chart = points[0].series.chart;
  const rects = points.map(getPointRect);
  const [first, ...rest] = rects;
  let minX = first.x,
    minY = first.y,
    maxX = first.x + first.width,
    maxY = first.y + first.height;
  for (const r of rest) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return safeRect(
    chart.inverted
      ? { x: chart.plotLeft, y: minY, width: chart.plotWidth, height: maxY - minY }
      : { x: minX, y: chart.plotTop, width: maxX - minX, height: chart.plotHeight },
  );
}

// We ensure rect width and height are non-zero to ensure its position is calculated correctly in Firefox.
export function safeRect(rect: Rect): Rect {
  return { ...rect, width: Math.max(0.1, rect.width), height: Math.max(0.1, rect.height) };
}

export function getChartAccessibleDescription(chart: SafeChart) {
  return chart.options.lang?.accessibility?.chartContainerLabel ?? "";
}

export function matchSizeAxis(sizeAxis: readonly CoreChartProps.SizeAxisOptions[], series: SafeSeries) {
  return sizeAxis.find((a) => a.id === getBubbleSeriesSizeAxis(series)) ?? sizeAxis[0];
}

export function getPointAccessibleDescription(
  point: SafePoint,
  labels: ChartLabels,
  additionalProps?: {
    sizeAxis?: readonly CoreChartProps.SizeAxisOptions[];
  },
) {
  // The sankey series sits on hidden axes, so it is matched before the cartesian branch below.
  if (point.series.type === "sankey") {
    return getSankeyPointAccessibleDescription(point, labels);
  }
  if (point.series.xAxis && point.series.yAxis) {
    const formattedX = getFormatter(point.series.xAxis)(point.x);
    const formattedY = getFormatter(point.series.yAxis)(point.y);
    let formattedSize = "";
    if (additionalProps?.sizeAxis && point.series.type === "bubble") {
      const matchedSizeAxis = matchSizeAxis(additionalProps.sizeAxis, point.series);
      const size = point.options.z ?? null;
      const sizeFormatter = getFormatter(matchedSizeAxis);
      formattedSize = sizeFormatter(size);
    }
    return `${formattedX} ${formattedY}${formattedSize ? " " + formattedSize : ""}, ${point.series.name}`;
  } else if (point.series.type === "pie") {
    const segmentLabel = labels.chartSegmentLabel ? `${labels.chartSegmentLabel} ` : "";
    return `${segmentLabel}${point.name}, ${point.y}. ${point.series.name}`;
  } else {
    return "";
  }
}

// A sankey node announces its name and total weight. A sankey link announces both of its node names
// and its own weight.
function getSankeyPointAccessibleDescription(point: SafePoint, labels: ChartLabels) {
  const sankeyPoint = asSankeyPoint(point);
  if (isSankeyNodePoint(point)) {
    const nodeLabel = labels.chartNodeLabel ? `${labels.chartNodeLabel} ` : "";
    return `${nodeLabel}${point.name}, ${sankeyPoint.sum ?? 0}. ${point.series.name}`;
  }
  const linkLabel = labels.chartLinkLabel ? `${labels.chartLinkLabel} ` : "";
  const fromName = sankeyPoint.fromNode?.name ?? sankeyPoint.from ?? "";
  const toName = sankeyPoint.toNode?.name ?? sankeyPoint.to ?? "";
  return `${linkLabel}${fromName} - ${toName}, ${sankeyPoint.weight ?? 0}. ${point.series.name}`;
}

export function getGroupAccessibleDescription(group: readonly SafePoint[]) {
  const firstPoint = group[0];
  return getFormatter(firstPoint.series.xAxis)(firstPoint.x);
}

// The area-, line-, or scatter series markers are rendered as single graphic elements,
// and we can use their respective b-boxes to compute rects.
function getDefaultPointRect(point: SafePoint): Rect {
  const chart = point.series.chart;
  if (point.graphic) {
    const box = point.graphic.getBBox();
    return getChartRect(box, chart, false);
  }
  return getPointRectFromCoordinates(point);
}

// The column series graphic elements are rectangles, and they are inverted if the chart is inverted,
// so that rect's width becomes height and vice-versa.
function getColumnPointRect(point: SafePoint): Rect {
  const chart = point.series.chart;
  if (point.graphic) {
    return getChartRect(point.graphic.getBBox(), chart, true);
  }
  return getPointRectFromCoordinates(point);
}

// The errorbar series point rect cannot be computed from the respective graphic element (it gives wrong position).
// Instead, we have to rely on the internal "whiskers" element b-box, which can be inverted, too.
function getErrorBarPointRect(point: SafePoint): Rect {
  const chart = point.series.chart;
  if ("whiskers" in point) {
    return getChartRect((point.whiskers as Highcharts.SVGElement).getBBox(), chart, true);
  }
  return getPointRectFromCoordinates(point);
}

// The point graphic is not present in large charts to optimize performance.
// In that case we compute point rects from their coordinates. We also assume the point
// size is small, and thereby give it 0 width and height, which is alright as there is a
// small offset that we use for focus outline anyways.
// See: https://www.highcharts.com/blog/news/175-highcharts-performance-boost/
function getPointRectFromCoordinates(point: SafePoint) {
  const chart = point.series.chart;
  const plotX = point.plotX ?? 0;
  const plotY = point.plotY ?? 0;
  return getChartRect({ x: plotX, y: plotY, width: 0, height: 0 }, chart, true);
}

function getChartRect(rect: Rect, chart: SafeChart, canBeInverted: boolean): Rect {
  return canBeInverted && chart.inverted
    ? {
        x: chart.plotWidth + chart.plotLeft - (rect.y + rect.height),
        y: chart.plotHeight + chart.plotTop - (rect.x + rect.width),
        width: rect.height,
        height: rect.width,
      }
    : {
        x: chart.plotLeft + rect.x,
        y: chart.plotTop + rect.y,
        width: rect.width,
        height: rect.height,
      };
}

export function isInsidePlot(chart: SafeChart, chartX: number, chartY: number): boolean {
  return (
    chartX >= chart.plotLeft &&
    chartX <= chart.plotLeft + chart.plotWidth &&
    chartY >= chart.plotTop &&
    chartY <= chart.plotTop + chart.plotHeight
  );
}
