// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import type Highcharts from "highcharts";

import { KeyCode } from "@cloudscape-design/component-toolkit/internal";

import * as Styles from "../../internal/chart-styles";
import { fireNonCancelableEvent } from "../../internal/events";
import AsyncStore from "../../internal/utils/async-store";
import { SafeChart } from "../../internal/utils/highcharts";
import { SVGRendererSingle } from "../../internal/utils/renderer-utils";
import {
  canZoomInto,
  INACTIVE_ZOOM_STATE,
  isZooming,
  ZoomAnnouncement,
  ZoomCancelReason,
  ZoomEffect,
  ZoomEvent,
  ZoomFocusTarget,
  ZoomPress,
  zoomReducer,
  ZoomState,
} from "../chart-zoom/zoom-state-machine";
import { createStopMapper, findNearestIndex, getCursorStops, getPageStep } from "../chart-zoom/zoom-utils";
import { getFormatter } from "../formatters";
import { CoreChartProps, Rect } from "../interfaces";
import { isInsidePlot } from "../utils";
import { ChartExtraContext } from "./chart-extra-context";

import styles from "../styles.css.js";
import testClasses from "../test-classes/styles.css.js";

// The reactive state is used to propagate changes to the zoom controls and announcer components.
export interface ReactiveZoomState {
  zoomed: boolean;
  zooming: boolean;
  canZoom: boolean;
  announcement: string;
  // Changes with every announcement. The live region is keyed by it, so that an announcement repeating the previous
  // text, like setting the same start point twice, is announced again.
  announcementKey: number;
}

export interface ChartExtraZoomHandlers {
  onHideTooltip(): void;
}

export interface FocusableControl {
  focus(): void;
}

interface ZoomExtremes {
  min: number;
  max: number;
}

// Chart helper that implements zooming into a range of the first x-axis.
export class ChartExtraZoom extends AsyncStore<ReactiveZoomState> {
  private context: ChartExtraContext;
  private handlers: ChartExtraZoomHandlers;
  private interaction: ZoomState = INACTIVE_ZOOM_STATE;
  private localExtremes: null | ZoomExtremes = null;
  private values: number[] = [];
  private halfGroupWidth = 0;
  // A press that sets a zoom boundary, or a drag that selects a range, is followed by a chart click, which can arrive
  // after zoom mode has ended. The pointer stays locked until that click, so that it does not pin a tooltip or reach
  // the consumer's click handler.
  private pressClickPending = false;
  private container: null | HTMLElement = null;
  // Only the line moves, as screen readers keep their focus box where the focused cursor was when it got the focus.
  private cursorElement: null | HTMLElement = null;
  private cursorLineElement: null | HTMLElement = null;
  private controlsElement: null | HTMLElement = null;
  private zoomButton: null | FocusableControl = null;
  private resetButton: null | FocusableControl = null;
  private rangeBorders = new SVGRendererSingle();
  private selectionBand = new SVGRendererSingle();
  private selectionStart = new SVGRendererSingle();
  private selectionEnd = new SVGRendererSingle();

  constructor(context: ChartExtraContext, handlers: ChartExtraZoomHandlers) {
    super({
      zooming: false,
      zoomed: false,
      canZoom: true,
      announcement: "",
      announcementKey: 0,
    });
    this.context = context;
    this.handlers = handlers;
  }

  public get pointerLocked() {
    return isZooming(this.interaction) || this.pressClickPending;
  }

  public setCursor = (element: null | HTMLElement) => {
    this.cursorElement = element;
  };

  public setCursorLine = (element: null | HTMLElement) => {
    this.cursorLineElement = element;
  };

  public setControls = (element: null | HTMLElement) => {
    this.controlsElement = element;
  };

  public setZoomButton = (button: null | FocusableControl) => {
    this.zoomButton = button;
  };

  public setResetButton = (button: null | FocusableControl) => {
    this.resetButton = button;
  };

