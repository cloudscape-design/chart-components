// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { KeyCode } from "@cloudscape-design/component-toolkit/internal";

import "highcharts";
import "highcharts/highcharts-more";
import "@cloudscape-design/components/test-utils/dom";
import { createChartWrapper as getChart, getXExtremes } from "./common";
import { stubPlotGeometry } from "./plot-geometry";
import {
  columnSeries,
  dispatchPointer,
  enterZoomMode,
  findZoomSvg,
  getCursorAttributes,
  getCursorRange,
  getOverlay,
  getSelectedValues,
  getVisibleRange,
  getZoomRangeAffordance,
  isVisible,
  keyboardZoomToIndexes,
  onZoomRangeChange,
  pressCursorKey,
  renderStatefulZoomChart,
  renderZoomChart,
} from "./zoom-test-utils";

import styles from "../../../lib/components/core/styles.selectors.js";

stubPlotGeometry();

afterEach(() => {
  onZoomRangeChange.mockReset();
});

describe("CoreChart: zoom selection, controls", () => {
  test("renders the Zoom button in idle state when zoom is enabled", () => {
    renderZoomChart({ zoom: { enabled: true } });
    expect(getChart().findZoomButton()!.getElement()).toHaveTextContent("Zoom");
    expect(getChart().findZoomButton()!.isDisabled()).toBe(false);
    expect(getChart().findExitZoomButton()).toBe(null);
    expect(getChart().findResetZoomButton()).toBe(null);
  });

  test("hides the built-in buttons with hideZoomControls, keeping the range and the cursor", () => {
    renderZoomChart({
      zoom: { enabled: true, hideZoomControls: true },
      zoomRange: { x: { startValue: 1, endValue: 3 } },
    });
    expect(getXExtremes()).toEqual({ min: 1, max: 3 });
    expect(getChart().findByClassName(styles["chart-zoom-controls"])).toBe(null);
    expect(getChart().findZoomCursor()).not.toBe(null);
  });

  test("the Zoom button toggles zoom mode and keeps its name", () => {
    renderZoomChart({ zoom: { enabled: true } });
    const button = getChart().findZoomButton()!.getElement();
    expect(button).toHaveAttribute("aria-pressed", "false");
    enterZoomMode();
    expect(getChart().findExitZoomButton()!.getElement()).toBe(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveTextContent("Zoom");
    expect(button).not.toHaveAttribute("aria-label");

    getChart().findExitZoomButton()!.click();
    expect(getChart().findExitZoomButton()).toBe(null);
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  test("marks the zoomed range, and clears it with Reset", () => {
    renderZoomChart({ zoom: { enabled: true }, onZoomRangeChange });
    expect(getZoomRangeAffordance().present).toBe(false);

    keyboardZoomToIndexes(1, 3);
    expect(getZoomRangeAffordance().boundaries).toEqual([1, 3]);

    onZoomRangeChange.mockReset();
    getChart().findResetZoomButton()!.click();
    expect(getXExtremes()).toEqual({ min: 0, max: 4 });
    expect(getZoomRangeAffordance().present).toBe(false);
    expect(onZoomRangeChange).toHaveBeenCalledWith(expect.objectContaining({ detail: { zoomRange: null } }));
  });

  test.each([
    { name: "columns", series: columnSeries },
    {
      name: "a line with error bars",
      series: [
        { type: "line" as const, id: "line", name: "Line", data: [10, 20, 30, 25, 40] },
        {
          type: "errorbar" as const,
          linkedTo: "line",
          name: "Error",
          data: [8, 18, 28, 23, 38].map((low) => [low, low + 4]),
        },
      ],
    },
  ])("selects the same range the zoomed chart shows for $name", ({ series }) => {
    renderZoomChart({ zoom: { enabled: true }, series });
    enterZoomMode();
    pressCursorKey(KeyCode.right);
    pressCursorKey(KeyCode.enter);
    pressCursorKey(KeyCode.right, 3);
    const selected = getSelectedValues();
    expect(selected[0]).toBeLessThan(1);
    expect(selected[1]).toBeGreaterThan(3);

    pressCursorKey(KeyCode.enter);
    const zoomed = getVisibleRange();
    expect(selected[0]).toBeCloseTo(zoomed[0]);
    expect(selected[1]).toBeCloseTo(zoomed[1]);
  });

  test("covers the bar with the cursor, then moves the selection edge, reading the bar times", () => {
    renderZoomChart({ zoom: { enabled: true }, series: columnSeries });
    enterZoomMode();
    pressCursorKey(KeyCode.right);
    const cursorLine = getOverlay().cursor.firstElementChild!;
    expect(getCursorRange()).toEqual([expect.closeTo(0.5), expect.closeTo(1.5)]);
    expect(cursorLine).toHaveClass(styles["chart-zoom-cursor-group"]);

    pressCursorKey(KeyCode.enter);
    pressCursorKey(KeyCode.right);
    expect(getCursorRange()).toEqual([expect.closeTo(2.5, 1), expect.closeTo(2.5, 1)]);
    expect(cursorLine).not.toHaveClass(styles["chart-zoom-cursor-group"]);
    expect(getSelectedValues()).toEqual([expect.closeTo(0.5), expect.closeTo(2.5)]);
    expect(getCursorAttributes()).toEqual(
      expect.objectContaining({ now: "2", text: "Selecting zoom range from 1 to 2." }),
    );

    pressCursorKey(KeyCode.left, 2);
    expect(getCursorRange()).toEqual([expect.closeTo(-0.5, 1), expect.closeTo(-0.5, 1)]);
    expect(getSelectedValues()).toEqual([expect.closeTo(-0.5), expect.closeTo(1.5)]);
  });

  test("marks the zoomed columns with borders on the plot edges, past the padding around them", () => {
    renderZoomChart({ zoom: { enabled: true }, series: columnSeries });
    keyboardZoomToIndexes(1, 4);
    const selection = findZoomSvg("zoom-selection")!;
    expect(isVisible(selection)).toBe(false);
    const plotEdges = getVisibleRange();
    const [from, to] = getZoomRangeAffordance().boundaries!;
    expect(from).toBeCloseTo(plotEdges[0]);
    expect(to).toBeCloseTo(plotEdges[1]);
    expect(from).toBeLessThan(1);
    expect(to).toBeGreaterThan(3);
  });

  test("keeps marking the zoomed range while zooming in again", () => {
    renderZoomChart({ zoom: { enabled: true } });
    keyboardZoomToIndexes(1, 3);
    enterZoomMode();
    expect(getChart().findResetZoomButton()).toBe(null);
    expect(getXExtremes()).toEqual({ min: 1, max: 3 });
    expect(getZoomRangeAffordance().boundaries).toEqual([1, 3]);

    pressCursorKey(KeyCode.right);
    pressCursorKey(KeyCode.enter);
    pressCursorKey(KeyCode.right);
    pressCursorKey(KeyCode.enter);
    expect(getZoomRangeAffordance().boundaries).toEqual([2, 3]);
  });

  test("asks the consumer to apply a selected range when the range is controlled", () => {
    renderZoomChart({
      zoom: { enabled: true },
      zoomRange: null,
      onZoomRangeChange,
    });
    keyboardZoomToIndexes(1, 3);
    expect(getXExtremes()).toEqual({ min: 0, max: 4 });
    expect(getChart().findExitZoomButton()).toBe(null);
    expect(onZoomRangeChange).toHaveBeenCalledWith(
      expect.objectContaining({ detail: { zoomRange: { x: { startValue: 1, endValue: 3 } } } }),
    );
  });

  test("re-zooming narrows the range from the visible window", () => {
    renderZoomChart({ zoom: { enabled: true }, onZoomRangeChange });
    keyboardZoomToIndexes(1, 4);
    expect(getXExtremes()).toEqual({ min: 1, max: 4 });

    onZoomRangeChange.mockReset();
    keyboardZoomToIndexes(0, 1);
    expect(getXExtremes()).toEqual({ min: 1, max: 2 });
    expect(onZoomRangeChange).toHaveBeenCalledWith(
      expect.objectContaining({ detail: { zoomRange: { x: { startValue: 1, endValue: 2 } } } }),
    );
  });

  test("Escape during a re-zoom returns to the zoomed state without changing the range", () => {
    renderZoomChart({ zoom: { enabled: true }, onZoomRangeChange });
    keyboardZoomToIndexes(1, 4);

    onZoomRangeChange.mockReset();
    enterZoomMode();
    pressCursorKey(KeyCode.right);
    pressCursorKey(KeyCode.enter);
    pressCursorKey(KeyCode.escape);
    expect(getXExtremes()).toEqual({ min: 1, max: 4 });
    expect(getChart().findResetZoomButton()).not.toBe(null);
    expect(onZoomRangeChange).not.toHaveBeenCalled();
  });

  test("disables the Zoom button once zoomed to the minimum range", () => {
    renderZoomChart({ zoom: { enabled: true } });
    keyboardZoomToIndexes(0, 1);
    expect(getXExtremes()).toEqual({ min: 0, max: 1 });
    expect(getChart().findZoomButton()!.isDisabled()).toBe(true);
    getChart().findResetZoomButton()!.click();
    expect(getChart().findZoomButton()!.isDisabled()).toBe(false);
  });

  test("disables the Zoom button when no point has a value", () => {
    renderZoomChart({
      series: [
        {
          type: "line",
          name: "L1",
          data: [
            { x: 0, y: null },
            { x: 1, y: null },
            { x: 2, y: null },
          ],
        },
      ],
      zoom: { enabled: true },
    });
    expect(getChart().findZoomButton()!.isDisabled()).toBe(true);
  });

  test("disables the Zoom button when no series with data points are visible", () => {
    renderZoomChart({ zoom: { enabled: true }, visibleItems: [] });
    expect(getChart().findZoomButton()!.isDisabled()).toBe(true);
    enterZoomMode();
    expect(getChart().findExitZoomButton()).toBe(null);
  });

  test("resolves the zoom strings from the I18nProvider", () => {
    renderZoomChart({
      zoom: { enabled: true },
      i18nProvider: {
        "[charts]": {
          "i18nStrings.enterZoomModeButtonText": "provider: zoom",
          "i18nStrings.zoomRangeChangeAnnouncementText": "provider: {startValue} to {endValue}",
          "i18nStrings.resetZoomButtonText": "provider: reset",
          "i18nStrings.resetZoomButtonAriaLabel": "provider: reset label",
          "i18nStrings.zoomControlsAriaLabel": "provider: controls",
        },
      },
    });
    expect(getChart().findZoomButton()!.getElement()).toHaveTextContent("provider: zoom");

    enterZoomMode();
    expect(getChart().findExitZoomButton()!.getElement()).toHaveTextContent("provider: zoom");

    pressCursorKey(KeyCode.right);
    pressCursorKey(KeyCode.enter);
    pressCursorKey(KeyCode.right, 2);
    pressCursorKey(KeyCode.enter);
    expect(getChart().getElement()).toHaveTextContent("provider: 1 to 3");
    const resetButton = getChart().findResetZoomButton()!.getElement();
    expect(resetButton).toHaveTextContent("provider: reset");
    expect(resetButton).toHaveAttribute("aria-label", "provider: reset label");
    expect(resetButton.closest('[role="region"]')).toHaveAttribute("aria-label", "provider: controls");
  });

  test("falls back to empty strings without I18nProvider messages", () => {
    renderZoomChart({ zoom: { enabled: true }, zoomRange: { x: { startValue: 1, endValue: 3 } }, i18nProvider: {} });
    const resetButton = getChart().findResetZoomButton()!.getElement();
    expect(resetButton.textContent).toBe("");
    expect(resetButton.closest('[role="region"]')!.getAttribute("aria-label") ?? "").toBe("");
  });
});
describe("CoreChart: zoom selection, focus and keyboard containment", () => {
  test.each([
    { name: "an uncontrolled zoom", stateful: false, zoomTo: [1, 3], zoomRange: undefined },
    {
      name: "an uncontrolled zoom to the minimum range",
      stateful: false,
      zoomTo: [0, 1],
      zoomRange: undefined,
    },
    {
      name: "a controlled zoom",
      stateful: true,
      zoomTo: null,
      zoomRange: { x: { startValue: 1, endValue: 3 } },
    },
  ] as const)("moves focus when Reset is pressed after $name", ({ stateful, zoomTo, zoomRange }) => {
    const props = { zoom: { enabled: true }, zoomRange, onZoomRangeChange };
    if (stateful) {
      renderStatefulZoomChart({ ...props, visibleItems: ["Requests"] });
    } else {
      renderZoomChart(props);
    }
    if (zoomTo) {
      keyboardZoomToIndexes(zoomTo[0], zoomTo[1]);
    }
    getChart().findResetZoomButton()!.focus();
    getChart().findResetZoomButton()!.click();
    expect(document.activeElement).toBe(getChart().findZoomButton()!.getElement());
  });

  test("marks the keys the cursor handles as handled, and keeps Escape from reaching the page", () => {
    renderZoomChart({ zoom: { enabled: true } });
    const onPageKeyDown = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    document.addEventListener("keydown", onPageKeyDown);
    try {
      enterZoomMode();
      for (const keyCode of [KeyCode.right, KeyCode.pageUp, KeyCode.end, KeyCode.enter]) {
        pressCursorKey(keyCode);
      }
      expect(onPageKeyDown.mock.results.map((result) => result.value)).toEqual([true, true, true, true]);

      pressCursorKey(KeyCode.escape);
      expect(onPageKeyDown).toHaveBeenCalledTimes(4);

      enterZoomMode();
      pressCursorKey(KeyCode.tab);
      expect(onPageKeyDown).toHaveBeenCalledTimes(5);
      expect(onPageKeyDown.mock.results[4].value).toBe(false);
    } finally {
      document.removeEventListener("keydown", onPageKeyDown);
    }
  });

  test("ignores the release of a press after the chart unmounts", () => {
    renderZoomChart({ zoom: { enabled: true }, onZoomRangeChange });
    enterZoomMode();
    pressCursorKey(KeyCode.right);
    pressCursorKey(KeyCode.enter);
    dispatchPointer("pointerdown", 3);
    cleanup();
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
    expect(onZoomRangeChange).not.toHaveBeenCalled();
  });
});
