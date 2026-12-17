// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import type Highcharts from "highcharts";

import * as Styles from "../../internal/chart-styles";
import {
  asSankeyPoint,
  getChartSeries,
  getLinkedSeries,
  getMasterSeries,
  getSankeySeriesNodes,
  getSeriesData,
  isSankeyNodePoint,
  SafeChart,
  SafeSeries,
} from "../../internal/utils/highcharts";
import { getPointId, getSeriesId } from "../utils";
import { ChartExtraContext } from "./chart-extra-context";

const SET_STATE_LOCK = Symbol("awsui-set-state-lock");

type SeriesSetStateWithLock = SafeSeries["setState"] & { [SET_STATE_LOCK]: boolean };
type PointSetStateWithLock = Highcharts.Point["setState"] & { [SET_STATE_LOCK]: boolean };

// Chart helper that mutes Highcharts default highlighting behavior and offers custom methods
// for customized control over series and points highlighting.
export class ChartExtraHighlight {
  private context: ChartExtraContext;
  constructor(context: ChartExtraContext) {
    this.context = context;
  }

  // We keep track of the previously highlighted series and points to recover highlight state if needed.
  // The recover is necessary if the chart was re-rendered while the highlighting is set. For example,
  // when triggered a state update from the consumer-provided tooltip footer action.
  private seriesState = new Map<string, "" | Highcharts.SeriesStateValue>();
  private pointState = new Map<string, Map<string, "" | Highcharts.PointStateValue>>();
  private columnStatesSynced = false;

  public onChartRender() {
    this.columnStatesSynced = false;
    this.overrideStateSetters();
    this.restoreHighlightState();
  }

  // The method highlights specified series or points (by id). It is used when hovering over the legend items.
  public highlightChartItems = (itemIds: readonly string[]) => {
    const itemIdsSet = new Set(itemIds);
    for (const s of getChartSeries(this.context.chart())) {
      // In pie charts it is the points, not series, that are shown in the legend, and can be highlighted.
      if (s.type === "pie") {
        for (const p of getSeriesData(s)) {
          if (itemIdsSet.has(getPointId(p))) {
            this.setPointState(p, "hover");
          }
        }
      }
      // In sankey charts it is the nodes that are shown in the legend. Highlighting a node dims every
      // node and link that the node does not touch.
      else if (s.type === "sankey") {
        for (const node of getSankeySeriesNodes(s)) {
          this.setPointState(node, node.id !== undefined && itemIdsSet.has(node.id) ? "hover" : "inactive");
        }
        for (const link of getSeriesData(s)) {
          const { from, to } = asSankeyPoint(link);
          const linkActive = (from !== undefined && itemIdsSet.has(from)) || (to !== undefined && itemIdsSet.has(to));
          this.setPointState(link, linkActive ? "hover" : "inactive");
        }
      } else {
        const seriesActive = itemIdsSet.has(getSeriesId(s));
        const masterSeriesActive = s.linkedParent ? itemIdsSet.has(getSeriesId(s.linkedParent)) : false;
        this.setSeriesState(s, seriesActive || masterSeriesActive ? "" : "inactive");
      }
    }
    setPlotLinesState(this.context.chart(), (lineId) => itemIdsSet.has(lineId));
  };

  // This method is similar to the above, but it takes a group of points. The cartesian chart points
  // do not have IDs, so we match points and series by their references instead. This is used to control
  // highlight state when chart elements are hovered or focused.
  public highlightChartGroup = (points: readonly Highcharts.Point[]) => {
    const includedPoints = new Set<Highcharts.Point>();
    const includedSeries = new Set<SafeSeries>();
    const includedSeriesIds = new Set<string>();
    points.forEach((point) => {
      includedPoints.add(point);
      getLinkedSeries(point).forEach((s) => {
        includedSeries.add(s);
        includedSeriesIds.add(getSeriesId(s));
      });
    });
    for (const s of getChartSeries(this.context.chart())) {
      this.setSeriesState(s, includedSeries.has(s) ? "" : "inactive");
      // For column series we ensure only one group/stack that matches selected X is highlighted.
      // See: https://github.com/highcharts/highcharts/issues/23076.
      if (s.type === "column") {
        for (const d of getSeriesData(s)) {
          this.setPointState(d, includedPoints.has(d) ? "" : "inactive", !this.columnStatesSynced);
        }
      }
    }
    this.columnStatesSynced = true;
    setPlotLinesState(this.context.chart(), (lineId) => includedSeriesIds.has(lineId));
  };