  public onChartLoad = (chart: SafeChart) => {
    if (!chart.container) {
      return;
    }
    this.container = chart.container;
    this.container.addEventListener("pointerdown", this.onPlotPointerDown);
    this.container.addEventListener("pointermove", this.onPlotPointerMove);
    this.container.addEventListener("click", this.onContainerClick);
    this.container.addEventListener("lostpointercapture", this.onContainerLostPointerCapture);
    this.container.ownerDocument.addEventListener("pointerup", this.onDocumentPointerUp);
    this.container.ownerDocument.addEventListener("pointercancel", this.onDocumentPointerCancel);
  };

  public onChartRender = () => {
    const previousValues = this.values;
    const chart = this.context.chart();
    this.reconcile(chart);
    if (!this.enabled) {
      this.applyTouchAction(chart);
      return;
    }
    this.updateValues();
    const stopMapper = createStopMapper(previousValues, this.values);
    this.dispatch({ type: "rendered", stopMapper });
    this.updateCanZoom();
    this.applyTouchAction(chart);
  };

  public onChartDestroy = () => {
    const container = this.container;
    container?.removeEventListener("pointerdown", this.onPlotPointerDown);
    container?.removeEventListener("pointermove", this.onPlotPointerMove);
    container?.removeEventListener("click", this.onContainerClick);
    container?.removeEventListener("lostpointercapture", this.onContainerLostPointerCapture);
    container?.ownerDocument.removeEventListener("pointerup", this.onDocumentPointerUp);
    container?.ownerDocument.removeEventListener("pointercancel", this.onDocumentPointerCancel);
    this.container = null;
    this.rangeBorders.destroy();
    this.selectionBand.destroy();
    this.selectionStart.destroy();
    this.selectionEnd.destroy();
  };

  // Called when the zoom settings or the controlled zoom range change.
  public onZoomPropsChange = () => {
    const chart = this.context.chartOrNull;
    if (!this.enabled) {
      this.localExtremes = null;
      this.interaction = INACTIVE_ZOOM_STATE;
      this.pressClickPending = false;
      this.hideOverlay();
      this.setCommon({ zooming: false });
    }
    if (chart) {
      this.reconcile(chart);
      if (this.enabled) {
        this.updateValues();
        this.updateCanZoom();
      }
      this.applyTouchAction(chart);
    }
  };

  public enterZoomMode = () => {
    if (!this.enabled || isZooming(this.interaction)) {
      return;
    }
    this.dispatch({ type: "enter" });
  };

  public exitZoomMode = (reason: ZoomCancelReason) => {
    this.dispatch({ type: "cancel", reason });
  };

  public resetZoom = () => {
    if (this.getExtremes()) {
      // The chart cannot reset a controlled range on its own: it asks the consumer to show the full range.
      if (!this.controlled) {
        this.localExtremes = null;
        this.applyExtremes(this.context.chart());
      }
      this.announce(this.labels.zoomResetAnnouncementText ?? "");
      fireNonCancelableEvent(this.context.handlers.onZoomRangeChange, { zoomRange: null });
    }
    // The Reset button goes away with the range, so the focus moves on before that happens.
    this.moveFocus("zoomButton");
  };

