// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { act } from "react";
import { waitFor } from "@testing-library/react";
import highcharts from "highcharts";
import { vi } from "vitest";

import testClasses from "../../../lib/components/core/test-classes/styles.selectors";
import { CoreChartProps } from "../../../lib/components/internal-do-not-use/core-chart";
import { createChartWrapper, renderChart } from "./common";
import { HighchartsTestHelper } from "./highcharts-utils";
import { stubPlotGeometry } from "./plot-geometry";

const hc = new HighchartsTestHelper(highcharts);

stubPlotGeometry();

function hoverTooltip() {
  const tooltipElement = createChartWrapper().findTooltip()!.getElement();
  tooltipElement.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, cancelable: true }));
}
function leaveTooltip() {
  const tooltipElement = createChartWrapper().findTooltip()!.getElement();
  tooltipElement.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, cancelable: true }));
}
// We set pageX, and pageY because Highcharts relies on these readonly event properties in chart.pointer.normalize();
function createMouseMoveEvent({ pageX, pageY }: { pageX: number; pageY: number }) {
  const event = new MouseEvent("mousemove", { clientX: 0, clientY: 0, bubbles: true, cancelable: true });
  Object.defineProperty(event, "pageX", {
    get() {
      return pageX;
    },
  });
  Object.defineProperty(event, "pageY", {
    get() {
      return pageY;
    },
  });
  return event;
}
function mockPointCoordinates() {
  hc.getChart().series.forEach((s, sIndex) => {
    s.points.forEach((p) => {
      p.plotX = 0;
      p.plotY = 1 + sIndex;
    });
  });
}

const data = [
  { name: "P1", y: 10 },
  { name: "P2", y: 30 },
  { name: "P3", y: 60 },
];

const pieSeries: Highcharts.SeriesOptionsType[] = [
  {
    type: "pie",
    name: "Pie series",
    data,
  },
];

const lineSeries: Highcharts.SeriesOptionsType[] = [
  {
    type: "line",
    name: "Line series 1",
    data: [
      { x: 1, y: 11 },
      { x: 2, y: 12 },
      { x: 3, y: 13 },
    ],
  },
  {
    type: "line",
    name: "Line series 2",
    data: [
      { x: 1, y: 21 },
      { x: 3, y: 23 },
      { x: 4, y: 24 },
    ],
  },
];