  // This method is similar to the above, but it takes a single point. This is used for point highlighting
  // in cartesian charts, and for pie chart segments.
  public highlightChartPoint = (point: Highcharts.Point) => {
    const masterSeries = getMasterSeries(point);
    const linkedSeries = new Set(getLinkedSeries(point));
    for (const s of getChartSeries(this.context.chart())) {
      // For pie charts it is important that the hover actions comes last, as otherwise the segment's highlight "halo"
      // is removed whenever any segment is made inactive.
      this.setSeriesState(s, linkedSeries.has(s) ? "hover" : "inactive");
      if (s.type === "pie") {
        for (const d of getSeriesData(s)) {
          this.setPointState(d, "inactive");
        }
        this.setPointState(point, "hover");
      }
      // For sankey charts we dim every node and link other than the hovered one. A hovered link keeps
      // the nodes it connects highlighted, so that the reader can see where the flow goes.
      else if (s.type === "sankey") {
        const activeNodeIds = getActiveSankeyNodeIds(point);
        for (const node of getSankeySeriesNodes(s)) {
          this.setPointState(node, node.id !== undefined && activeNodeIds.has(node.id) ? "hover" : "inactive");
        }
        for (const link of getSeriesData(s)) {
          this.setPointState(link, link === point ? "hover" : "inactive");
        }
      }
      // For column series we ensure only one group/stack that matches selected X is highlighted.
      else if (s.type === "column") {
        for (const d of getSeriesData(s)) {
          this.setPointState(d, d === point ? "hover" : "inactive", !this.columnStatesSynced);
        }
      }
    }
    this.columnStatesSynced = true;
    // Highlight threshold series plot lines.
    setPlotLinesState(this.context.chart(), (lineId) => lineId === getSeriesId(masterSeries));
  };

  // Removes dimmed state from all series and points.
  public clearChartItemsHighlight = () => {
    for (const s of getChartSeries(this.context.chart())) {
      this.setSeriesState(s, "");
      for (const p of getSeriesData(s)) {
        this.setPointState(p, "");
      }
      // Sankey nodes are not part of the series data, so they are cleared separately.
      for (const node of getSankeySeriesNodes(s)) {
        this.setPointState(node, "");
      }
    }
    setPlotLinesState(this.context.chart(), () => true);
  };

  // Makes the specified series active or dimmed.
  private setSeriesState(series: SafeSeries, state: "" | Highcharts.SeriesStateValue) {
    (series.setState as SeriesSetStateWithLock)[SET_STATE_LOCK] = false;
    series.setState(state, false);
    this.updateStoredSeriesState(series, state);
    (series.setState as SeriesSetStateWithLock)[SET_STATE_LOCK] = true;
  }

  // Makes the specified point active or dimmed.
  private setPointState(point: Highcharts.Point, state: "" | Highcharts.PointStateValue, move = true) {
    (point.setState as PointSetStateWithLock)[SET_STATE_LOCK] = false;
    point.setState(state, move);
    this.updateStoredPointState(point, state);
    (point.setState as PointSetStateWithLock)[SET_STATE_LOCK] = true;
  }

  // Restores series and points highlight state after chart's re-render.
  private restoreHighlightState() {
    const inactiveSeriesIds = new Set<string>();
    for (const s of getChartSeries(this.context.chart())) {
      const prevState = this.seriesState.get(getSeriesId(s));
      if (prevState) {
        this.setSeriesState(s, prevState);
      }
      if (prevState === "inactive") {
        inactiveSeriesIds.add(getSeriesId(s));
      }
      for (const p of getSeriesData(s)) {
        const prevState = this.pointState.get(getSeriesId(s))?.get(this.getPointKey(p));
        if (prevState) {
          this.setPointState(p, prevState);
        }
      }
    }
    setPlotLinesState(this.context.chart(), (lineId) => !inactiveSeriesIds.has(lineId));
  }