  public onCursorKeyDown = (event: React.KeyboardEvent) => {
    const xAxis = this.xAxis;
    const mode = this.interaction.mode;
    if (!xAxis || mode.type === "inactive") {
      return;
    }
    const { cursorIndex } = mode;
    const vertical = !isXAxisHorizontal(xAxis);
    const pageStop = getPageStep(this.values.length);
    const arrowStop = isPixelForward(xAxis, this.values) ? 1 : -1;
    let handled = true;
    switch (event.keyCode) {
      case vertical ? KeyCode.up : KeyCode.left:
        this.dispatch({ type: "move", index: cursorIndex - arrowStop });
        break;
      case vertical ? KeyCode.down : KeyCode.right:
        this.dispatch({ type: "move", index: cursorIndex + arrowStop });
        break;
      case KeyCode.pageUp:
        this.dispatch({ type: "move", index: cursorIndex - pageStop });
        break;
      case KeyCode.pageDown:
        this.dispatch({ type: "move", index: cursorIndex + pageStop });
        break;
      case KeyCode.home:
        this.dispatch({ type: "move", index: 0 });
        break;
      case KeyCode.end:
        this.dispatch({ type: "move", index: this.values.length - 1 });
        break;
      case KeyCode.enter:
      case KeyCode.space:
        this.dispatch({ type: "commit" });
        break;
      case KeyCode.escape:
        event.stopPropagation();
        this.exitZoomMode("escape");
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
    }
  };

  public onBlur = (event: React.FocusEvent) => {
    if (!this.isFocusWithinZoom(event.relatedTarget)) {
      this.exitZoomMode("blur");
    }
  };

  private updateCanZoom() {
    const canZoom = canZoomInto(this.values.length);
    if (canZoom !== this.get().canZoom) {
      this.setCommon({ canZoom });
    }
  }

  private isFocusWithinZoom(target: EventTarget | null) {
    return target instanceof Node && (target === this.cursorElement || !!this.controlsElement?.contains(target));
  }

  private get enabled() {
    return this.context.settings.zoomEnabled;
  }

  private get labels() {
    return this.context.settings.labels;
  }

  private get xAxis(): null | Highcharts.Axis {
    return this.context.chartOrNull?.xAxis?.[0] ?? null;
  }

  private get controlled() {
    return this.context.state.zoomRange !== undefined;
  }

  private getExtremes(): null | ZoomExtremes {
    if (!this.enabled) {
      return null;
    }
    return this.controlled ? extremesFromRange(this.context.state.zoomRange) : this.localExtremes;
  }

  // Applies the zoom range to the chart and draws it. Runs on every chart render, and once more after a zoom prop
  // change, when the context holds the new range.
  private reconcile(chart: SafeChart) {
    this.applyExtremes(chart);
    this.drawRange(chart);
  }

  // Touch drags along the x-axis select a zoom range, so only panning across it and pinch-zoom are left to the browser.
  // Highcharts sets "none" when it follows touch moves itself, which keeps all touch gestures on the chart already.
  private applyTouchAction(chart: SafeChart) {
    const style = chart.container.style;
    const xAxis = chart.xAxis?.[0];
    const canDrag = this.enabled && canZoomInto(this.values.length);
    if (canDrag && xAxis && style.touchAction !== "none") {
      style.touchAction = isXAxisHorizontal(xAxis) ? "pan-y pinch-zoom" : "pan-x pinch-zoom";
    } else if (!canDrag && style.touchAction.endsWith("pinch-zoom")) {
      style.touchAction = String(chart.options.chart?.style?.["touch-action"] ?? "manipulation");
    }
  }

  // The range is applied imperatively: Highcharts keeps the extremes set with setExtremes through chart updates,
  // and falls back to the min and max declared in the axis options when they are cleared. The axis is only
  // updated when its range differs, so the redraw it causes does not update it again. Extremes the zoom did not
  // apply are left to the consumer.
  private applyExtremes(chart: SafeChart) {
    const extremes = this.getExtremes();
    const xAxis = chart.xAxis?.[0];
    if (xAxis) {
      const { userMin, userMax } = xAxis.getExtremes();
      if (extremes && (userMin !== extremes.min || userMax !== extremes.max)) {
        xAxis.setExtremes(extremes.min, extremes.max, true, false);
      } else if (!extremes && this.get().zoomed && (userMin !== undefined || userMax !== undefined)) {
        xAxis.setExtremes(undefined, undefined, true, false);
      }
    }
    if (!!extremes !== this.get().zoomed) {
      this.setCommon({ zoomed: !!extremes });
    }
  }