describe("CoreChart: tooltip", () => {
  test("renders highcharts tooltip", () => {
    const { wrapper } = renderChart({
      highcharts,
      options: { series: pieSeries, tooltip: { enabled: true, formatter: () => "Custom content" } },
      tooltip: { enabled: false },
    });

    act(() => hc.highlightChartPoint(0, 0));

    expect(wrapper.findTooltip()).toBe(null);
    expect(wrapper.findHighchartsTooltip()).not.toBe(null);
    expect(wrapper.findHighchartsTooltip()!.getElement().textContent).toBe("Custom content");
  });

  test("shows tooltip on point hover", async () => {
    const onHighlight = vi.fn();
    const onClearHighlight = vi.fn();
    const { wrapper } = renderChart({
      highcharts,
      options: { series: lineSeries },
      onHighlight,
      onClearHighlight,
      getTooltipContent: () => ({
        header: () => "Tooltip title",
        body: () => "Tooltip body",
        footer: () => "Tooltip footer",
      }),
    });

    act(() => hc.highlightChartPoint(0, 0));

    expect(onHighlight).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: {
          point: hc.getChartPoint(0, 0),
          group: expect.arrayContaining([hc.getChartPoint(0, 0), hc.getChartPoint(1, 0)]),
          isApiCall: false,
        },
      }),
    );
    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
      expect(wrapper.findTooltip()!.findHeader()!.getElement().textContent).toBe("Tooltip title");
      expect(wrapper.findTooltip()!.findBody()!.getElement().textContent).toBe("Tooltip body");
      expect(wrapper.findTooltip()!.findFooter()!.getElement().textContent).toBe("Tooltip footer");
    });

    act(() => hc.leaveChartPoint(0, 0));

    await waitFor(() => {
      expect(onClearHighlight).toHaveBeenCalled();
      expect(wrapper.findTooltip()).toBe(null);
    });
  });

  test("shows tooltip on chart hover", async () => {
    const onHighlight = vi.fn();
    const onClearHighlight = vi.fn();
    const { wrapper } = renderChart({
      highcharts,
      options: {
        series: lineSeries,
        chart: {
          events: {
            load() {
              this.plotTop = 0;
              this.plotLeft = 0;
              this.plotWidth = 100;
              this.plotHeight = 100;
            },
          },
        },
      },
      onHighlight,
      onClearHighlight,
      getTooltipContent: () => ({
        header: () => "Tooltip title",
        body: () => "Tooltip body",
        footer: () => "Tooltip footer",
      }),
    });

    act(() => hc.getChart().container.dispatchEvent(createMouseMoveEvent({ pageX: 0, pageY: 0 })));

    expect(onHighlight).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: {
          point: null,
          group: expect.arrayContaining([hc.getChartPoint(0, 0), hc.getChartPoint(1, 0)]),
          isApiCall: false,
        },
      }),
    );
    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
      expect(wrapper.findTooltip()!.findHeader()!.getElement().textContent).toBe("Tooltip title");
      expect(wrapper.findTooltip()!.findBody()!.getElement().textContent).toBe("Tooltip body");
      expect(wrapper.findTooltip()!.findFooter()!.getElement().textContent).toBe("Tooltip footer");
    });

    act(() =>
      hc.getChart().container.dispatchEvent(new MouseEvent("mouseleave", { bubbles: false, cancelable: false })),
    );

    await waitFor(() => {
      expect(onClearHighlight).toHaveBeenCalled();
      expect(wrapper.findTooltip()).toBe(null);
    });
  });

  test("shows tooltip with api", async () => {
    let api: null | CoreChartProps.ChartAPI = null;
    const onHighlight = vi.fn();
    const onClearHighlight = vi.fn();
    const { wrapper } = renderChart({
      highcharts,
      options: { series: pieSeries },
      onHighlight,
      onClearHighlight,
      getTooltipContent: () => ({
        header: () => "Tooltip title",
        body: () => "Tooltip body",
        footer: () => "Tooltip footer",
      }),
      callback: (apiRef) => (api = apiRef),
    });

    act(() => api!.highlightChartPoint(hc.getChartPoint(0, 0)));

    expect(onHighlight).toHaveBeenCalledWith(
      expect.objectContaining({ detail: expect.objectContaining({ point: hc.getChartPoint(0, 0), isApiCall: true }) }),
    );
    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
      expect(wrapper.findTooltip()!.findHeader()!.getElement().textContent).toBe("Tooltip title");
      expect(wrapper.findTooltip()!.findBody()!.getElement().textContent).toBe("Tooltip body");
      expect(wrapper.findTooltip()!.findFooter()!.getElement().textContent).toBe("Tooltip footer");
    });

    act(() => api!.clearChartHighlight());

    await waitFor(() => {
      expect(onClearHighlight).toHaveBeenCalled();
      expect(wrapper.findTooltip()).toBe(null);
    });
  });

  test("keeps showing tooltip when cursor is over the tooltip", async () => {
    const { wrapper } = renderChart({
      highcharts,
      options: { series: pieSeries },
      getTooltipContent: () => ({ header: () => "", body: () => "" }),
    });

    act(() => hc.highlightChartPoint(0, 0));

    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
    });

    act(() => {
      hoverTooltip();
      hc.leaveChartPoint(0, 0);
    });

    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
    });

    act(() => leaveTooltip());

    await waitFor(() => {
      expect(wrapper.findTooltip()).toBe(null);
    });
  });

  test("pins and unpins tooltip", async () => {
    const { wrapper } = renderChart({
      highcharts,
      options: { series: pieSeries },
      getTooltipContent: ({ point }) => ({ header: () => `y${point?.y}`, body: () => "" }),
    });

    // Hover point 1 to show the popover.
    act(() => hc.highlightChartPoint(0, 1));

    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
      expect(wrapper.findTooltip()!.getElement()).toHaveTextContent("y30");
      expect(wrapper.findTooltip()!.findDismissButton()).toBe(null);
    });

    // Make popover pinned on point 1.
    act(() => hc.clickChartPoint(0, 1));

    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
      expect(wrapper.findTooltip()!.getElement()).toHaveTextContent("y30");
      expect(wrapper.findTooltip()!.findDismissButton()).not.toBe(null);
    });

    // Hover and click on point 0.
    // Clicking outside the tooltip also dismisses the tooltip, so we imitate that.
    act(() => {
      hc.highlightChartPoint(0, 0);
      wrapper.findTooltip()!.findDismissButton()!.click();
      hc.clickChartPoint(0, 0);
    });

    // The tooltip moves to point 0, but it is no longer pinned.
    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
      expect(wrapper.findTooltip()!.getElement()).toHaveTextContent("y10");
      expect(wrapper.findTooltip()!.findDismissButton()).toBe(null);
    });
  });

  test.each([
    { name: "zoom off", zoom: undefined, zoomRange: undefined },
    { name: "zoom on", zoom: { enabled: true }, zoomRange: undefined },
    { name: "zoom range set", zoom: { enabled: true }, zoomRange: { x: { startValue: 1, endValue: 3 } } },
  ])("pins and unpins tooltip on a cartesian chart, $name", async ({ zoom, zoomRange }) => {
    const { wrapper } = renderChart({
      highcharts,
      options: { series: lineSeries, xAxis: {} },
      zoom,
      zoomRange,
      getTooltipContent: ({ point }) => ({ header: () => `y${point?.y}`, body: () => "" }),
    });

    act(() => hc.highlightChartPoint(0, 1));
    act(() => hc.clickChartPoint(0, 1));

    await waitFor(() => {
      expect(wrapper.findTooltip()!.getElement()).toHaveTextContent("y12");
      expect(wrapper.findTooltip()!.findDismissButton()).not.toBe(null);
    });

    act(() => wrapper.findTooltip()!.findDismissButton()!.click());

    await waitFor(() => {
      expect(wrapper.findTooltip()?.findDismissButton() ?? null).toBe(null);
    });
  });

  test("provides point and group for onHighlight and getTooltipContent", async () => {
    const onHighlight = vi.fn();
    const getTooltipContent = vi.fn();
    renderChart({ highcharts, options: { series: pieSeries }, onHighlight, getTooltipContent });

    for (let i = 0; i < data.length; i++) {
      act(() => hc.highlightChartPoint(0, i));

      const point = hc.getChartPoint(0, i);
      await waitFor(() => {
        expect(onHighlight).toHaveBeenCalledWith(
          expect.objectContaining({
            detail: { point, group: expect.arrayContaining([point]), isApiCall: false },
          }),
        );
        expect(getTooltipContent).toHaveBeenCalledWith({ point, group: expect.arrayContaining([point]) });
      });
    }
  });

  test("only re-renders when group has changed", () => {
    const getTooltipContentMock = vi.fn(() => ({
      header: () => "Tooltip title",
      body: () => "Tooltip body",
      footer: () => "Tooltip footer",
    }));
    renderChart({
      highcharts,
      options: {
        series: lineSeries,
        chart: {
          events: {
            load() {
              this.plotTop = 0;
              this.plotLeft = 0;
              this.plotWidth = 100;
              this.plotHeight = 100;
            },
          },
        },
      },
      getTooltipContent: getTooltipContentMock,
    });

    act(() => {
      hc.getChart().container.dispatchEvent(createMouseMoveEvent({ pageX: 1, pageY: 0 }));
    });

    act(() => {
      hc.getChart().container.dispatchEvent(createMouseMoveEvent({ pageX: 1, pageY: 2 }));
    });

    act(() => {
      hc.getChart().container.dispatchEvent(createMouseMoveEvent({ pageX: 1, pageY: 4 }));
    });

    expect(getTooltipContentMock).toHaveBeenCalledTimes(2);
  });

  test("renders highlight markers", async () => {
    const { wrapper } = renderChart({
      highcharts,
      options: {
        series: [
          { type: "scatter", name: "S1", data: [{ x: 1, y: 11 }] },
          { type: "scatter", name: "S2", data: [{ x: 1, y: 21 }] },
          { type: "scatter", name: "S3", data: [{ x: 1, y: 31 }] },
          { type: "scatter", name: "S4", data: [{ x: 1, y: 41 }] },
          { type: "scatter", name: "S5", data: [{ x: 1, y: 51 }] },
        ],
        chart: {
          events: {
            load() {
              hc.getChart().plotTop = 0;
              hc.getChart().plotLeft = 0;
              hc.getChart().plotWidth = 100;
              hc.getChart().plotHeight = 100;
            },
          },
        },
      },
      getTooltipContent: () => ({ header: () => "Header", body: () => "Body" }),
    });

    mockPointCoordinates();
    act(() => hc.getChart().container.dispatchEvent(createMouseMoveEvent({ pageX: 0, pageY: 1 })));

    expect(wrapper.findAllByClassName(testClasses["highlight-marker"])).toHaveLength(5);
    expect(wrapper.findAllByClassName(testClasses["highlight-marker-selected"])).toHaveLength(0);

    mockPointCoordinates();
    act(() => hc.highlightChartPoint(0, 0));

    expect(wrapper.findAllByClassName(testClasses["highlight-marker"])).toHaveLength(5);
    expect(wrapper.findAllByClassName(testClasses["highlight-marker-selected"])).toHaveLength(1);

    act(() => hc.leaveChartPoint(0, 0));

    await waitFor(() => {
      expect(wrapper.findAllByClassName(testClasses["highlight-marker"])).toHaveLength(0);
    });
  });

  test.each([
    { placement: "target", inverted: false },
    { placement: "target", inverted: true },
    { placement: "middle", inverted: false },
    { placement: "middle", inverted: true },
    { placement: "outside", inverted: false },
    { placement: "outside", inverted: true },
  ] as const)(
    "renders tooltip with different placement options, placement=$placement, inverted=$inverted",
    ({ placement, inverted }) => {
      const onHighlight = vi.fn();
      renderChart({
        highcharts,
        options: { chart: { inverted }, series: lineSeries },
        tooltip: { placement },
        onHighlight,
      });

      act(() => hc.highlightChartPoint(0, 1));
      expect(onHighlight).toHaveBeenCalledWith(
        expect.objectContaining({
          detail: expect.objectContaining({ point: hc.getChartPoint(0, 1), isApiCall: false }),
        }),
      );
    },
  );

  test("renders customized cartesian points", () => {
    const { wrapper } = renderChart({
      highcharts,
      options: { series: lineSeries },
      getTooltipContent: () => ({
        header: () => "Header",
        point: ({ item }) => ({ key: ` [${item.point.series.name}]`, value: ` [${item.point.y}]` }),
      }),
    });

    act(() => hc.highlightChartPoint(0, 2));

    expect(wrapper.findTooltip()!.findBody()!.getElement().textContent).toBe(
      " [Line series 1] [13] [Line series 2] [23]",
    );
  });

  test("renders customized pie segment details", () => {
    const { wrapper } = renderChart({
      highcharts,
      options: { series: pieSeries },
      getTooltipContent: () => ({
        header: () => "Header",
        details: ({ point }) => [
          { key: `[${point.name}]`, value: ` [${point.y}]` },
          { key: " [custom key]", value: " [custom value]" },
        ],
      }),
    });

    act(() => hc.highlightChartPoint(0, 2));

    expect(wrapper.findTooltip()!.findBody()!.getElement().textContent).toBe("[P3] [60] [custom key] [custom value]");
  });

  describe("dismissTooltip", () => {
    test.each<{
      name: string;
      series: highcharts.SeriesOptionsType[];
      getTooltipContent: () => CoreChartProps.GetTooltipContent;
    }>(
      [
        [lineSeries, "line"],
        [pieSeries, "pie"],
      ].flatMap(([series, type]) => {
        return [
          {
            name: `header renderer - ${type} chart`,
            series,
            getTooltipContent: () => ({
              body: () => "Body",
              footer: () => "Footer",
              header: ({ hideTooltip }) => {
                return (
                  <button data-testid="hideTooltip" onClick={hideTooltip}>
                    hideTooltip
                  </button>
                );
              },
            }),
          },
          {
            name: `body renderer - ${type} chart`,
            series,
            getTooltipContent: () => ({
              header: () => "Header",
              footer: () => "Footer",
              body: ({ hideTooltip }) => {
                return (
                  <button data-testid="hideTooltip" onClick={hideTooltip}>
                    hideTooltip
                  </button>
                );
              },
            }),
          },
          {
            name: `footer renderer - ${type} chart`,
            series,
            getTooltipContent: () => ({
              header: () => "Header",
              body: () => "Body",
              footer: ({ hideTooltip }) => {
                return (
                  <button data-testid="hideTooltip" onClick={hideTooltip}>
                    hideTooltip
                  </button>
                );
              },
            }),
          },
        ];
      }),
    )("provides dismissTooltip callback to $name", async ({ series, getTooltipContent }) => {
      const { wrapper } = renderChart({
        highcharts,
        options: { series },
        getTooltipContent: getTooltipContent,
      });

      act(() => hc.highlightChartPoint(0, 0));

      await waitFor(() => {
        expect(wrapper.findTooltip()).not.toBe(null);
      });

      act(() => {
        hoverTooltip();
      });

      await waitFor(() => {
        expect(wrapper.findTooltip()).not.toBe(null);
      });

      act(() => {
        wrapper.findTooltip()!.find(`[data-testid="hideTooltip"]`).click();
      });

      await waitFor(() => {
        expect(wrapper.findTooltip()).toBe(null);
      });
    });

    test("dismissTooltip callback works when tooltip is pinned", async () => {
      let dismissCallback: (() => void) | undefined;
      const { wrapper } = renderChart({
        highcharts,
        options: { series: pieSeries },
        getTooltipContent: () => ({
          header: ({ hideTooltip }) => {
            dismissCallback = hideTooltip;
            return "Header";
          },
          body: () => "Body",
        }),
      });

      act(() => hc.highlightChartPoint(0, 0));

      await waitFor(() => {
        expect(wrapper.findTooltip()).not.toBe(null);
        expect(wrapper.findTooltip()!.findDismissButton()).toBe(null);
        expect(dismissCallback).toBeDefined();
      });

      // Pin tooltip
      act(() => hc.clickChartPoint(0, 0));

      await waitFor(() => {
        expect(wrapper.findTooltip()).not.toBe(null);
        expect(wrapper.findTooltip()!.findDismissButton()).not.toBe(null);
      });

      act(() => {
        dismissCallback!();
      });

      await waitFor(() => {
        expect(wrapper.findTooltip()).toBe(null);
      });
    });
  });

  describe("debounce functionality", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test("debounces tooltip rendering with debounce", () => {
      const { wrapper } = renderChart({
        highcharts,
        options: { series: pieSeries },
        tooltip: { debounce: 100 },
        getTooltipContent: () => ({ header: () => "Header", body: () => "Body" }),
      });

      act(() => hc.highlightChartPoint(0, 0));

      // Tooltip should not be visible immediately
      expect(wrapper.findTooltip()).toBe(null);

      // Fast forward time by 50ms - still not visible
      act(() => vi.advanceTimersByTime(50));
      expect(wrapper.findTooltip()).toBe(null);

      // Fast forward time by another 50ms (100ms total) - now visible
      act(() => vi.advanceTimersByTime(50));
      expect(wrapper.findTooltip()).not.toBe(null);
    });

    test("cancels previous debounced call when new highlight occurs", () => {
      const { wrapper } = renderChart({
        highcharts,
        options: { series: pieSeries },
        tooltip: { debounce: 100 },
        getTooltipContent: ({ point }) => ({ header: () => `Point ${point?.name}`, body: () => "Body" }),
      });

      // Highlight first point
      act(() => hc.highlightChartPoint(0, 0));

      // Fast forward 50ms
      act(() => vi.advanceTimersByTime(50));
      expect(wrapper.findTooltip()).toBe(null);

      // Highlight second point before first debounce completes
      act(() => hc.highlightChartPoint(0, 1));

      // Fast forward another 50ms (100ms from first highlight, 50ms from second)
      act(() => vi.advanceTimersByTime(50));
      expect(wrapper.findTooltip()).toBe(null);

      // Fast forward another 50ms (100ms from second highlight)
      act(() => vi.advanceTimersByTime(50));
      expect(wrapper.findTooltip()).not.toBe(null);
      expect(wrapper.findTooltip()!.findHeader()!.getElement().textContent).toBe("Point P2");
    });

    test("renders immediately when debounce is 0", () => {
      const { wrapper } = renderChart({
        highcharts,
        options: { series: pieSeries },
        tooltip: { debounce: 0 },
        getTooltipContent: () => ({ header: () => "Header", body: () => "Body" }),
      });

      act(() => hc.highlightChartPoint(0, 0));
      expect(wrapper.findTooltip()).not.toBe(null);
    });
  });

  describe("series sorting", () => {
    const lineSeries: Highcharts.SeriesOptionsType[] = [
      {
        type: "line",
        name: "Line series 1",
        data: [
          { x: 1, y: 11 },
          { x: 2, y: 23 },
        ],
      },
      {
        type: "line",
        name: "Line series 2",
        data: [
          { x: 1, y: 21 },
          { x: 2, y: 11 },
        ],
      },
    ];

    test("maintains series order when explicitly set to 'as-added'", () => {
      const { wrapper } = renderChart({
        highcharts,
        options: {
          series: lineSeries,
        },
        tooltip: { seriesSorting: "as-added" },
        getTooltipContent: () => ({
          header: () => "Header",
          body: ({ items }) => (
            <div>
              {items.map((item, i) => (
                <div key={i} data-testid={`series-${i}`}>
                  {item.point.series.name}: {item.point.y}
                </div>
              ))}
            </div>
          ),
        }),
      });

      act(() => hc.highlightChartPoint(0, 0));

      expect(wrapper.findTooltip()).not.toBe(null);
      const series0 = wrapper.findTooltip()!.find('[data-testid="series-0"]');
      const series1 = wrapper.findTooltip()!.find('[data-testid="series-1"]');

      expect(series0!.getElement().textContent).toBe("Line series 1: 11");
      expect(series1!.getElement().textContent).toBe("Line series 2: 21");
    });

    test("maintains series order when not explicitly provided", () => {
      const { wrapper } = renderChart({
        highcharts,
        options: {
          series: lineSeries,
        },
        getTooltipContent: () => ({
          header: () => "Header",
          body: ({ items }) => (
            <div>
              {items.map((item, i) => (
                <div key={i} data-testid={`series-${i}`}>
                  {item.point.series.name}: {item.point.y}
                </div>
              ))}
            </div>
          ),
        }),
      });

      act(() => hc.highlightChartPoint(0, 0));

      expect(wrapper.findTooltip()).not.toBe(null);
      const series0 = wrapper.findTooltip()!.find('[data-testid="series-0"]');
      const series1 = wrapper.findTooltip()!.find('[data-testid="series-1"]');

      expect(series0!.getElement().textContent).toBe("Line series 1: 11");
      expect(series1!.getElement().textContent).toBe("Line series 2: 21");
    });

    describe('seriesSorting: "by-value-desc"', () => {
      test("sorts series by value in descending order", () => {
        const { wrapper } = renderChart({
          highcharts,
          options: {
            series: lineSeries,
          },
          tooltip: { seriesSorting: "by-value-desc" },
          getTooltipContent: () => ({
            header: () => "Header",
            body: ({ items }) => (
              <div>
                {items.map((item, i) => (
                  <div key={i} data-testid={`series-${i}`}>
                    {item.point.series.name}: {item.point.y}
                  </div>
                ))}
              </div>
            ),
          }),
        });

        act(() => hc.highlightChartPoint(0, 0));

        expect(wrapper.findTooltip()).not.toBe(null);
        const series0 = wrapper.findTooltip()!.find('[data-testid="series-0"]');
        const series1 = wrapper.findTooltip()!.find('[data-testid="series-1"]');

        expect(series0!.getElement().textContent).toBe("Line series 2: 21");
        expect(series1!.getElement().textContent).toBe("Line series 1: 11");
      });

      test("re-sorts series when hovering different x positions", () => {
        const { wrapper } = renderChart({
          highcharts,
          options: {
            series: lineSeries,
          },
          tooltip: { seriesSorting: "by-value-desc" },
          getTooltipContent: () => ({
            header: () => "Header",
            body: ({ items }) => (
              <div>
                {items.map((item, i) => (
                  <div key={i} data-testid={`series-${i}`}>
                    {item.point.series.name}: {item.point.y}
                  </div>
                ))}
              </div>
            ),
          }),
        });

        act(() => hc.highlightChartPoint(0, 0));

        {
          expect(wrapper.findTooltip()).not.toBe(null);
          const series0 = wrapper.findTooltip()!.find('[data-testid="series-0"]');
          const series1 = wrapper.findTooltip()!.find('[data-testid="series-1"]');

          expect(series0!.getElement().textContent).toBe("Line series 2: 21");
          expect(series1!.getElement().textContent).toBe("Line series 1: 11");
        }
        act(() => hc.highlightChartPoint(0, 1));

        {
          expect(wrapper.findTooltip()).not.toBe(null);
          const series0 = wrapper.findTooltip()!.find('[data-testid="series-0"]');
          const series1 = wrapper.findTooltip()!.find('[data-testid="series-1"]');

          expect(series0!.getElement().textContent).toBe("Line series 1: 23");
          expect(series1!.getElement().textContent).toBe("Line series 2: 11");
        }
      });
    });
  });

  test("hides tooltip when mouse moves outside plot area to the left", async () => {
    const onHighlight = vi.fn();
    const onClearHighlight = vi.fn();
    const { wrapper } = renderChart({
      highcharts,
      options: {
        series: lineSeries,
        chart: {
          events: {
            load() {
              this.plotTop = 0;
              this.plotLeft = 50;
              this.plotWidth = 100;
              this.plotHeight = 100;
            },
          },
        },
      },
      onHighlight,
      onClearHighlight,
      getTooltipContent: () => ({
        header: () => "Tooltip title",
        body: () => "Tooltip body",
      }),
    });

    // Move mouse inside plot area to show tooltip
    act(() => hc.getChart().container.dispatchEvent(createMouseMoveEvent({ pageX: 75, pageY: 50 })));

    await waitFor(() => {
      expect(wrapper.findTooltip()).not.toBe(null);
    });

    // Move mouse to the left, outside the plot area (plotLeft=50, so pageX=30 is outside)
    act(() => hc.getChart().container.dispatchEvent(createMouseMoveEvent({ pageX: 30, pageY: 50 })));

    await waitFor(() => {
      expect(onClearHighlight).toHaveBeenCalled();
      expect(wrapper.findTooltip()).toBe(null);
    });
  });

  describe("Escape key dismissal", () => {
    test("dismisses hover tooltip with Escape key when keyboard navigation is disabled", async () => {
      const { wrapper } = renderChart({
        highcharts,
        options: { series: lineSeries },
        keyboardNavigation: false,
        getTooltipContent: () => ({
          header: () => "Tooltip title",
          body: () => "Tooltip body",
        }),
      });

      // Show hover tooltip
      act(() => hc.highlightChartPoint(0, 0));

      await waitFor(() => {
        expect(wrapper.findTooltip()).not.toBe(null);
        expect(wrapper.findTooltip()!.findDismissButton()).toBe(null); // Not pinned
      });

      // Press Escape key
      act(() => {
        document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 27, bubbles: true }));
      });

      await waitFor(() => {
        expect(wrapper.findTooltip()).toBe(null);
      });
    });
  });
});