  private updateStoredSeriesState(series: SafeSeries, state: "" | Highcharts.SeriesStateValue) {
    this.seriesState.set(getSeriesId(series), state);
  }

  private updateStoredPointState(point: Highcharts.Point, state: "" | Highcharts.PointStateValue) {
    const pointStateInSeries = this.pointState.get(getSeriesId(point.series)) ?? new Map();
    pointStateInSeries.set(this.getPointKey(point), state);
    this.pointState.set(getSeriesId(point.series), pointStateInSeries);
  }

  // The points normally don't have ID's or names. In that case, the points are identified by
  // the combination of x and y values. This is only used to restore the highlight state after re-render.
  private getPointKey = (point: Highcharts.Point) => {
    return point.options.id ?? `${point.x}:${point.y ?? "null"}`;
  };

  // We replace `setState` method on Highcharts series and points with a custom implementation, that
  // prevents Highcharts from altering it. Instead, every state change is explicitly done by the helper.
  private overrideStateSetters = () => {
    for (const s of getChartSeries(this.context.chart())) {
      // We ensure the replacement is done only once by assigning a custom property to the function.
      // If the property is present - it means the method was already replaced.
      if ((s.setState as SeriesSetStateWithLock)[SET_STATE_LOCK] === undefined) {
        const original = s.setState;
        // The overridden setState method does nothing unless setState[SET_STATE_LOCK] === false.
        const overridden: SafeSeries["setState"] = (...args) => {
          if ((overridden as SeriesSetStateWithLock)[SET_STATE_LOCK] === false) {
            original.call(s, ...args);
          }
        };
        (overridden as SeriesSetStateWithLock)[SET_STATE_LOCK] = true;
        s.setState = overridden;
      }
      for (const d of [...getSeriesData(s), ...getSankeySeriesNodes(s)]) {
        if ((d.setState as PointSetStateWithLock)[SET_STATE_LOCK] === undefined) {
          const original = d.setState;
          // The overridden setState method does nothing unless setState[SET_STATE_LOCK] === false.
          const overridden: Highcharts.Point["setState"] = (...args) => {
            if ((overridden as PointSetStateWithLock)[SET_STATE_LOCK] === false) {
              original.call(d, ...args);
            }
          };
          (overridden as PointSetStateWithLock)[SET_STATE_LOCK] = true;
          d.setState = overridden;
        }
      }
    }
  };
}

// Returns the ids of the sankey nodes that stay highlighted for the given point: the node itself when a
// node is hovered, and both endpoints when a link is hovered.
function getActiveSankeyNodeIds(point: Highcharts.Point): Set<string> {
  const sankeyPoint = asSankeyPoint(point);
  const nodeIds = isSankeyNodePoint(point) ? [sankeyPoint.id] : [sankeyPoint.from, sankeyPoint.to];
  return new Set(nodeIds.filter((id): id is string => id !== undefined));
}

// The cartesian chart thresholds are represented with invisible series and visible plot lines.
// When the corresponding series are highlighted, we need to make the not matching plot lines dimmed.
function setPlotLinesState(chart: SafeChart, isActive: (lineId: string) => boolean) {
  iteratePlotLines(chart, (lineId, line) =>
    line.svgElem?.attr({ opacity: !isActive(lineId) ? Styles.dimmedPlotLineOpacity : 1 }),
  );
}

function iteratePlotLines(chart: SafeChart, cb: (lineId: string, line: Highcharts.PlotLineOrBand) => void) {
  chart.axes?.forEach((axis) => {
    // The Highcharts `Axis.plotLinesAndBands` API is not covered with TS.
    if ("plotLinesAndBands" in axis && Array.isArray(axis.plotLinesAndBands)) {
      axis.plotLinesAndBands.forEach((line: Highcharts.PlotLineOrBand) => {
        // We explicitly do not touch plot lines that have no ID, assuming those are decorative.
        // Only plot lines that define ID can be dimmed when certain series get highlighted.
        if (line.options.id) {
          cb(line.options.id, line);
        }
      });
    }
  });
}