  private updateValues() {
    this.values = getCursorStops(this.context.derived, this.xAxis);
    this.halfGroupWidth = this.xAxis ? getGroupWidth(this.xAxis) / 2 : 0;
  }

  private getSelectionEdges(anchorValue: number, cursorValue: number): [number, number] {
    const padding = anchorValue <= cursorValue ? this.halfGroupWidth : -this.halfGroupWidth;
    return [anchorValue - padding, cursorValue + padding];
  }

  private formatValue(value: number): string {
    return getFormatter(this.xAxis ?? undefined)(value);
  }

  private announce(text: string) {
    this.setCommon({ announcement: text, announcementKey: this.get().announcementKey + 1 });
  }

  private setCommon(update: Partial<ReactiveZoomState>) {
    this.set((state) => ({ ...state, ...update }));
  }

  private dispatch(event: ZoomEvent) {
    const previous = this.interaction;
    const { state, effects } = zoomReducer(previous, event, { valuesCount: this.values.length });
    if (state === previous && effects.length === 0) {
      return;
    }
    this.interaction = state;
    if (isZooming(state) !== isZooming(previous)) {
      this.setCommon({ zooming: isZooming(state) });
      if (isZooming(state)) {
        this.handlers.onHideTooltip();
      }
    }
    for (const effect of effects) {
      this.runEffect(effect);
    }
    this.syncOverlay();
    // The focus moves last, once the overlay shows the cursor at its position.
    for (const effect of effects) {
      if (effect.type === "focus") {
        this.moveFocus(effect.target);
      }
    }
  }

  private moveFocus(target: ZoomFocusTarget) {
    switch (target) {
      case "cursor":
        this.cursorElement?.focus();
        break;
      case "zoomButton":
        this.zoomButton?.focus();
        break;
      case "resetButton":
        this.resetButton?.focus();
        break;
    }
  }

  private runEffect(effect: ZoomEffect) {
    switch (effect.type) {
      case "announce":
        this.announce(this.describeAnnouncement(effect.announcement));
        break;
      case "applyZoom": {
        const values = this.values;
        const fromValue = values[effect.fromIndex];
        const toValue = values[effect.toIndex];
        if (fromValue === undefined || toValue === undefined) {
          break;
        }
        const min = Math.min(fromValue, toValue);
        const max = Math.max(fromValue, toValue);
        this.announce(
          this.labels.zoomRangeChangeAnnouncementText?.(this.formatValue(min), this.formatValue(max)) ?? "",
        );
        if (!this.controlled) {
          this.localExtremes = { min, max };
          this.applyExtremes(this.context.chart());
        }
        fireNonCancelableEvent(this.context.handlers.onZoomRangeChange, {
          zoomRange: { x: { startValue: min, endValue: max } },
        });
        break;
      }
      case "dragStart":
        this.pressClickPending = true;
        this.handlers.onHideTooltip();
        break;
    }
  }

  private describeAnnouncement(announcement: ZoomAnnouncement): string {
    const values = this.values;
    switch (announcement.type) {
      case "zoomModeEntered":
        return this.labels.zoomModeEnteredAnnouncementText?.(this.formatValue(values[announcement.index])) ?? "";
      case "startPointSet":
        return this.labels.zoomStartPointAnnouncementText?.(this.formatValue(values[announcement.index])) ?? "";
      case "zoomModeExited":
        return this.labels.zoomModeExitedAnnouncementText ?? "";
    }
  }

  // Marks the zoomed range with a border at each end of the plot.
  private drawRange(chart: SafeChart) {
    const extremes = this.getExtremes();
    const xAxis = chart.xAxis?.[0];
    // Hiding first destroys elements that belong to a chart instance Highcharts has replaced, so that they are drawn
    // again on the current one, like the tooltip cursor.
    this.rangeBorders.hide();
    if (!extremes || !xAxis) {
      return;
    }
    const { plotLeft, plotTop, plotWidth, plotHeight } = chart;
    const right = plotLeft + plotWidth;
    const bottom = plotTop + plotHeight;
    this.rangeBorders.path(chart.renderer, {
      ...Styles.zoomRangeBorders,
      d: isXAxisHorizontal(xAxis)
        ? `M ${plotLeft} ${plotTop} L ${plotLeft} ${bottom} M ${right} ${plotTop} L ${right} ${bottom}`
        : `M ${plotLeft} ${plotTop} L ${right} ${plotTop} M ${plotLeft} ${bottom} L ${right} ${bottom}`,
      class: testClasses["zoom-range-borders"],
    });
  }

  private syncOverlay() {
    const chart = this.context.chartOrNull as null | Highcharts.Chart;
    const xAxis = this.xAxis;
    const values = this.values;
    const { mode, press } = this.interaction;
    const drag = press?.dragging ? press : null;
    if (!chart || !xAxis || mode.type === "inactive") {
      this.hideOverlay();
      if (chart && xAxis && drag) {
        const edges = this.getSelectionEdges(values[drag.startIndex], values[drag.currentIndex]);
        this.drawSelection(chart, xAxis, edges);
        this.selectionEnd.rect(chart.renderer, {
          ...Styles.zoomSelectionDivider,
          ...getDividerRect(chart, xAxis, edges[1]),
          class: testClasses["zoom-selection-end"],
        });
      }
      return;
    }
    const origin = { left: chart.container.offsetLeft, top: chart.container.offsetTop };
    const cursorValue = values[drag ? drag.currentIndex : mode.cursorIndex];
    const anchorIndex = drag ? drag.startIndex : mode.type === "pendingSecondInput" ? mode.startIndex : null;
    const anchorValue = anchorIndex === null ? null : values[anchorIndex];
    const plot = { x: chart.plotLeft, y: chart.plotTop, width: chart.plotWidth, height: chart.plotHeight };
    applyRect(this.cursorElement, plot, origin);
    const edges = anchorValue === null ? null : this.getSelectionEdges(anchorValue, cursorValue);
    const coversGroup = !edges && this.halfGroupWidth > 0;
    const cursorRect = coversGroup
      ? getBandRect(chart, xAxis, ...this.getSelectionEdges(cursorValue, cursorValue))
      : getDividerRect(chart, xAxis, edges ? edges[1] : cursorValue);
    this.cursorLineElement?.classList.toggle(styles["chart-zoom-cursor-group"], coversGroup);
    this.cursorLineElement?.classList.toggle(
      styles["chart-zoom-cursor-group-inverted"],
      coversGroup && !isXAxisHorizontal(xAxis),
    );
    applyRect(this.cursorLineElement, cursorRect, { left: -plot.x, top: -plot.y });
    this.drawSelection(chart, xAxis, edges);
    const cursor = this.cursorElement;
    if (cursor) {
      cursor.setAttribute("aria-valuemin", `${values[0]}`);
      cursor.setAttribute("aria-valuemax", `${values[values.length - 1]}`);
      cursor.setAttribute("aria-valuenow", `${cursorValue}`);
      cursor.setAttribute(
        "aria-valuetext",
        anchorValue === null
          ? this.formatValue(cursorValue)
          : (this.labels.zoomSelectionAnnouncementText?.(
              this.formatValue(anchorValue),
              this.formatValue(cursorValue),
            ) ?? ""),
      );
    }
  }

  private drawSelection(chart: Highcharts.Chart, xAxis: Highcharts.Axis, edges: null | [number, number]) {
    this.selectionBand.hide();
    this.selectionStart.hide();
    if (!edges) {
      return;
    }
    const [selectionStart, selectionEnd] = edges;
    this.selectionBand.rect(chart.renderer, {
      ...Styles.zoomSelectionBand,
      ...getBandRect(chart, xAxis, selectionStart, selectionEnd),
      class: testClasses["zoom-selection"],
    });
    this.selectionStart.rect(chart.renderer, {
      ...Styles.zoomSelectionDivider,
      ...getDividerRect(chart, xAxis, selectionStart),
      class: testClasses["zoom-selection-start"],
    });
  }

  private hideOverlay() {
    this.selectionBand.hide();
    this.selectionStart.hide();
    this.selectionEnd.hide();
    for (const element of [this.cursorElement, this.cursorLineElement]) {
      if (element) {
        element.style.visibility = "hidden";
      }
    }
  }

  private onPlotPointerDown = (event: PointerEvent) => {
    this.pressClickPending = false;
    const values = this.values;
    if (!this.enabled || !canZoomInto(values.length) || (event.pointerType === "mouse" && event.button)) {
      return;
    }
    const chart = this.context.chart();
    const xAxis = chart.xAxis[0];
    const { chartX, chartY } = chart.pointer.normalize(event);
    if (!isInsidePlot(chart as Highcharts.Chart, chartX, chartY)) {
      return;
    }
    this.dispatch({
      type: "pressStart",
      pointerType: event.pointerType,
      clientX: event.clientX,
      clientY: event.clientY,
      index: findStopAtPointer(values, xAxis, chartX, chartY),
    });
    if (isZooming(this.interaction)) {
      this.pressClickPending = true;
      event.preventDefault();
    }
  };

  private onPlotPointerMove = (event: PointerEvent) => {
    const press = this.interaction.press;
    if (press) {
      this.dispatch({
        type: "pressMove",
        clientX: event.clientX,
        clientY: event.clientY,
        index: this.findStopAtEvent(event),
      });
      if (!press.dragging && this.interaction.press?.dragging) {
        this.context.chart().container.setPointerCapture(event.pointerId);
      }
      return;
    }
    if (!isZooming(this.interaction)) {
      return;
    }
    const chart = this.context.chartOrNull;
    const xAxis = this.xAxis;
    const values = this.values;
    if (!chart || !xAxis) {
      return;
    }
    const { chartX, chartY } = chart.pointer.normalize(event);
    if (isInsidePlot(chart as Highcharts.Chart, chartX, chartY)) {
      this.dispatch({ type: "move", index: findStopAtPointer(values, xAxis, chartX, chartY) });
    }
  };

  private onContainerClick = () => {
    this.pressClickPending = false;
  };

  private onContainerLostPointerCapture = (event: PointerEvent) => {
    const press = this.interaction.press;
    if (event.target === this.container && press) {
      this.endPress(press, press.currentIndex);
    }
  };

  private findStopAtEvent(event: PointerEvent) {
    const chart = this.context.chart();
    const { chartX, chartY } = chart.pointer.normalize(event);
    return findStopAtPointer(this.values, chart.xAxis[0], chartX, chartY);
  }

  private onDocumentPointerUp = (event: PointerEvent) => {
    if (!(event.target instanceof Node && this.container?.contains(event.target))) {
      this.pressClickPending = false;
    }
    const press = this.interaction.press;
    if (press) {
      this.endPress(press, this.findStopAtEvent(event));
    }
  };

  private endPress(press: ZoomPress, index: number) {
    // Browsers follow a mouse or pen drag with a click, so the pointer is only released early after a touch drag.
    if (press.dragging && press.pointerType === "touch") {
      this.pressClickPending = false;
    }
    this.dispatch({ type: "pressEnd", index });
  }

  private onDocumentPointerCancel = () => {
    this.pressClickPending = false;
    this.dispatch({ type: "pressCancel" });
  };
}

function extremesFromRange(zoomRange: undefined | null | CoreChartProps.ZoomRange): null | ZoomExtremes {
  const x = zoomRange?.x;
  return x ? { min: Math.min(x.startValue, x.endValue), max: Math.max(x.startValue, x.endValue) } : null;
}

function isXAxisHorizontal(xAxis: Pick<Highcharts.Axis, "horiz">): boolean {
  return xAxis.horiz !== false;
}

function findStopAtPointer(values: readonly number[], xAxis: Highcharts.Axis, chartX: number, chartY: number): number {
  const pixel = isXAxisHorizontal(xAxis) ? chartX : chartY;
  const index = findNearestIndex(values, xAxis.toValue(pixel, false));
  if (xAxis.options.type !== "logarithmic") {
    return index;
  }
  const distance = (i: number) => Math.abs(valueToPixel(xAxis, values[i]) - pixel);
  let nearest = index;
  for (const candidate of [index - 1, index + 1]) {
    if (candidate >= 0 && candidate < values.length && distance(candidate) < distance(nearest)) {
      nearest = candidate;
    }
  }
  return nearest;
}

function valueToPixel(xAxis: Highcharts.Axis, value: number): number {
  return xAxis.toPixels(value, false);
}

function isPixelForward(xAxis: Highcharts.Axis, values: readonly number[]): boolean {
  if (values.length < 2) {
    return true;
  }
  return valueToPixel(xAxis, values[values.length - 1]) >= valueToPixel(xAxis, values[0]);
}

function getDividerRect(chart: SafeChart, xAxis: Highcharts.Axis, value: number): Rect {
  const pixel = valueToPixel(xAxis, value);
  return isXAxisHorizontal(xAxis)
    ? {
        x: pixel - Styles.zoomDividerThickness / 2,
        y: chart.plotTop,
        width: Styles.zoomDividerThickness,
        height: chart.plotHeight,
      }
    : {
        x: chart.plotLeft,
        y: pixel - Styles.zoomDividerThickness / 2,
        width: chart.plotWidth,
        height: Styles.zoomDividerThickness,
      };
}

function getBandRect(chart: SafeChart, xAxis: Highcharts.Axis, fromValue: number, toValue: number): Rect {
  const fromPixel = valueToPixel(xAxis, fromValue);
  const toPixel = valueToPixel(xAxis, toValue);
  const start = Math.min(fromPixel, toPixel);
  // A range of a single value still needs a visible band, hence the minimum of one pixel.
  const size = Math.max(1, Math.abs(toPixel - fromPixel));
  return isXAxisHorizontal(xAxis)
    ? { x: start, y: chart.plotTop, width: size, height: chart.plotHeight }
    : { x: chart.plotLeft, y: start, width: chart.plotWidth, height: size };
}

interface OverlayOrigin {
  left: number;
  top: number;
}

function applyRect(element: null | HTMLElement, rect: Rect, origin: OverlayOrigin) {
  if (!element) {
    return;
  }
  element.style.visibility = "visible";
  element.style.left = `${origin.left + rect.x}px`;
  element.style.top = `${origin.top + rect.y}px`;
  element.style.width = `${rect.width}px`;
  element.style.height = `${rect.height}px`;
}

function getGroupWidth(xAxis: Highcharts.Axis): number {
  const visibleSeries = xAxis.series.filter((series) => series.visible);
  if (!visibleSeries.some((series) => COLUMN_SERIES_TYPES.has(series.type)) || xAxis.options.type === "logarithmic") {
    return 0;
  }
  // A category axis places category i at x value i, and Highcharts gives every bar group the whole slot of its
  // category, even when the categories next to it have no data. Other axes size the slot by the closest point spacing.
  return xAxis.options.type === "category" ? 1 : getClosestPointSpacing(visibleSeries);
}

function getClosestPointSpacing(series: readonly Highcharts.Series[]): number {
  let closest = Infinity;
  for (const { points } of series) {
    for (let i = 1; i < points.length; i++) {
      const distance = points[i].x - points[i - 1].x;
      if (distance > 0) {
        closest = Math.min(closest, distance);
      }
    }
  }
  return Number.isFinite(closest) ? closest : 0;
}

const COLUMN_SERIES_TYPES = new Set(["column", "errorbar"]);
